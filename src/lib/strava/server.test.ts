// @vitest-environment node
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error Node built-in used only by the Node 24 test environment; app has no Node typings.
import { createRequire } from 'node:module';
// @ts-expect-error Node built-in used only by tests.
import { readFileSync } from 'node:fs';
import { handleStrava, type StravaEnv } from './server';
import { digest, seal } from './security';
// Exercise actual SQLite constraints / RETURNING / compare-and-swap SQL rather
// than mirroring the implementation in a mock query parser.
const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite');
let db: any;
let env: StravaEnv;
const origin = 'https://bio.test';
const key = btoa('k'.repeat(32));
const token = 'a'.repeat(43);
const epoch = () => Math.floor(Date.now() / 1000);
function request(action: string, options: RequestInit = {}) { return new Request(`${origin}/api/strava/${action}`, options); }
function post(action: string, input: unknown = {}) { return request(action, { method: 'POST', headers: { origin, cookie: `strava_session=${token}`, 'content-type': 'application/json', 'x-strava-csrf': 'csrf' }, body: JSON.stringify(input) }); }
async function seed(athlete = '10', expires = epoch() + 3600) {
  db.prepare('INSERT INTO strava_credentials(athlete,encrypted,scopes,expires) VALUES(?,?,?,?)').run(athlete, await seal(key, `athlete:${athlete}`, { access_token: `access-${athlete}`, refresh_token: 'refresh', expires_at: expires }), 'read,activity:read,activity:write', expires);
  db.prepare('INSERT INTO strava_sessions(token_hash,athlete,csrf,expires) VALUES(?,?,?,?)').run(await digest(token), athlete, 'csrf', epoch() + 3600);
}
beforeEach(() => {
  db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('../../../migrations/strava-0001.sql', import.meta.url), 'utf8'));
  const prepare = (sql: string) => {
    let args: unknown[] = [];
    const stmt = { bind(...values: unknown[]) { args = values; return stmt; }, async first() { return db.prepare(sql).get(...args) ?? null; }, async run() { return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }; }, async all() { return { results: db.prepare(sql).all(...args) }; } };
    return stmt;
  };
  env = { STRAVA_DB: { prepare, async batch(statements) { db.exec('BEGIN'); try { const result = []; for (const s of statements) result.push(await s.run()); db.exec('COMMIT'); return result; } catch (error) { db.exec('ROLLBACK'); throw error; } } }, STRAVA_CLIENT_ID: '123', STRAVA_CLIENT_SECRET: 'secret', STRAVA_TOKEN_KEY: key, STRAVA_ORIGIN: origin, STRAVA_WEBHOOK_VERIFY_TOKEN: 'verify-token', STRAVA_WEBHOOK_SUBSCRIPTION_ID: '42' };
});
afterEach(() => { db.close(); vi.unstubAllGlobals(); });
describe('Strava server isolation', () => {
  it('an old failed refresh cannot erase a newer OAuth authorization', async () => {
    await seed('10',epoch()-1);
    let fail:((error:Error)=>void)|undefined;let calls=0;
    vi.stubGlobal('fetch',vi.fn(async()=>{
      if(++calls===1)return new Promise<Response>((_,reject)=>{fail=reject;});
      return Response.json({athlete:{id:10},access_token:'fresh-grant',refresh_token:'fresh-refresh',expires_at:epoch()+3600});
    }));
    const old=handleStrava(request('activities',{headers:{cookie:`strava_session=${token}`}}),env);
    await vi.waitFor(()=>expect(fail).toBeTypeOf('function'));
    const start=await handleStrava(post('connect'),env);const url=new URL((await start.json()).url);
    const binding=start.headers.get('set-cookie')!.split(';')[0];
    expect((await handleStrava(request(`callback?state=${url.searchParams.get('state')}&scope=read,activity:read&code=new`,{headers:{cookie:binding}}),env)).status).toBe(303);
    fail!(new Error('old failure'));await old;
    expect(db.prepare('SELECT COUNT(*) AS n FROM strava_credentials').get().n).toBe(1);
    expect(db.prepare('SELECT COUNT(*) AS n FROM strava_sessions').get().n).toBe(1);
  });
  it('an activity 401 for old tokens cannot erase a replacement grant', async () => {
    await seed();let release:((r:Response)=>void)|undefined;
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.includes('/oauth/token')?Response.json({athlete:{id:10},access_token:'fresh-grant',refresh_token:'fresh-refresh',expires_at:epoch()+3600}):new Promise<Response>(resolve=>{release=resolve;})));
    const old=handleStrava(request('activities',{headers:{cookie:`strava_session=${token}`}}),env);
    await vi.waitFor(()=>expect(release).toBeTypeOf('function'));
    const start=await handleStrava(post('connect'),env);const url=new URL((await start.json()).url);const binding=start.headers.get('set-cookie')!.split(';')[0];
    expect((await handleStrava(request(`callback?state=${url.searchParams.get('state')}&scope=read,activity:read&code=new`,{headers:{cookie:binding}}),env)).status).toBe(303);
    release!(new Response('',{status:401}));await old;
    expect(db.prepare('SELECT COUNT(*) AS n FROM strava_credentials').get().n).toBe(1);
  });
  it('a just-refreshed credential cannot be claimed using a stale expired snapshot',async()=>{
    await seed('10',epoch()-1);
    const encrypted=await seal(key,'athlete:10',{access_token:'fresh',refresh_token:'new-refresh',expires_at:epoch()+3600});
    const prepare=env.STRAVA_DB!.prepare.bind(env.STRAVA_DB);let intercepted=false;
    env.STRAVA_DB!.prepare=(sql:string)=>{
      const stmt=prepare(sql);
      if(sql.startsWith('UPDATE strava_credentials SET refresh_lock=')&&!intercepted){
        intercepted=true;const original=stmt.run.bind(stmt);
        stmt.run=async()=>{db.prepare('UPDATE strava_credentials SET encrypted=?,expires=?,refresh_started=0,refresh_lock=NULL,lock_until=0 WHERE athlete=?').run(encrypted,epoch()+3600,'10');return original();};
      }
      return stmt;
    };
    vi.stubGlobal('fetch',vi.fn(async()=>Response.json([])));
    const r=()=>request('activities',{headers:{cookie:`strava_session=${token}`}});
    expect((await handleStrava(r(),env)).status).toBe(409);
    expect(db.prepare('SELECT refresh_started FROM strava_credentials').get().refresh_started).toBe(0);
    expect((await handleStrava(r(),env)).status).toBe(200);
  });
  it('sends the confirmed local wall time and exposes distance on short non-final pages',async()=>{
    await seed();let wall='';
    vi.stubGlobal('fetch',vi.fn(async(_url:string,options:RequestInit)=>{
      if(options.method==='POST'){wall=(options.body as URLSearchParams).get('start_date_local')!;return Response.json({id:99});}
      return Response.json([{id:99,name:'Walk',sport_type:'Walk',start_date:'2026-11-03T13:00:00Z',elapsed_time:60,distance:100}]);
    }));
    expect((await handleStrava(post('publish',{id:'local-time',name:'Training',startedAt:'2026-11-03T13:00:00Z',timeZone:'America/Bogota',elapsedSeconds:60,sportType:'Workout',confirmed:true}),env)).status).toBe(200);
    expect(wall).toBe('2026-11-03T08:00:00Z');
    const data=await (await handleStrava(request('activities',{headers:{cookie:`strava_session=${token}`}}),env)).json();
    expect(data.hasMore).toBe(true);expect(data.activities[0].distanceM).toBe(100);
  });
  it('is inert without optional credentials and database', async () => {
    expect(await (await handleStrava(request('status'), {})).json()).toEqual({ configured: false, connected: false });
    expect((await handleStrava(post('publish'), {})).status).toBe(503);
  });
  it('rejects cross-origin connect, unbound cookies and forged CSRF', async () => {
    await seed();
    expect((await handleStrava(request('connect', { method: 'POST', headers: { origin: 'https://evil.test', 'content-type': 'application/json' }, body: '{}' }), env)).status).toBe(403);
    const foreign = post('publish'); foreign.headers.set('x-strava-csrf', 'forged');
    expect((await handleStrava(foreign, env)).status).toBe(403);
    expect((await handleStrava(request('activities'), env)).status).toBe(401);
  });
  it('requests read only by default and consumes OAuth state once', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ athlete: { id: 10 }, access_token: 'access', refresh_token: 'refresh', expires_at: epoch() + 3600 })));
    const response = await handleStrava(request('connect', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}' }), env);
    const url = new URL((await response.json()).url);
    expect(url.searchParams.get('scope')).toBe('read,activity:read');
    const binding = response.headers.get('set-cookie')!.split(';')[0];
    const callback = () => request(`callback?state=${url.searchParams.get('state')}&scope=read,activity:read&code=code`, { headers: { cookie: binding } });
    const result = await handleStrava(callback(), env);
    expect(result.status).toBe(303); expect(result.headers.get('set-cookie')).toContain('HttpOnly');
    expect((await handleStrava(callback(), env)).status).toBe(400);
    expect(db.prepare('SELECT encrypted FROM strava_credentials').get().encrypted).not.toContain('access');
  });
  it('persists rotated tokens before activity access and serializes refresh', async () => {
    await seed('10', epoch() - 1);
    let finish: ((value: Response) => void) | undefined;
    const fetchMock = vi.fn(async (url: string, options: RequestInit) => {
      if (url.includes('/oauth/token')) return new Promise<Response>(resolve => { finish = resolve; });
      const saved = db.prepare('SELECT expires FROM strava_credentials WHERE athlete=?').get('10');
      expect(saved.expires).toBeGreaterThan(epoch());
      expect((options.headers as Record<string, string>).authorization).toBe('Bearer new-access'); return Response.json([]);
    }); vi.stubGlobal('fetch', fetchMock);
    const first = handleStrava(request('activities', { headers: { cookie: `strava_session=${token}` } }), env);
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    const second = await handleStrava(request('activities', { headers: { cookie: `strava_session=${token}` } }), env);
    expect(second.status).toBe(409);
    finish!(Response.json({ access_token: 'new-access', refresh_token: 'new-refresh', expires_at: epoch() + 3600 }));
    expect((await first).status).toBe(200); expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('never reuses refresh credentials after an abandoned rotation lease', async () => {
    await seed('10', epoch() - 1);
    db.prepare('UPDATE strava_credentials SET refresh_started=1,refresh_lock=?,lock_until=? WHERE athlete=?').run('abandoned', epoch() - 1, '10');
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    const result = await handleStrava(request('activities', { headers: { cookie: `strava_session=${token}` } }), env);
    expect(result.status).toBe(401); expect(fetchMock).not.toHaveBeenCalled();
    expect(db.prepare('SELECT COUNT(*) AS n FROM strava_credentials').get().n).toBe(0);
  });
  it('reconciles an uncertain create by marker without a second create', async () => {
    await seed();
    const payload = { id: 'recover-1', name: 'Strength', startedAt: '2026-11-03T10:00:00Z', elapsedSeconds: 60, sportType: 'Workout', confirmed: true };
    let description = '';
    const fetchMock = vi.fn(async (_url: string, options: RequestInit): Promise<Response> => {
      description = (options.body as URLSearchParams).get('description')!;
      throw new Error('lost response');
    }); vi.stubGlobal('fetch', fetchMock);
    expect((await handleStrava(post('publish', payload), env)).status).toBe(502);
    fetchMock.mockImplementation(async (url: string) => Response.json(url.includes('/athlete/activities') ? [{ id: 777, sport_type: 'Workout' }] : { id: 777, description }));
    const result = await handleStrava(post('publish', payload), env);
    expect(await result.json()).toEqual({ activityId: '777', reconciled: true });
    expect(fetchMock.mock.calls.filter(([, options]) => options.method === 'POST')).toHaveLength(1);
  });
  it('deduplicates publication for each athlete and never retries uncertain creates', async () => {
    await seed();
    const payload = { id: 'session-1', name: 'Strength', startedAt: '2026-11-03T10:00:00Z', elapsedSeconds: 60, sportType: 'Workout', confirmed: true };
    const mock = vi.fn(async (_url: string, options: RequestInit) => options.method === 'POST' ? Response.json({ id: 123 }) : Response.json([])); vi.stubGlobal('fetch', mock);
    expect((await handleStrava(post('publish', payload), env)).status).toBe(200);
    const duplicate = await handleStrava(post('publish', payload), env);
    expect(await duplicate.json()).toEqual({ activityId: '123', duplicate: true }); expect(mock).toHaveBeenCalledTimes(1);
    mock.mockImplementation(async () => { throw new Error('network secret'); });
    const pending = { ...payload, id: 'session-2' };
    expect((await handleStrava(post('publish', pending), env)).status).toBe(502);
    mock.mockImplementation(async () => Response.json([]));
    const retry = await handleStrava(post('publish', pending), env);
    expect(await retry.json()).toEqual({ error: 'publication_uncertain' }); expect(retry.status).toBe(409);
    expect(mock.mock.calls.filter(([, o]) => o.method === 'POST')).toHaveLength(2);
  });
  it('clears credentials and all metadata on disconnect even when revocation fails', async () => {
    await seed(); vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('secret upstream error'); }));
    const response = await handleStrava(post('disconnect'), env);
    expect(await response.json()).toEqual({ disconnected: true, revoked: false });
    for (const table of ['strava_sessions', 'strava_credentials', 'strava_publications']) expect(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n).toBe(0);
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  });
  it('verifies webhook ownership and deletes revoked athlete data without activity sync', async () => {
    await seed();
    const handshake = await handleStrava(request('webhook?hub.mode=subscribe&hub.verify_token=verify-token&hub.challenge=challenge'), env);
    expect(await handshake.json()).toEqual({ 'hub.challenge': 'challenge' });
    const event = { subscription_id: 42, owner_id: 10, object_id: 10, object_type: 'athlete', aspect_type: 'update', updates: { authorized: 'false' } };
    expect((await handleStrava(post('webhook', { ...event, subscription_id: 999 }), env)).status).toBe(403);
    expect(db.prepare('SELECT COUNT(*) AS n FROM strava_credentials').get().n).toBe(1);
    expect((await handleStrava(post('webhook', event), env)).status).toBe(200);
    expect(db.prepare('SELECT COUNT(*) AS n FROM strava_credentials').get().n).toBe(0);
  });
  it('enforces request size, date bounds and safe errors', async () => {
    await seed();
    const response = await handleStrava(post('publish', { name: 'x'.repeat(9000) }), env);
    expect(response.status).toBe(413); expect(response.headers.get('cache-control')).toBe('no-store');
    expect((await handleStrava(request('activities?after=0&before=9999999999', { headers: { cookie: `strava_session=${token}` } }), env)).status).toBe(400);
  });
});
