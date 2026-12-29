/**
 * Local persistence for the community layer, in its own IndexedDB database.
 *
 * Why a second database: the community identity is independent of the health profile by
 * design. A full health backup restores (and clears) `biohuman-v1`; it must not be able to
 * delete a person's community identity, blocks or reports, and erasing the community layer
 * must not touch a single workout. Separate databases make both directions structural instead
 * of a convention somebody has to remember.
 */
import { openDB, type IDBPDatabase } from 'idb';
import { emptyCommunity, validateCommunityState, type CommunityState } from '../domain/community';
import type { GroupActivity, Invitation, Rsvp } from '../domain/group-activities';
import { validateGroupActivity, validateInvitation, validateRsvp } from '../domain/group-activities';

export const COMMUNITY_DB = 'biohuman-community-v1';
const STATE_KEY = 'self';

let cached: Promise<IDBPDatabase<unknown>> | null = null;
let closing: Promise<void> | null = null;

export function openCommunity(): Promise<IDBPDatabase<unknown>> {
  if (cached) return cached;
  const p = openDB(COMMUNITY_DB, 1, {
    upgrade(db) {
      db.createObjectStore('state', { keyPath: 'key' });
      db.createObjectStore('activities', { keyPath: 'id' }).createIndex('startsAt', 'startsAt');
      db.createObjectStore('invitations', { keyPath: 'id' }).createIndex('activityId', 'activityId');
      db.createObjectStore('rsvps', { keyPath: 'id' }).createIndex('activityId', 'activityId');
    },
    terminated() { cached = null; },
    blocking() { void p.then((db) => db.close()).catch(() => {}); cached = null; }
  });
  cached = p;
  p.catch(() => { if (cached === p) cached = null; });
  return p;
}

export async function closeCommunity(): Promise<void> {
  const p = cached;
  cached = null;
  if (p) (await p.catch(() => null))?.close();
}

export async function loadCommunityState(): Promise<CommunityState> {
  const db = await openCommunity();
  const row = (await db.get('state', STATE_KEY)) as { key: string; value: unknown } | undefined;
  return row ? validateCommunityState(row.value) : emptyCommunity();
}

export async function saveCommunityState(state: CommunityState): Promise<CommunityState> {
  const valid = validateCommunityState(state);
  await (await openCommunity()).put('state', { key: STATE_KEY, value: valid });
  return valid;
}

export async function listActivities(): Promise<GroupActivity[]> {
  const rows = (await (await openCommunity()).getAll('activities')) as unknown[];
  return rows.map(validateGroupActivity).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export async function saveActivity(activity: GroupActivity): Promise<GroupActivity> {
  const valid = validateGroupActivity(activity);
  await (await openCommunity()).put('activities', valid);
  return valid;
}

export async function deleteActivity(id: string): Promise<void> {
  const db = await openCommunity();
  const tx = db.transaction(['activities', 'invitations', 'rsvps'], 'readwrite');
  await tx.objectStore('activities').delete(id);
  for (const store of ['invitations', 'rsvps'] as const) {
    const index = tx.objectStore(store).index('activityId');
    for (const key of await index.getAllKeys(id)) await tx.objectStore(store).delete(key);
  }
  await tx.done;
}

export async function listInvitations(activityId?: string): Promise<Invitation[]> {
  const db = await openCommunity();
  const rows = (activityId ? await db.getAllFromIndex('invitations', 'activityId', activityId) : await db.getAll('invitations')) as unknown[];
  return rows.map(validateInvitation).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function saveInvitation(invitation: Invitation): Promise<Invitation> {
  const valid = validateInvitation(invitation);
  await (await openCommunity()).put('invitations', valid);
  return valid;
}

export async function listRsvps(activityId?: string): Promise<Rsvp[]> {
  const db = await openCommunity();
  const rows = (activityId ? await db.getAllFromIndex('rsvps', 'activityId', activityId) : await db.getAll('rsvps')) as unknown[];
  return rows.map(validateRsvp).sort((a, b) => a.at.localeCompare(b.at));
}

export async function saveRsvps(rows: readonly Rsvp[]): Promise<Rsvp[]> {
  const valid = rows.map(validateRsvp);
  const db = await openCommunity();
  const tx = db.transaction('rsvps', 'readwrite');
  for (const row of valid) await tx.store.put(row);
  await tx.done;
  return valid;
}

/**
 * Total local deletion of the community layer. The health database is not opened, listed or
 * closed here; `biohuman-v1` keeps its records untouched.
 */
export async function forgetCommunity(): Promise<void> {
  if (closing) return closing;
  await closeCommunity();
  const deleting = new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(COMMUNITY_DB);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('No se pudo borrar la capa comunitaria'));
    request.onblocked = () => reject(new Error('No se pudo borrar la capa comunitaria: cierra las otras pestañas y vuelve a intentarlo'));
  });
  closing = deleting;
  try {
    await deleting;
  } finally {
    if (closing === deleting) closing = null;
  }
}
