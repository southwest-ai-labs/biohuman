// @vitest-environment node
//
// Wave 2 boundary: the community layer is local, independent of the health layer and closed by
// default. These tests read the real sources through Vite `?raw` imports, so the contract cannot
// drift from the code, and the first test proves the scanner is not blind.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob(
  ['./community.ts', './group-activities.ts', '../store/community.ts', '../../components/CommunityPanel.svelte', '../../pages/comunidad.astro'],
  { eager: true, query: '?raw', import: 'default' }
) as Record<string, string>;

const FORBIDDEN = [
  /\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /\bWebSocket\b/, /\bEventSource\b/,
  /from\s+['"][^'"]*(mesh|xavier|xavierSync|strava|surreal|yjsFleet)[^'"]*['"]/i,
  /\blocalStorage\b/, /\bnavigator\.serviceWorker\b/
];

/** The community layer must not reach into the health layer at all. */
const HEALTH_IMPORTS = [
  /from\s+['"][^'"]*store\/(app|repo|db|plan|validate)['"]/,
  /from\s+['"][^'"]*lib\/training['"]/,
  /from\s+['"][^'"]*(domain\/(training-plan|skill-measures)|model\/types)['"]/
];

const scan = (source: string) => [...FORBIDDEN, ...HEALTH_IMPORTS].filter((pattern) => pattern.test(source)).map(String);

describe('wave 2 community layer stays local and independent', () => {
  it('the scanner itself is not blind', () => {
    expect(scan("await fetch('/api/community')")).toHaveLength(1);
    expect(scan("import { publish } from './mesh'")).toHaveLength(1);
    expect(scan("import { listSessions } from '../store/repo'")).toHaveLength(1);
    expect(scan('const x = 1;')).toEqual([]);
  });

  it('reads every module under test', () => {
    const keys = Object.keys(SOURCES).sort();
    expect(keys).toHaveLength(5);
    for (const source of Object.values(SOURCES)) expect(source.length).toBeGreaterThan(200);
  });

  it.each(Object.entries(SOURCES))('%s makes no outbound call and imports no health module', (file, source) => {
    expect(scan(source), `${file} violates the wave 2 boundary`).toEqual([]);
  });

  it('the community store owns its database and nothing else', () => {
    const store = SOURCES['../store/community.ts'];
    const imports = [...store.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]).sort();
    expect(imports).toEqual(['../domain/community', '../domain/group-activities', '../domain/group-activities', 'idb']);
    expect(store).toContain("export const COMMUNITY_DB = 'biohuman-community-v1'");
    expect(store).toContain('deleteDatabase');
  });

  it('shares nothing by default: private profile, invitation-only audience, allowlisted fields', () => {
    const community = SOURCES['./community.ts'];
    const activities = SOURCES['./group-activities.ts'];
    expect(community).toContain('discoverable: false');
    expect(community).toContain("allowInvitations: 'nobody'");
    expect(community).toContain('export function publicProjection');
    expect(activities).toContain("export type Audience = 'invited' | 'group';");
    expect(activities).toContain('export function invitationProjection');
    expect(activities).toContain('invitationStatus(invitation, now)');
  });

  it('the UI states that nothing is published yet', () => {
    const panel = SOURCES['../../components/CommunityPanel.svelte'];
    expect(panel).toContain('Wave 3');
    expect(panel).toContain('se comparte con nadie');
  });
});
