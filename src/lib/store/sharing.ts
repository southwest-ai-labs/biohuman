/**
 * Local persistence for the Wave 3 sharing layer, in its own database.
 *
 * Three databases now exist for three lifecycles: `biohuman-v1` (health, encrypted backup),
 * `biohuman-community-v1` (pseudonym, blocks, reports, invitations) and
 * `biohuman-sharing-v1` (the consents and the ranking rows derived from them). A full health
 * restore must not silently re-create a sharing consent, and forgetting the sharing layer must not
 * touch a workout — separate stores make that structural instead of a convention.
 *
 * Nothing here opens a connection, a socket or a peer: the transport gate lives in
 * `domain/sharing.ts` and this module never reads it.
 */
import { openDB, type IDBPDatabase } from 'idb';
import { revokeShareConsent, validateShareConsent, type ShareConsent } from '../domain/sharing';
import { hideEntry, validateLeaderboardEntry, type LeaderboardEntry } from '../domain/leaderboard';

export const SHARING_DB = 'biohuman-sharing-v1';

let cached: Promise<IDBPDatabase<unknown>> | null = null;
let closing: Promise<void> | null = null;

export function openSharing(): Promise<IDBPDatabase<unknown>> {
  if (cached) return cached;
  const p = openDB(SHARING_DB, 1, {
    upgrade(db) {
      db.createObjectStore('consents', { keyPath: 'id' }).createIndex('expiresAt', 'expiresAt');
      db.createObjectStore('entries', { keyPath: 'id' }).createIndex('consentId', 'consentId');
    },
    terminated() { cached = null; },
    blocking() { void p.then((db) => db.close()).catch(() => {}); cached = null; }
  });
  cached = p;
  p.catch(() => { if (cached === p) cached = null; });
  return p;
}

export async function closeSharing(): Promise<void> {
  const p = cached;
  cached = null;
  if (p) (await p.catch(() => null))?.close();
}

export async function listConsents(): Promise<ShareConsent[]> {
  const rows = (await (await openSharing()).getAll('consents')) as unknown[];
  return rows.map(validateShareConsent).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveConsent(consent: ShareConsent): Promise<ShareConsent> {
  const valid = validateShareConsent(consent);
  await (await openSharing()).put('consents', valid);
  return valid;
}

/** Revoking keeps the record (so an audit can see it) and updates only `revokedAt`. */
export async function revokeConsentById(id: string, now = new Date().toISOString()): Promise<ShareConsent | null> {
  const db = await openSharing();
  const row = (await db.get('consents', id)) as unknown;
  if (row === undefined) return null;
  const valid = revokeShareConsent(validateShareConsent(row), now);
  await db.put('consents', valid);
  return valid;
}

export async function listEntries(): Promise<LeaderboardEntry[]> {
  const rows = (await (await openSharing()).getAll('entries')) as unknown[];
  return rows.map(validateLeaderboardEntry).sort((a, b) => b.at.localeCompare(a.at));
}

export async function saveEntry(entry: LeaderboardEntry): Promise<LeaderboardEntry> {
  const valid = validateLeaderboardEntry(entry);
  await (await openSharing()).put('entries', valid);
  return valid;
}

export async function hideEntryById(id: string): Promise<LeaderboardEntry | null> {
  const db = await openSharing();
  const row = (await db.get('entries', id)) as unknown;
  if (row === undefined) return null;
  const valid = hideEntry(validateLeaderboardEntry(row));
  await db.put('entries', valid);
  return valid;
}

/**
 * Total local deletion of the sharing layer: consents, entries and the database itself. Neither
 * `biohuman-v1` nor `biohuman-community-v1` is opened here.
 */
export async function forgetSharing(): Promise<void> {
  if (closing) return closing;
  await closeSharing();
  const deleting = new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(SHARING_DB);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('No se pudo borrar la capa de compartir'));
    request.onblocked = () => reject(new Error('No se pudo borrar la capa de compartir: cierra las otras pestañas y vuelve a intentarlo'));
  });
  closing = deleting;
  try {
    await deleting;
  } finally {
    if (closing === deleting) closing = null;
  }
}
