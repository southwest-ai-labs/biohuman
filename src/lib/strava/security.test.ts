import { describe, it, expect } from 'vitest';
import { seal, unseal, validatePublication, sameOrigin, json, stravaLocalTime } from './security';
describe('Strava trust boundaries', () => {
  it('uses local wall time for Strava while keeping the original instant for reconciliation',()=>{
    expect(stravaLocalTime('2026-11-03T13:00:00Z','America/Bogota')).toBe('2026-11-03T08:00:00Z');
    expect(stravaLocalTime('2026-07-03T13:00:00Z','Europe/Madrid')).toBe('2026-07-03T15:00:00Z');
    expect(()=>stravaLocalTime('2026-07-03T13:00:00Z','invalid-zone')).toThrow();
  });
  it('encrypts credentials with authenticated athlete context', async () => {
    const key = btoa('x'.repeat(32));
    const ciphertext = await seal(key, 'athlete:1', { access_token: 'secret' });
    expect(ciphertext).not.toContain('secret');
    expect(await unseal(key, 'athlete:1', ciphertext)).toEqual({ access_token: 'secret' });
    await expect(unseal(key, 'athlete:2', ciphertext)).rejects.toThrow();
  });
  it('rejects foreign and missing origins', () => {
    expect(sameOrigin(new Request('https://app.test/api', { headers: { origin: 'https://evil.test' } }), 'https://app.test')).toBe(false);
    expect(sameOrigin(new Request('https://app.test/api'), 'https://app.test')).toBe(false);
  });
  it('requires explicit supported publication and bounded fields', () => {
    expect(() => validatePublication({})).toThrow();
    const valid = { id: 'session-1', name: 'Strength', startedAt: '2026-11-03T10:00:00Z', elapsedSeconds: 120, sportType: 'WeightTraining', confirmed: true };
    expect(validatePublication(valid).sportType).toBe('WeightTraining');
    expect(() => validatePublication({ ...valid, confirmed: false })).toThrow();
    expect(() => validatePublication({ ...valid, sportType: 'Run' })).toThrow();
    expect(() => validatePublication({ ...valid, elapsedSeconds: -1 })).toThrow();
  });
  it('never caches API responses', () => { expect(json({ ok: true }).headers.get('cache-control')).toBe('no-store'); });
});
