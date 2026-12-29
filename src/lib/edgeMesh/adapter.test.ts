// @vitest-environment node
import { describe, expect, it } from 'vitest';

describe('Wave 3 edge mesh adapter stays disabled by default', () => {
  it('imports nothing from @swal/edge-mesh in the local adapter', () => {
    const SOURCES = import.meta.glob(['./index.ts'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
    const source = SOURCES['./index.ts'];
    expect(source).not.toMatch(/from\s+['"]@swal\/edge-mesh/);
  });

  it('publishShare returns null with no flags', async () => {
    const { publishShare } = await import('./index');
    const consent = {
      v: 1,
      id: 'shr_0123456789abcdef',
      audience: 'group',
      audienceId: 'aud_0123456789abcdef',
      metrics: ['handstand-best-seconds'],
      periodDays: 7,
      createdAt: '2026-11-04T00:00:00.000Z',
      expiresAt: '2026-12-04T00:00:00.000Z'
    } as any;
    const result = await publishShare(consent, { 'handstand-best-seconds': 10 }, '2026-11-04T01:00:00.000Z');
    expect(result).toBeNull();
  });

  it('transportEnabled and privacyReviewRecorded are false by default', async () => {
    const { transportEnabled, privacyReviewRecorded } = await import('./index');
    expect(transportEnabled()).toBe(false);
    expect(privacyReviewRecorded()).toBe(false);
  });
});
