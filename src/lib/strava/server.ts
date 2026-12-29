import { ApiError, body, cookie, digest, headers, json, random, readCookie, sameOrigin, seal, unseal, validatePublication, stravaLocalTime, type Publication } from './security';
// Deliberately structural: no dependency on generated binding declarations, and
// every endpoint stays disabled in an ordinary offline/local installation.
interface Statement { bind(...values: unknown[]): Statement; first<T>(): Promise<T | null>; run(): Promise<{ meta: { changes: number } }>; all<T>(): Promise<{ results: T[] }> }
export interface StravaEnv { STRAVA_DB?: { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<unknown> }; STRAVA_CLIENT_ID?: string; STRAVA_CLIENT_SECRET?: string; STRAVA_TOKEN_KEY?: string; STRAVA_ORIGIN?: string; STRAVA_WEBHOOK_VERIFY_TOKEN?: string; STRAVA_WEBHOOK_SUBSCRIPTION_ID?: string }
type Config = Required<StravaEnv>;
interface Session { athlete: string; csrf: string }
interface Tokens { access_token: string; refresh_token: string; expires_at: number; athlete?: { id: number } }
interface Credentials { athlete: string; encrypted: string; scopes: string; expires: number; blocked_until: number; refresh_started: number; lock_until: number }
const API = 'https://www.strava.com/api/v3';
const now = () => Math.floor(Date.now() / 1000);
const sessionCookie = 'strava_session';
function config(env: StravaEnv): Config | null {
  if (!env.STRAVA_DB || !env.STRAVA_CLIENT_ID || !env.STRAVA_CLIENT_SECRET || !env.STRAVA_TOKEN_KEY || !env.STRAVA_ORIGIN || !env.STRAVA_WEBHOOK_VERIFY_TOKEN || !env.STRAVA_WEBHOOK_SUBSCRIPTION_ID) return null;
  try { if (new URL(env.STRAVA_ORIGIN).origin !== env.STRAVA_ORIGIN || !env.STRAVA_ORIGIN.startsWith('https://') || atob(env.STRAVA_TOKEN_KEY).length !== 32) return null; } catch { return null; }
  return env as Config;
}
async function session(c: Config, request: Request): Promise<Session | null> {
  const token = readCookie(request, sessionCookie); if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return c.STRAVA_DB.prepare('SELECT athlete, csrf FROM strava_sessions WHERE token_hash=? AND expires>?').bind(await digest(token), now()).first<Session>();
}
async function requireSession(c: Config, request: Request, mutate = false) {
  const s = await session(c, request); if (!s) throw new ApiError(401, 'connect_required');
  if (mutate && (!sameOrigin(request, c.STRAVA_ORIGIN) || request.headers.get('x-strava-csrf') !== s.csrf)) throw new ApiError(403, 'csrf_failed');
  return s;
}
function validTokens(t: Tokens): Tokens {
  if (!t || typeof t.access_token !== 'string' || typeof t.refresh_token !== 'string' || !Number.isFinite(t.expires_at)) throw new ApiError(502, 'invalid_provider_response');
  // Drop the provider's profile object and every unneeded response field.
  return { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, ...(Number.isSafeInteger(t.athlete?.id) && t.athlete!.id > 0 ? { athlete: { id: t.athlete!.id } } : {}) };
}
async function remote(url: string, init: RequestInit = {}) {
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(10000), redirect: 'error' }); } catch { throw new ApiError(502, 'provider_unavailable'); }
}
async function tokenRequest(c: Config, fields: Record<string, string>) {
  const response = await remote('https://www.strava.com/oauth/token', { method: 'POST', body: new URLSearchParams({ client_id: c.STRAVA_CLIENT_ID, client_secret: c.STRAVA_CLIENT_SECRET, ...fields }) });
  if (!response.ok) throw new ApiError(response.status === 429 ? 429 : 401, response.status === 429 ? 'rate_limited' : 'reconnect_required', response.status === 429 ? 900 : undefined);
  return validTokens(await response.json() as Tokens);
}
async function forget(c: Config, athlete: string, expected?: {lock?:string;encrypted?:string}) {
  // Every deletion checks the same credential generation inside D1's atomic batch.
  // An old network failure must never remove a newer grant or its session.
  const predicate='athlete=?'+(expected?.lock!==undefined?' AND refresh_lock=?':'')+(expected?.encrypted!==undefined?' AND encrypted=?':'');
  const values=[athlete,...(expected?.lock!==undefined?[expected.lock]:[]),...(expected?.encrypted!==undefined?[expected.encrypted]:[])];
  const matches=`EXISTS(SELECT 1 FROM strava_credentials WHERE ${predicate})`;
  await c.STRAVA_DB.batch([
    ...['strava_sessions','strava_oauth','strava_publications'].map(table=>c.STRAVA_DB.prepare(`DELETE FROM ${table} WHERE athlete=?${expected?` AND ${matches}`:''}`).bind(athlete,...(expected?values:[]))),
    c.STRAVA_DB.prepare(`DELETE FROM strava_credentials WHERE ${predicate}`).bind(...values),
  ]);
}
async function access(c: Config, athlete: string, scope?: string): Promise<{token:string;encrypted:string}> {
  let row = await c.STRAVA_DB.prepare('SELECT * FROM strava_credentials WHERE athlete=?').bind(athlete).first<Credentials>();
  if (!row) throw new ApiError(401, 'connect_required');
  if (scope && !row.scopes.split(',').includes(scope)) throw new ApiError(403, 'scope_required');
  if (row.blocked_until > now()) throw new ApiError(429, 'rate_limited', row.blocked_until - now());
  if (row.refresh_started) {
    if (row.lock_until >= now()) throw new ApiError(409, 'refresh_in_progress', 3);
    await forget(c, athlete,{encrypted:row.encrypted}); throw new ApiError(401, 'reconnect_required');
  }
  if (row.expires > now() + 60) return {token:(await unseal<Tokens>(c.STRAVA_TOKEN_KEY, `athlete:${athlete}`, row.encrypted)).access_token,encrypted:row.encrypted};
  const lock = random();
  const claimed = await c.STRAVA_DB.prepare('UPDATE strava_credentials SET refresh_lock=?, lock_until=?, refresh_started=1 WHERE athlete=? AND lock_until<? AND refresh_started=0 AND encrypted=? AND expires<=?').bind(lock, now() + 30, athlete, now(),row.encrypted,now()+60).run();
  if (!claimed.meta.changes) throw new ApiError(409, 'refresh_in_progress', 3);
  try {
    row = await c.STRAVA_DB.prepare('SELECT * FROM strava_credentials WHERE athlete=? AND refresh_lock=?').bind(athlete, lock).first<Credentials>();
    if (!row) throw new ApiError(401, 'connect_required');
    const previous = await unseal<Tokens>(c.STRAVA_TOKEN_KEY, `athlete:${athlete}`, row.encrypted);
    if (row.expires > now() + 60) {
      await c.STRAVA_DB.prepare('UPDATE strava_credentials SET refresh_started=0 WHERE athlete=? AND refresh_lock=?').bind(athlete,lock).run();
      return {token:previous.access_token,encrypted:row.encrypted};
    }
    let rotated: Tokens;
    try { rotated = await tokenRequest(c, { grant_type: 'refresh_token', refresh_token: previous.refresh_token }); }
    catch (error) {
      // A lost response may have rotated the token. Never reuse that old token.
      if (error instanceof ApiError && error.status === 429) await c.STRAVA_DB.prepare('UPDATE strava_credentials SET refresh_started=0,blocked_until=? WHERE athlete=? AND refresh_lock=?').bind(now() + 900, athlete, lock).run();
      else await forget(c, athlete,{lock});
      throw error;
    }
    const encrypted=await seal(c.STRAVA_TOKEN_KEY, `athlete:${athlete}`, rotated);
    const saved = await c.STRAVA_DB.prepare('UPDATE strava_credentials SET encrypted=?, expires=?, refresh_started=0 WHERE athlete=? AND refresh_lock=?').bind(encrypted, rotated.expires_at, athlete, lock).run();
    if (!saved.meta.changes) throw new ApiError(401, 'connect_required');
    return {token:rotated.access_token,encrypted}; // Persist rotation before any activity request.
  } finally { await c.STRAVA_DB.prepare('UPDATE strava_credentials SET refresh_lock=NULL, lock_until=0 WHERE athlete=? AND refresh_lock=?').bind(athlete, lock).run(); }
}
async function api(c: Config, athlete: string, path: string, init: RequestInit = {}, scope?: string) {
  const {token,encrypted} = await access(c, athlete, scope);
  const response = await remote(`${API}${path}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } });
  if (response.status === 401) { await forget(c, athlete,{encrypted}); throw new ApiError(401, 'reconnect_required'); }
  const limits = response.headers.get('x-ratelimit-limit')?.split(',').map(Number);
  const usage = response.headers.get('x-ratelimit-usage')?.split(',').map(Number);
  if (response.status === 429 || (limits && usage && usage.some((n, i) => n >= limits[i]))) {
    const delay = limits && usage && usage[1] >= limits[1] ? 86400 - now() % 86400 : 900 - now() % 900;
    await c.STRAVA_DB.prepare('UPDATE strava_credentials SET blocked_until=? WHERE athlete=?').bind(now() + delay, athlete).run();
    if (response.status === 429) throw new ApiError(429, 'rate_limited', delay);
  }
  if (!response.ok) throw new ApiError(response.status === 403 ? 403 : 502, response.status === 403 ? 'scope_required' : 'provider_error');
  return response.json() as Promise<unknown>;
}
async function connect(c: Config, request: Request) {
  if (!sameOrigin(request, c.STRAVA_ORIGIN)) throw new ApiError(403, 'origin_failed');
  const input = await body(request); const existing = await session(c, request);
  if (existing && request.headers.get('x-strava-csrf') !== existing.csrf) throw new ApiError(403, 'csrf_failed');
  // A connection is never silently upgraded. The UI separately labels both grants.
  const requested = ['read', input.includePrivate === true ? 'activity:read_all' : 'activity:read'];
  if (input.write === true) requested.push('activity:write');
  const state = random(), binding = random();
  await c.STRAVA_DB.prepare('DELETE FROM strava_oauth WHERE expires<?').bind(now()).run();
  await c.STRAVA_DB.prepare('INSERT INTO strava_oauth(state_hash,binding_hash,athlete,scopes,expires) VALUES(?,?,?,?,?)').bind(await digest(state), await digest(binding), existing?.athlete ?? null, requested.join(','), now() + 600).run();
  const url = new URL('https://www.strava.com/oauth/authorize');
  url.search = new URLSearchParams({ client_id: c.STRAVA_CLIENT_ID, redirect_uri: `${c.STRAVA_ORIGIN}/api/strava/callback`, response_type: 'code', approval_prompt: 'force', scope: requested.join(','), state }).toString();
  return json({ url: url.toString() }, 200, { 'set-cookie': cookie('strava_oauth', binding, 600) });
}
async function callback(c: Config, request: Request) {
  const url = new URL(request.url), state = url.searchParams.get('state') ?? '', binding = readCookie(request, 'strava_oauth');
  if (!/^[A-Za-z0-9_-]{43}$/.test(state) || !binding) throw new ApiError(400, 'invalid_oauth_state');
  const flow = await c.STRAVA_DB.prepare('DELETE FROM strava_oauth WHERE state_hash=? AND binding_hash=? AND expires>? RETURNING athlete,scopes').bind(await digest(state), await digest(binding), now()).first<{ athlete: string | null; scopes: string }>();
  if (!flow) throw new ApiError(400, 'invalid_oauth_state');
  const granted = (url.searchParams.get('scope') ?? '').split(',');
  if (url.searchParams.has('error') || !url.searchParams.get('code') || !flow.scopes.split(',').every(s => granted.includes(s))) throw new ApiError(403, 'permission_declined');
  const tokens = await tokenRequest(c, { grant_type: 'authorization_code', code: url.searchParams.get('code')! });
  const athlete = String(tokens.athlete?.id ?? '');
  if (!/^\d+$/.test(athlete) || (flow.athlete && flow.athlete !== athlete)) throw new ApiError(403, 'athlete_mismatch');
  // Grant replacement is serialized with refresh: no stale in-flight rotation can
  // overwrite the new authorization (its lock no longer matches).
  await c.STRAVA_DB.prepare('INSERT INTO strava_credentials(athlete,encrypted,scopes,expires) VALUES(?,?,?,?) ON CONFLICT(athlete) DO UPDATE SET encrypted=excluded.encrypted,scopes=excluded.scopes,expires=excluded.expires,refresh_lock=NULL,lock_until=0,blocked_until=0,refresh_started=0').bind(athlete, await seal(c.STRAVA_TOKEN_KEY, `athlete:${athlete}`, tokens), flow.scopes, tokens.expires_at).run();
  const token = random(), csrf = random();
  await c.STRAVA_DB.prepare('DELETE FROM strava_sessions WHERE athlete=? OR expires<?').bind(athlete, now()).run();
  await c.STRAVA_DB.prepare('INSERT INTO strava_sessions(token_hash,athlete,csrf,expires) VALUES(?,?,?,?)').bind(await digest(token), athlete, csrf, now() + 2592000).run();
  const h = new Headers({ ...headers, location: `${c.STRAVA_ORIGIN}/actividades?strava=connected` });
  h.append('set-cookie', cookie(sessionCookie, token, 2592000)); h.append('set-cookie', cookie('strava_oauth', '', 0));
  return new Response(null, { status: 303, headers: h });
}
interface Activity { id: number; name: string; sport_type: string; start_date: string; elapsed_time: number; description?: string;distance?:number }
async function reconcile(c: Config, athlete: string, p: Publication, marker: string): Promise<string | null> {
  const start = Math.floor(Date.parse(p.startedAt) / 1000);
  const candidates = await api(c, athlete, `/athlete/activities?after=${start - 60}&before=${start + 60}&per_page=30&page=1`) as Activity[];
  for (const item of candidates.slice(0, 30)) {
    if (!['WeightTraining', 'Workout'].includes(item.sport_type)) continue;
    const detail = await api(c, athlete, `/activities/${item.id}`) as Activity;
    if (detail.description?.includes(marker)) return String(detail.id);
  }
  return null;
}
async function publish(c: Config, request: Request) {
  const s = await requireSession(c, request, true), p = validatePublication(await body(request));
  await access(c, s.athlete, 'activity:write');
  const hash = await digest(p.id), marker = `[BioHuman:${(await digest(`${s.athlete}:${p.id}`)).replaceAll('/', '_').replaceAll('+', '-').replaceAll('=', '')}]`;
  const insert = await c.STRAVA_DB.prepare("INSERT OR IGNORE INTO strava_publications(athlete,session_hash,marker,state) VALUES(?,?,?,'pending')").bind(s.athlete, hash, marker).run();
  if (!insert.meta.changes) {
    const record = await c.STRAVA_DB.prepare('SELECT state,activity_id FROM strava_publications WHERE athlete=? AND session_hash=?').bind(s.athlete, hash).first<{ state: string; activity_id: string | null }>();
    if (record?.state === 'done') return json({ activityId: record.activity_id, duplicate: true });
    const found = await reconcile(c, s.athlete, p, marker);
    if (found) { await c.STRAVA_DB.prepare("UPDATE strava_publications SET state='done',activity_id=? WHERE athlete=? AND session_hash=?").bind(found, s.athlete, hash).run(); return json({ activityId: found, reconciled: true }); }
    // Strava does not provide create idempotency. Unknown outcomes are never
    // automatically retried; a delayed first request may still finish.
    throw new ApiError(409, 'publication_uncertain');
  }
  // From this point all failures leave the marker pending, including rate limits.
  // This deliberately favors avoiding duplicates over automatic retry.
  const created = await api(c, s.athlete, '/activities', { method: 'POST', body: new URLSearchParams({ name: p.name.trim(), sport_type: p.sportType, start_date_local: stravaLocalTime(p.startedAt,p.timeZone??'UTC'), elapsed_time: String(p.elapsedSeconds), description: `${p.description ?? ''}\n${marker}`, trainer: 'true' }) }, 'activity:write') as Activity;
  if (!Number.isSafeInteger(created.id)) throw new ApiError(502, 'publication_uncertain');
  await c.STRAVA_DB.prepare("UPDATE strava_publications SET state='done',activity_id=? WHERE athlete=? AND session_hash=?").bind(String(created.id), s.athlete, hash).run();
  return json({ activityId: String(created.id) });
}
async function webhook(request: Request, env: StravaEnv) {
  const url = new URL(request.url);
  if (!env.STRAVA_ORIGIN || url.origin !== env.STRAVA_ORIGIN || !env.STRAVA_WEBHOOK_VERIFY_TOKEN) throw new ApiError(503, 'strava_unconfigured');
  if (request.method === 'GET') {
    const challenge = url.searchParams.get('hub.challenge');
    if (url.searchParams.get('hub.mode') !== 'subscribe' || url.searchParams.get('hub.verify_token') !== env.STRAVA_WEBHOOK_VERIFY_TOKEN || !challenge || challenge.length > 512) throw new ApiError(403, 'verification_failed');
    return json({ 'hub.challenge': challenge });
  }
  const c = config(env); if (!c) throw new ApiError(503, 'strava_unconfigured');
  if (request.method !== 'POST') throw new ApiError(405, 'method_not_allowed');
  const event = await body(request);
  if (String(event.subscription_id) !== c.STRAVA_WEBHOOK_SUBSCRIPTION_ID) throw new ApiError(403, 'verification_failed');
  // Strava provides no webhook signatures. Only acknowledge the configured
  // subscription and process deletion-only revocation events; never fetch data.
  const updates = event.updates as Record<string, unknown> | undefined;
  if (event.object_type === 'athlete' && event.aspect_type === 'update' && updates?.authorized === 'false' && /^\d+$/.test(String(event.owner_id)) && String(event.object_id) === String(event.owner_id)) await forget(c, String(event.owner_id));
  return json({ received: true });
}
export async function handleStrava(request: Request, env: StravaEnv): Promise<Response> {
  try {
    const action = new URL(request.url).pathname.split('/').at(-1);
    if (action === 'webhook') return await webhook(request, env);
    const c = config(env);
    if (!c) return action === 'status' ? json({ configured: false, connected: false }) : json({ error: 'strava_unconfigured' }, 503);
    if (new URL(request.url).origin !== c.STRAVA_ORIGIN) throw new ApiError(403, 'origin_failed');
    if (action === 'connect' && request.method === 'POST') return await connect(c, request);
    if (action === 'callback' && request.method === 'GET') return await callback(c, request);
    if (action === 'status' && request.method === 'GET') {
      const s = await session(c, request);
      const credentials = s ? await c.STRAVA_DB.prepare('SELECT scopes FROM strava_credentials WHERE athlete=?').bind(s.athlete).first<{ scopes: string }>() : null;
      return json({ configured: true, connected: !!credentials, csrf: credentials ? s!.csrf : undefined, scopes: credentials?.scopes.split(',') ?? [] });
    }
    if (action === 'activities' && request.method === 'GET') {
      const s = await requireSession(c, request), url = new URL(request.url);
      const page = Number(url.searchParams.get('page') ?? 1), after = Number(url.searchParams.get('after') ?? now() - 30 * 86400), before = Number(url.searchParams.get('before') ?? now());
      if (!Number.isInteger(page) || page < 1 || page > 100 || !Number.isInteger(after) || !Number.isInteger(before) || after < 0 || before < after || before - after > 366 * 86400) throw new ApiError(400, 'invalid_range');
      const items = await api(c, s.athlete, `/athlete/activities?page=${page}&per_page=30&after=${after}&before=${before}`) as Activity[];
      if(!Array.isArray(items))throw new ApiError(502,'invalid_provider_response');
      const activities=items.filter(a=>Number.isSafeInteger(a.id)&&a.id>0&&typeof a.name==='string'&&typeof a.sport_type==='string'&&Number.isFinite(Date.parse(a.start_date))&&Number.isFinite(a.elapsed_time)&&a.elapsed_time>=0).map(a=>({id:a.id,name:a.name,sportType:a.sport_type,startedAt:a.start_date,elapsedSeconds:a.elapsed_time,...(typeof a.distance==='number'&&Number.isFinite(a.distance)&&a.distance>=0?{distanceM:a.distance}:{})}));
      return json({activities,page,hasMore:items.length>0&&page<100});
    }
    if (action === 'publish' && request.method === 'POST') return await publish(c, request);
    if (action === 'disconnect' && request.method === 'POST') {
      const s = await requireSession(c, request, true); await body(request);
      // Delete local data even if the provider is unavailable. Revocation can be
      // completed in Strava Settings → My Apps; never retain tokens for a retry.
      let revoked = false;
      try { const {token} = await access(c, s.athlete); const r = await remote('https://www.strava.com/oauth/deauthorize', { method: 'POST', body: new URLSearchParams({ access_token: token }) }); revoked = r.ok; } catch { /* no credentials in diagnostics */ }
      finally { await forget(c, s.athlete); }
      return json({ disconnected: true, revoked }, 200, { 'set-cookie': cookie(sessionCookie, '', 0) });
    }
    throw new ApiError(405, 'method_not_allowed');
  } catch (error) {
    const known = error instanceof ApiError ? error : new ApiError(500, 'strava_error');
    return json({ error: known.code }, known.status, known.retryAfter ? { 'retry-after': String(known.retryAfter) } : {});
  }
}
