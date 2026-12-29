import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_LEADERBOARD,
  createLeaderboardEntry,
  groupConsent,
  hideEntry,
  showEntry,
  validateLeaderboardEntry,
  visibleEntries,
  type LeaderboardEntry
} from './leaderboard';
import { createShareConsent, revokeShareConsent, type ShareConsent } from './sharing';

const NOW = '2026-11-03T12:00:00.000Z';
const METRIC = 'handstand-best-seconds' as const;

const consent = (overrides: Partial<Parameters<typeof createShareConsent>[0]> = {}, now = NOW): ShareConsent =>
  groupConsent({ audienceId: 'aud_team00000001', metrics: [METRIC], now, ...overrides });

const entry = (value: number, alias: string, overrides: Partial<Parameters<typeof createLeaderboardEntry>[0]> = {}): LeaderboardEntry =>
  createLeaderboardEntry({
    consent: consent(),
    values: { [METRIC]: value },
    alias,
    now: NOW,
    ...overrides
  });

afterEach(() => {
  delete (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.PUBLIC_EDGE_MESH_ENABLED;
});

describe('leaderboard entries', () => {
  it('requires a group consent: an invited consent is not a ranking', () => {
    const invited = createShareConsent({ audience: 'invited', audienceId: 'aud_person000001', metrics: [METRIC], now: NOW });
    expect(() => createLeaderboardEntry({ consent: invited, values: { [METRIC]: 20 }, alias: 'Nube', now: NOW })).toThrow('grupo');
  });

  it('takes the value from the projection, so a consent cannot be widened', () => {
    const created = entry(45.67, 'Nube Temprana');
    expect(created.metric).toBe(METRIC);
    expect(created.value).toBe(45.7);
    expect(created.alias).toBe('Nube Temprana');
    expect(created.audienceId).toBe('aud_team00000001');
    expect(created.id).toMatch(/^lb_[0-9a-f]{24}$/);
    expect(() => createLeaderboardEntry({ consent: consent(), values: { 'sessions-this-week': 3 }, alias: 'Nube', now: NOW })).toThrow();
  });

  it('refuses an entry built from a raw record with extra fields', () => {
    const created = entry(30, 'Nube');
    expect(() => validateLeaderboardEntry({ ...created, weightKg: 72 })).toThrow('campos desconocidos');
    expect(() => validateLeaderboardEntry({ ...created, sessionId: 'sess_1' })).toThrow('campos desconocidos');
    expect(validateLeaderboardEntry(created)).toEqual(created);
  });

  it('accepts only the closed metric catalogue and its bounds', () => {
    const created = entry(30, 'Nube');
    expect(() => validateLeaderboardEntry({ ...created, metric: 'weight-kg' })).toThrow('Métrica');
    expect(() => validateLeaderboardEntry({ ...created, value: 3601 })).toThrow('fuera de rango');
    expect(() => validateLeaderboardEntry({ ...created, value: -1 })).toThrow('fuera de rango');
    expect(() => validateLeaderboardEntry({ ...created, id: 'lb_1' })).toThrow('Identificador');
  });

  it('hides and shows without touching the consent', () => {
    const created = entry(30, 'Nube');
    const hidden = hideEntry(created);
    expect(hidden.hidden).toBe(true);
    expect(hidden.consentId).toBe(created.consentId);
    expect(showEntry(hidden).hidden).toBeUndefined();
  });
});

describe('who is visible', () => {
  const live = consent();
  const rows = (): LeaderboardEntry[] => [
    createLeaderboardEntry({ consent: live, values: { [METRIC]: 20 }, alias: 'Ana', now: NOW }),
    createLeaderboardEntry({ consent: live, values: { [METRIC]: 60 }, alias: 'Beto', now: NOW }),
    hideEntry(createLeaderboardEntry({ consent: live, values: { [METRIC]: 90 }, alias: 'Oculta', now: NOW })),
    createLeaderboardEntry({ consent: live, values: { [METRIC]: 35 }, alias: 'Carla', now: NOW })
  ];

  it('drops hidden rows and sorts by value', () => {
    const visible = visibleEntries(rows(), { metric: METRIC, audienceId: 'aud_team00000001', consents: [live], now: NOW });
    expect(visible.map((row) => row.alias)).toEqual(['Beto', 'Carla', 'Ana']);
    expect(visible.map((row) => row.value)).toEqual([60, 35, 20]);
  });

  it('retires the rows when the consent that produced them is revoked', () => {
    const active = consent({ expiresDays: 30 });
    const row = createLeaderboardEntry({ consent: active, values: { [METRIC]: 25 }, alias: 'Ana', now: NOW });
    expect(visibleEntries([row], { metric: METRIC, audienceId: 'aud_team00000001', consents: [active], now: NOW })).toHaveLength(1);
    const revoked = revokeShareConsent(active, '2026-11-03T13:00:00.000Z');
    expect(visibleEntries([row], { metric: METRIC, audienceId: 'aud_team00000001', consents: [revoked], now: '2026-11-03T14:00:00.000Z' })).toEqual([]);
  });

  it('retires the rows when the consent expires, and when the device does not know it', () => {
    const short = consent({ expiresDays: 1 });
    const row = createLeaderboardEntry({ consent: short, values: { [METRIC]: 30 }, alias: 'Caduca', now: NOW });
    expect(visibleEntries([row], { metric: METRIC, audienceId: 'aud_team00000001', consents: [short], now: NOW })).toHaveLength(1);
    expect(visibleEntries([row], { metric: METRIC, audienceId: 'aud_team00000001', consents: [short], now: '2026-11-04T13:00:00.000Z' })).toEqual([]);
    expect(visibleEntries([row], { metric: METRIC, audienceId: 'aud_team00000001', consents: [], now: NOW })).toEqual([]);
  });

  it('keeps another metric out of the ranking and respects the limit', () => {
    const sessionsConsent = groupConsent({ audienceId: 'aud_team00000001', metrics: ['sessions-this-week'], now: NOW });
    const sessions = createLeaderboardEntry({
      consent: sessionsConsent,
      values: { 'sessions-this-week': 4 },
      alias: 'Otra métrica',
      now: NOW
    });
    const consents = [live, sessionsConsent];
    const visible = visibleEntries([sessions, ...rows()], { metric: METRIC, audienceId: 'aud_team00000001', consents, now: NOW });
    expect(visible.map((row) => row.alias)).toEqual(['Beto', 'Carla', 'Ana']);

    const four = [...rows(), createLeaderboardEntry({ consent: live, values: { [METRIC]: 55 }, alias: 'Dani', now: NOW })];
    expect(visibleEntries(four, { metric: METRIC, audienceId: 'aud_team00000001', consents: [live], now: NOW, limit: 2 }).map((row) => row.value)).toEqual([60, 55]);
    expect(MAX_LEADERBOARD).toBe(200);
  });

  it('is empty by default, because nothing is consented', () => {
    expect(visibleEntries(rows(), { metric: METRIC, audienceId: 'aud_team00000001', consents: [], now: NOW })).toEqual([]);
  });

  it('does not mix leaderboard rows across group destinations', () => {
    const active = consent();
    const row = createLeaderboardEntry({ consent: active, values: { [METRIC]: 20 }, alias: 'Nube', now: NOW });
    expect(visibleEntries([row], { metric: METRIC, audienceId: 'aud_otherteam0001', consents: [active], now: NOW })).toEqual([]);
  });
});
