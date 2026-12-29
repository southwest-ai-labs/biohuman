import { describe, expect, it } from 'vitest';
import {
  blockAlias,
  createCommunityProfile,
  emptyCommunity,
  eraseCommunity,
  isBlocked,
  moderationSummary,
  publicProjection,
  reportAlias,
  unblockAlias,
  updateCommunityProfile,
  validateAlias,
  validateCommunityProfile,
  validateCommunityState
} from './community';

const NOW = '2026-11-03T12:00:00.000Z';
const withProfile = () => {
  const profile = createCommunityProfile({ alias: 'Nube Temprana', now: NOW });
  return { ...emptyCommunity(), profile };
};

describe('community alias', () => {
  it('accepts a pseudonym and trims repeated spaces', () => {
    expect(validateAlias('  Nube   Temprana ')).toBe('Nube Temprana');
    expect(validateAlias('runner_07')).toBe('runner_07');
  });

  it.each(['a', 'ab', 'a'.repeat(33), '.ana', 'ana@example.com', 'www.example.com', 'https://x.dev', '+57 3001234567', '4.7110, -74.0721'])(
    'rejects %s',
    (alias) => {
      expect(() => validateAlias(alias)).toThrow();
    }
  );
});

describe('community profile', () => {
  it('is private by default: nothing is projected until discoverability is turned on', () => {
    const profile = createCommunityProfile({ alias: 'Nube Temprana', now: NOW });
    expect(profile.discoverable).toBe(false);
    expect(profile.allowInvitations).toBe('nobody');
    expect(publicProjection({ profile, blocks: [], reports: [] })).toBeNull();
  });

  it('projects only the alias once the person opts in', () => {
    const profile = updateCommunityProfile(createCommunityProfile({ alias: 'Nube Temprana', now: NOW }), { discoverable: true }, NOW);
    const projection = publicProjection({ profile, blocks: [], reports: [] });
    expect(projection).toEqual({ alias: 'Nube Temprana' });
    expect(Object.keys(projection!)).toEqual(['alias']);
  });

  it('refuses to carry health fields', () => {
    const profile = createCommunityProfile({ alias: 'Nube Temprana', now: NOW });
    expect(() => validateCommunityProfile({ ...profile, bodyKg: 70 })).toThrow('campos desconocidos');
    expect(() => validateCommunityProfile({ ...profile, injuries: [] })).toThrow('campos desconocidos');
    expect(() => validateCommunityProfile({ ...profile, v: 2 })).toThrow('versión');
  });

  it('does not accept a health identifier as the community id', () => {
    const profile = createCommunityProfile({ alias: 'Nube Temprana', now: NOW });
    expect(() => validateCommunityProfile({ ...profile, id: 'subj_12345678' })).toThrow('Identificador');
  });
});

describe('blocks and reports', () => {
  it('needs a profile before moderating', () => {
    expect(() => blockAlias(emptyCommunity(), { alias: 'Otra', reason: 'other', now: NOW })).toThrow('perfil comunitario');
    expect(() => reportAlias(emptyCommunity(), { alias: 'Otra', category: 'spam', now: NOW })).toThrow('perfil comunitario');
  });

  it('blocks once, refuses self-blocking and can be undone', () => {
    const state = withProfile();
    const blocked = blockAlias(state, { alias: 'Ruido', reason: 'unwanted-contact', now: NOW });
    expect(blocked.blocks).toHaveLength(1);
    expect(isBlocked(blocked, ' ruido ')).toBe(true);
    expect(blockAlias(blocked, { alias: 'ruido', reason: 'other', now: NOW })).toBe(blocked);
    expect(() => blockAlias(blocked, { alias: 'nube temprana', reason: 'other', now: NOW })).toThrow('bloquearte');
    expect(unblockAlias(blocked, 'RUIDO').blocks).toHaveLength(0);
  });

  it('queues a report with a category and never with contact details', () => {
    const state = withProfile();
    const reported = reportAlias(state, { alias: 'Ruido', category: 'spam', note: 'Mensajes repetidos', now: NOW });
    expect(reported.reports).toHaveLength(1);
    expect(reported.reports[0].status).toBe('queued');
    expect(moderationSummary(reported)).toEqual({ blocks: 0, reports: 1, queued: 1 });
    expect(() => reportAlias(state, { alias: 'Ruido', category: 'spam', note: 'escribe a ana@example.com', now: NOW })).toThrow('datos de contacto');
    expect(() => reportAlias(state, { alias: 'Ruido', category: 'unknown' as never, now: NOW })).toThrow('Categoría');
    expect(() => reportAlias(state, { alias: 'nube temprana', category: 'spam', now: NOW })).toThrow('reportarte');
  });

  it('validates a stored state and rejects unknown keys', () => {
    const state = blockAlias(withProfile(), { alias: 'Ruido', reason: 'harassment', now: NOW });
    expect(validateCommunityState(state)).toEqual(state);
    expect(() => validateCommunityState({ ...state, health: 'x' })).toThrow('campos desconocidos');
  });

  it('erases everything with no tombstone', () => {
    const state = reportAlias(withProfile(), { alias: 'Ruido', category: 'other', now: NOW });
    expect(eraseCommunity()).toEqual({ profile: null, blocks: [], reports: [] });
    expect(Object.keys(eraseCommunity()).sort()).toEqual(Object.keys(state).sort());
  });
});
