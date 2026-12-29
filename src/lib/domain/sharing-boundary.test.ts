// @vitest-environment node
//
// Wave 3 boundary: the sharing layer is local, closed by default and transport-free. These tests
// read the real sources through Vite `?raw` imports, so the contract cannot drift from the code,
// and the first test proves the scanner is not blind.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob(['./sharing.ts', './leaderboard.ts', '../store/sharing.ts'], {
  eager: true,
  query: '?raw',
  import: 'default'
}) as Record<string, string>;

const FORBIDDEN = [
  /\bfetch\s*\(/,
  /XMLHttpRequest/,
  /sendBeacon/,
  /\bWebSocket\b/,
  /\bEventSource\b/,
  /\bRTCPeerConnection\b/,
  /@swal\/edge-mesh/,
  /from\s+['"][^'"]*(mesh|xavier|xavierSync|strava|surreal|yjsFleet)[^'"]*['"]/i,
  /\blocalStorage\b/,
  /\bnavigator\.serviceWorker\b/
];

/** The sharing layer must not read the health layer: it receives numbers, never records. */
const HEALTH_IMPORTS = [
  /from\s+['"][^'"]*store\/(app|repo|db|plan|validate)['"]/,
  /from\s+['"][^'"]*lib\/training['"]/,
  /from\s+['"][^'"]*(domain\/(training-plan|skill-measures)|model\/types)['"]/,
  /from\s+['"][^'"]*store\/(workout|history|body)/i
];

const scan = (source: string) => [...FORBIDDEN, ...HEALTH_IMPORTS].filter((pattern) => pattern.test(source)).map(String);

/** Code without comments: prose is allowed to name the databases, code must still respect them. */
const code = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('wave 3 sharing layer stays local and closed', () => {
  it('the scanner itself is not blind', () => {
    expect(scan("await fetch('/api/share')")).toHaveLength(1);
    expect(scan("import { publish } from '../mesh'")).toHaveLength(1);
    expect(scan("import { open } from '@swal/edge-mesh/web'").length).toBeGreaterThan(0);
    expect(scan("const peer = new RTCPeerConnection(cfg)")).toHaveLength(1);
    expect(scan("import { listSessions } from '../store/repo'")).toHaveLength(1);
    expect(scan('const x = 1;')).toEqual([]);
  });

  it('reads every module under test', () => {
    expect(Object.keys(SOURCES).sort()).toEqual(['../store/sharing.ts', './leaderboard.ts', './sharing.ts']);
    for (const source of Object.values(SOURCES)) expect(source.length).toBeGreaterThan(200);
  });

  it.each(Object.entries(SOURCES))('%s makes no outbound call and imports no health module', (file, source) => {
    expect(scan(source), `${file} violates the wave 3 boundary`).toEqual([]);
  });

  it('has exactly one place to read the transport flags, and it starts closed', () => {
    const sharing = SOURCES['./sharing.ts'];
    expect(sharing).toContain("export const ENABLED_FLAG = 'PUBLIC_EDGE_MESH_ENABLED'");
    expect(sharing).toContain("export const SIGNALING_FLAG = 'PUBLIC_EDGE_MESH_SIGNALING_URL'");
    expect(sharing).toContain('export function publicationAllowed');
    expect(sharing).toContain('return meshEnabled() && signalingConfigured();');
    // The default is a closed gate: no truthy fallback anywhere in the flag readers.
    expect(sharing).toMatch(/const flag = readFlag\(ENABLED_FLAG\);\s*\n\s*return flag === 'true' \|\| flag === '1';/);
    for (const other of ['../store/sharing.ts', './leaderboard.ts']) {
      expect(SOURCES[other]).not.toContain('PUBLIC_EDGE_MESH_ENABLED');
      expect(SOURCES[other]).not.toContain('PUBLIC_EDGE_MESH_SIGNALING_URL');
    }
  });

  it('exposes one publish entry point and nothing that connects on import', () => {
    const sharing = SOURCES['./sharing.ts'];
    expect(sharing).toContain('export function publishableShare');
    expect(sharing).toContain('export function shareProjection');
    for (const source of Object.values(SOURCES)) {
      // No peer or socket is constructed anywhere, and the store is opened by callers only.
      expect(code(source)).not.toMatch(/new\s+(WebSocket|RTCPeerConnection|EventSource)/);
      expect(code(source)).not.toMatch(/^openSharing\(\)/m);
    }
  });

  it('keeps the sharing database separate from health and community', () => {
    const store = code(SOURCES['../store/sharing.ts']);
    expect(store).toContain("export const SHARING_DB = 'biohuman-sharing-v1'");
    expect(store).not.toContain("'biohuman-v1'");
    expect(store).not.toContain("'biohuman-community-v1'");
    expect(store).toContain('deleteDatabase');
    // Only the closed metric allowlist may reach a projection.
    const leaderboard = code(SOURCES['./leaderboard.ts']);
    expect(leaderboard).toContain('SHARE_METRICS');
    expect(leaderboard).not.toMatch(/weight|diagnos|bodyFat|route/i);
  });
});
