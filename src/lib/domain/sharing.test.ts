import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_SHARE_DAYS,
  METRIC_BOUNDS,
  MIN_SHARE_DAYS,
  SHARE_METRICS,
  consentStatus,
  createShareConsent,
  isShareable,
  meshEnabled,
  metricFromRawRecord,
  publicationAllowed,
  publishableShare,
  revokeShareConsent,
  shareProjection,
  signalingConfigured,
  validateShareConsent,
  validateShareValues,
  type ShareConsent
} from './sharing';

const NOW = '2026-11-03T12:00:00.000Z';
const DAY = 86_400_000;

const group = (overrides: Partial<Parameters<typeof createShareConsent>[0]> = {}): ShareConsent =>
  createShareConsent({ audience: 'group', audienceId: 'aud_team00000001', metrics: ['handstand-best-seconds'], now: NOW, ...overrides });

const setFlag = (name: string, value: string | undefined) => {
  const scope = globalThis as { process?: { env?: Record<string, string | undefined> } };
  scope.process ??= { env: {} };
  scope.process.env ??= {};
  if (value === undefined) delete scope.process.env[name];
  else scope.process.env[name] = value;
};

afterEach(() => {
  setFlag('PUBLIC_EDGE_MESH_ENABLED', undefined);
  setFlag('PUBLIC_EDGE_MESH_SIGNALING_URL', undefined);
});

describe('share consent record', () => {
  it('defaults to the local audience and a bounded window', () => {
    const created = createShareConsent({ metrics: ['sessions-this-week'], now: NOW });
    expect(created.audience).toBe('self');
    expect(created.periodDays).toBe(7);
    expect(Date.parse(created.expiresAt) - Date.parse(NOW)).toBe(30 * DAY);
    expect(created.id).toMatch(/^shr_[0-9a-f]{24}$/);
  });

  it('refuses a public audience and an unknown or repeated metric', () => {
    expect(() => createShareConsent({ audience: 'public', metrics: ['sessions-this-week'], now: NOW })).toThrow('pública');
    expect(() => createShareConsent({ metrics: ['weight-kg'], now: NOW })).toThrow('Métrica no compartible');
    expect(() => createShareConsent({ metrics: ['sessions-this-week', 'sessions-this-week'], now: NOW })).toThrow('repetida');
    expect(() => createShareConsent({ metrics: [], now: NOW })).toThrow('al menos una métrica');
  });

  it('requires a destination for invite/group consent and forbids one for local-only consent', () => {
    expect(() => createShareConsent({ audience: 'invited', metrics: ['sessions-this-week'], now: NOW })).toThrow('id opaco');
    expect(() => createShareConsent({ audience: 'group', audienceId: 'team name', metrics: ['sessions-this-week'], now: NOW })).toThrow('id opaco');
    const invited = createShareConsent({ audience: 'invited', audienceId: 'aud_person000001', metrics: ['sessions-this-week'], now: NOW });
    expect(invited.audienceId).toBe('aud_person000001');
    expect(() => validateShareConsent({ ...createShareConsent({ metrics: ['sessions-this-week'], now: NOW }), audienceId: 'aud_person000001' })).toThrow('no lleva destino');
  });

  it('bounds the record window on re-read, not only in the factory', () => {
    const consent = group();
    const short = { ...consent, expiresAt: new Date(Date.parse(NOW) + 6 * 3_600_000).toISOString() };
    const long = { ...consent, expiresAt: new Date(Date.parse(NOW) + (MAX_SHARE_DAYS + 1) * DAY).toISOString() };
    expect(() => validateShareConsent(short)).toThrow('Caducidad');
    expect(() => validateShareConsent(long)).toThrow('Caducidad');
    const exact = { ...consent, expiresAt: new Date(Date.parse(NOW) + MIN_SHARE_DAYS * DAY).toISOString() };
    expect(validateShareConsent(exact)).toEqual(exact);
  });

  it('bounds the described period and rejects unknown fields', () => {
    expect(() => group({ periodDays: 6 })).toThrow('Periodo');
    expect(() => group({ periodDays: 91 })).toThrow('Periodo');
    expect(() => validateShareConsent({ ...group(), weightKg: 72 })).toThrow('campos desconocidos');
    expect(() => validateShareConsent({ ...group(), id: 'shr_short' })).toThrow('Identificador');
  });

  it('walks active → revoked and reports expiry', () => {
    const consent = group();
    expect(consentStatus(consent, NOW)).toBe('active');
    expect(consentStatus(consent, '2026-12-10T12:00:00.000Z')).toBe('expired');
    const revoked = revokeShareConsent(consent, '2026-11-04T12:00:00.000Z');
    expect(consentStatus(revoked, '2026-11-04T13:00:00.000Z')).toBe('revoked');
    expect(revokeShareConsent(revoked, '2026-11-05T12:00:00.000Z')).toBe(revoked);
  });

  it('treats the local audience as not shareable', () => {
    const local = createShareConsent({ audience: 'self', metrics: ['sessions-this-week'], now: NOW });
    expect(isShareable(local, NOW)).toBe(false);
    expect(isShareable(group(), NOW)).toBe(true);
  });
});

