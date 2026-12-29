import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createLeaderboardEntry, groupConsent, type LeaderboardEntry } from '../domain/leaderboard';
import { createShareConsent, type ShareConsent } from '../domain/sharing';
import {
  SHARING_DB,
  closeSharing,
  forgetSharing,
  hideEntryById,
  listConsents,
  listEntries,
  revokeConsentById,
  saveConsent,
  saveEntry
} from './sharing';

const NOW = '2026-11-03T12:00:00.000Z';
const METRIC = 'handstand-best-seconds' as const;

const consent = (now = NOW): ShareConsent => groupConsent({ audienceId: 'aud_team00000001', metrics: [METRIC], now });

const entryFor = (owner: ShareConsent, value: number, alias: string): LeaderboardEntry =>
  createLeaderboardEntry({ consent: owner, values: { [METRIC]: value }, alias, now: NOW });

const databaseNames = async (): Promise<string[]> => {
  const rows = await indexedDB.databases();
  return rows.map((row) => String(row.name)).filter(Boolean).sort();
};

beforeEach(async () => {
  await closeSharing();
  indexedDB.deleteDatabase(SHARING_DB);
});

describe('sharing store', () => {
  it('owns its own database and nothing else', async () => {
    expect(SHARING_DB).toBe('biohuman-sharing-v1');
    await saveConsent(consent());
    expect(await databaseNames()).toEqual([SHARING_DB]);
  });

  it('round-trips consents and validates on read', async () => {
    const saved = await saveConsent(consent());
    const rows = await listConsents();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(saved);
    expect(rows[0].audience).toBe('group');
  });

  it('revokes by id and keeps the record for the audit', async () => {
    const saved = await saveConsent(consent());
    const revoked = await revokeConsentById(saved.id, '2026-11-04T12:00:00.000Z');
    expect(revoked?.revokedAt).toBe('2026-11-04T12:00:00.000Z');
    expect((await listConsents())[0].revokedAt).toBe('2026-11-04T12:00:00.000Z');
    expect(await revokeConsentById('shr_doesnotexist00000000')).toBeNull();
  });

  it('stores ranking rows and hides them locally', async () => {
    const owner = await saveConsent(consent());
    const row = await saveEntry(entryFor(owner, 42, 'Nube Temprana'));
    expect((await listEntries()).map((item) => item.id)).toEqual([row.id]);
    const hidden = await hideEntryById(row.id);
    expect(hidden?.hidden).toBe(true);
    expect((await listEntries())[0].hidden).toBe(true);
    expect(await hideEntryById('lb_doesnotexist00000000')).toBeNull();
  });

  it('forgets the whole layer without opening another database', async () => {
    const owner = await saveConsent(consent());
    await saveEntry(entryFor(owner, 30, 'Nube'));
    await forgetSharing();
    expect(await databaseNames()).not.toContain(SHARING_DB);
    await closeSharing();
    expect(await listConsents()).toEqual([]);
    expect(await listEntries()).toEqual([]);
  });

  it('rejects a row that does not match its consent', async () => {
    const owner = createShareConsent({ audience: 'invited', audienceId: 'aud_person000001', metrics: [METRIC], now: NOW });
    expect(() => entryFor(owner, 10, 'Nube')).toThrow('grupo');
  });

  it('does not report success if another tab blocks database deletion', async () => {
    await saveConsent(consent());
    const { openDB } = await import('idb');
    const blocker = await openDB(SHARING_DB);
    await expect(forgetSharing()).rejects.toThrow('cierra las otras pestañas');
    blocker.close();
    await forgetSharing();
    expect(await databaseNames()).not.toContain(SHARING_DB);
  });
});
