import type { ActiveSessionV2, BodyMetric, Program, RoutineV2, TrainingSession } from '../model/types';
import { openBio } from './db';

export class StaleRevError extends Error {
  constructor() { super('sesion cambiada en otra pestana'); this.name = 'StaleRevError'; }
}

export interface Entities {
  sessions: TrainingSession; routines: RoutineV2; programs: Program; bodyMetrics: BodyMetric;
  assessments: { id: string }; customExercises: { id: string };
}
export type StoreName = keyof Entities;
export interface Meta<T = unknown> { key: string; value: T; rev?: number }
export interface ChangeEvent { store: string; id: string }

const ACTIVE = 'active-session';
let channel: BroadcastChannel | null | undefined;
let persisted = false;

const chan = () => (channel ??= typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('biohuman-db'));
export const notifyChange = (store: string, id: string) => { chan()?.postMessage({ store, id } satisfies ChangeEvent); };
function persistOnce() {
  if (persisted) return;
  persisted = true;
  try { void navigator.storage?.persist?.().catch(() => {}); } catch { /* unsupported */ }
}

export function onChange(cb: (e: ChangeEvent) => void): () => void {
  const c = chan();
  if (!c) return () => {};
  const h = (m: MessageEvent<ChangeEvent>) => cb(m.data);
  c.addEventListener('message', h);
  return () => c.removeEventListener('message', h);
}

export async function put<S extends StoreName>(store: S, value: Entities[S]): Promise<void> {
  const db = await openBio();
  await db.put(store, value);
  persistOnce();
  notifyChange(store, value.id);
}
export async function get<S extends StoreName>(store: S, id: string): Promise<Entities[S] | undefined> {
  return (await openBio()).get(store, id);
}
export async function list<S extends StoreName>(store: S): Promise<Entities[S][]> {
  return (await openBio()).getAll(store);
}
export async function del(store: StoreName, id: string): Promise<void> {
  await (await openBio()).delete(store, id);
  notifyChange(store, id);
}

export const putSession = (s: TrainingSession) => put('sessions', s);
export const getSession = (id: string) => get('sessions', id);
export async function saveSession(session: TrainingSession, expectedUpdatedAt?: string): Promise<void> {
  const tx = (await openBio()).transaction('sessions', 'readwrite');
  try {
    const cur = await tx.store.get(session.id);
    if (expectedUpdatedAt !== undefined && cur?.updatedAt !== expectedUpdatedAt) throw new StaleRevError();
    await tx.store.put(session);await tx.done;
  } catch (e) {try {tx.abort();} catch {} await tx.done.catch(() => {});throw e;}
  notifyChange('sessions',session.id);
}
export async function deleteSession(id: string, expectedUpdatedAt?: string): Promise<void> {
  const tx = (await openBio()).transaction('sessions','readwrite');
  try {
    const cur = await tx.store.get(id);
    if (expectedUpdatedAt !== undefined && cur?.updatedAt !== expectedUpdatedAt) throw new StaleRevError();
    await tx.store.delete(id);await tx.done;
  } catch(e) {try {tx.abort();}catch{}await tx.done.catch(()=>{});throw e;}
  notifyChange('sessions',id);
}
/** Newest first. */
export async function listSessions(): Promise<TrainingSession[]> {
  return (await (await openBio()).getAllFromIndex('sessions', 'startedAt')).reverse();
}
export const putRoutine = (r: RoutineV2) => put('routines', r);
export const listRoutines = () => list('routines');
export const putBodyMetric = (m: BodyMetric) => put('bodyMetrics', m);
export const listBodyMetrics = async () => (await openBio()).getAllFromIndex('bodyMetrics', 'at') as Promise<BodyMetric[]>;

export async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
  return ((await (await openBio()).get('meta', key)) as Meta<T> | undefined)?.value;
}
export async function setMeta(key: string, value: unknown): Promise<void> {
  await (await openBio()).put('meta', { key, value } satisfies Meta);
  persistOnce();
  notifyChange('meta', key);
}

export async function getActive(): Promise<{ rev: number; value: ActiveSessionV2 } | null> {
  const m = (await (await openBio()).get('meta', ACTIVE)) as Meta<ActiveSessionV2> | undefined;
  return m ? { rev: m.rev ?? 0, value: m.value } : null;
}

export async function startActive(value: ActiveSessionV2): Promise<void> {
  const db = await openBio();
  const tx = db.transaction('meta', 'readwrite');
  if (await tx.store.get(ACTIVE)) { tx.abort(); await tx.done.catch(() => {}); throw new Error('Ya hay una sesion activa'); }
  const rev = ((await tx.store.get('active-revision'))?.value ?? 0) + 1;
  await tx.store.put({ key: ACTIVE, rev, value } satisfies Meta);
  await tx.store.put({ key: 'active-revision', value: rev } satisfies Meta);
  await tx.done;
  persistOnce();
  notifyChange('meta', ACTIVE);
}

/** Read-compare-put in one tx; rejects with StaleRevError when another tab already bumped rev. */
export async function updateActive(expectedRev: number, fn: (a: ActiveSessionV2) => ActiveSessionV2): Promise<number> {
  const db = await openBio();
  const tx = db.transaction('meta', 'readwrite');
  try {
    const cur = (await tx.store.get(ACTIVE)) as Meta<ActiveSessionV2> | undefined;
    if (!cur || (cur.rev ?? 0) !== expectedRev) throw new StaleRevError();
    const rev = expectedRev + 1;
    await tx.store.put({ key: ACTIVE, rev, value: fn(cur.value) } satisfies Meta);
    await tx.store.put({ key: 'active-revision', value: rev } satisfies Meta);
    await tx.done;
    notifyChange('meta', ACTIVE);
    return rev;
  } catch (e) {
    try { tx.abort(); } catch { /* already finished */ }
    await tx.done.catch(() => {});
    throw e;
  }
}

/** One readwrite tx over sessions + meta: delete active-session, put session. All or nothing. */
export async function finishWorkout(session: TrainingSession, expectedRev?: number): Promise<void> {
  const db = await openBio();
  const tx = db.transaction(['sessions', 'meta'], 'readwrite');
  try {
    if (expectedRev !== undefined) {
      const cur = await tx.objectStore('meta').get(ACTIVE);
      if (!cur || cur.rev !== expectedRev || cur.value.id !== session.id) throw new StaleRevError();
    }
    const activeRow = await tx.objectStore('meta').get(ACTIVE);
    if (activeRow) await tx.objectStore('meta').put({ key: 'active-revision', value: activeRow.rev ?? 0 });
    await tx.objectStore('meta').delete(ACTIVE);
    await tx.objectStore('sessions').put(session);
    await tx.done;
  } catch (e) {
    try { tx.abort(); } catch { /* already finished */ }
    await tx.done.catch(() => {});
    throw e;
  }
  persistOnce();
  notifyChange('sessions', session.id);
  notifyChange('meta', ACTIVE);
}

/** Cancel only the draft revision the caller actually reviewed. */
export async function cancelActive(expectedRev: number): Promise<void> {
  const tx = (await openBio()).transaction('meta', 'readwrite');
  try {
    const cur = await tx.store.get(ACTIVE);
    if (!cur || cur.rev !== expectedRev) throw new StaleRevError();
    await tx.store.put({ key: 'active-revision', value: cur.rev });
    await tx.store.delete(ACTIVE);
    await tx.done;
    notifyChange('meta', ACTIVE);
  } catch (e) { try { tx.abort(); } catch {} await tx.done.catch(() => {}); throw e; }
}