describe('values and projection', () => {
  it('accepts only the metrics the consent lists, inside their bounds', () => {
    const consent = group();
    expect(validateShareValues(consent, { 'handstand-best-seconds': 42.34 })).toEqual({ 'handstand-best-seconds': 42.3 });
    expect(() => validateShareValues(consent, { 'sessions-this-week': 3 })).toThrow('no está consentida');
    expect(() => validateShareValues(consent, { 'handstand-best-seconds': 3601 })).toThrow('fuera de rango');
    expect(() => validateShareValues(consent, { 'handstand-best-seconds': -1 })).toThrow('fuera de rango');
    expect(() => validateShareValues(consent, {})).toThrow('No hay valores');
  });

  it('projects nothing for a local, revoked or expired consent', () => {
    const values = { 'handstand-best-seconds': 30 };
    const local = createShareConsent({ audience: 'self', metrics: ['handstand-best-seconds'], now: NOW });
    expect(shareProjection(local, values, NOW)).toBeNull();
    expect(shareProjection(revokeShareConsent(group(), NOW), values, NOW)).toBeNull();
    expect(shareProjection(group(), values, '2027-01-01T12:00:00.000Z')).toBeNull();
  });

  it('projects only allowlisted metrics with their bounds applied', () => {
    const consent = group({ metrics: ['handstand-best-seconds', 'sessions-this-week'] });
    const projection = shareProjection(consent, { 'handstand-best-seconds': 61.26, 'sessions-this-week': 4.6 }, NOW);
    expect(projection).not.toBeNull();
    expect(projection!.audience).toBe('group');
    expect(projection!.audienceId).toBe('aud_team00000001');
    expect(projection!.metrics).toEqual([
      { id: 'handstand-best-seconds', value: 61.3 },
      { id: 'sessions-this-week', value: 5 }
    ]);
    expect(projection!.periodDays).toBe(7);
  });

  it('returns null instead of throwing when a value is out of range', () => {
    expect(shareProjection(group(), { 'handstand-best-seconds': 99_999 }, NOW)).toBeNull();
    expect(shareProjection(group(), { 'sessions-this-week': 2 }, NOW)).toBeNull();
  });

  it('has a closed metric catalogue with plausible bounds', () => {
    expect(SHARE_METRICS).toEqual(['handstand-best-seconds', 'sessions-this-week', 'plan-adherence-pct']);
    for (const metric of SHARE_METRICS) {
      expect(METRIC_BOUNDS[metric].min).toBeGreaterThanOrEqual(0);
      expect(METRIC_BOUNDS[metric].max).toBeGreaterThan(METRIC_BOUNDS[metric].min);
    }
    expect(metricFromRawRecord({ metric: 'sessions-this-week' })).toBe('sessions-this-week');
    expect(metricFromRawRecord({ metric: 'weight-kg' })).toBeNull();
    expect(metricFromRawRecord({ weightKg: 72, id: 'session-1' })).toBeNull();
  });
});

describe('transport gate', () => {
  it('is closed by default and opens only with the flag and an explicit URL', () => {
    expect(meshEnabled()).toBe(false);
    expect(signalingConfigured()).toBe(false);
    expect(publicationAllowed()).toBe(false);

    setFlag('PUBLIC_EDGE_MESH_ENABLED', 'true');
    expect(meshEnabled()).toBe(true);
    expect(publicationAllowed()).toBe(false);

    setFlag('PUBLIC_EDGE_MESH_SIGNALING_URL', 'not a url');
    expect(signalingConfigured()).toBe(false);
    expect(publicationAllowed()).toBe(false);

    setFlag('PUBLIC_EDGE_MESH_SIGNALING_URL', 'https://signal.example.test/room');
    expect(signalingConfigured()).toBe(true);
    expect(publicationAllowed()).toBe(true);
  });

  it('treats any value other than true/1 as off', () => {
    for (const value of ['YES', 'on', '0', 'false', '']) {
      setFlag('PUBLIC_EDGE_MESH_ENABLED', value);
      expect(meshEnabled()).toBe(false);
    }
    setFlag('PUBLIC_EDGE_MESH_ENABLED', '1');
    expect(meshEnabled()).toBe(true);
  });

  it('publishes nothing while the transport gate is closed, even with a valid consent', () => {
    const values = { 'handstand-best-seconds': 30 };
    expect(publishableShare(group(), values, NOW)).toBeNull();
    setFlag('PUBLIC_EDGE_MESH_ENABLED', 'true');
    expect(publishableShare(group(), values, NOW)).toBeNull();
    setFlag('PUBLIC_EDGE_MESH_SIGNALING_URL', 'http://127.0.0.1:9999');
    expect(publishableShare(group(), values, NOW)).not.toBeNull();
  });
});
