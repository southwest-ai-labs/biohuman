// @vitest-environment node
//
// Privacy boundary for the Wave 1 records. The profile, the weekly plan and the
// off-catalogue marks must stay on the device: no network call, no Xavier, no Edge Mesh and
// no Strava import in the modules that own them. This reads the real source files via Vite's
// `?raw` imports (and fails loudly if it is not reading them) instead of re-declaring the
// rules in a parallel model that could drift from the code.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob(['./training-plan.ts', './skill-measures.ts', '../store/plan.ts'], {
  eager: true,
  query: '?raw',
  import: 'default'
}) as Record<string, string>;

const FORBIDDEN = [
  /\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /\bWebSocket\b/,
  /from\s+['"][^'"]*(mesh|xavier|xavierSync|strava|surreal|yjsFleet)[^'"]*['"]/i,
  /\blocalStorage\b/, /\bnavigator\.serviceWorker\b/
];

const scan = (source: string) => FORBIDDEN.filter((pattern) => pattern.test(source)).map(String);

describe('wave 1 records stay on the device', () => {
  it('the scanner itself is not blind', () => {
    expect(scan("await fetch('/api/health')")).toHaveLength(1);
    expect(scan("import { publish } from './mesh'")).toHaveLength(1);
    expect(scan('const x = 1;')).toEqual([]);
  });

  it('reads every module under test', () => {
    const keys = Object.keys(SOURCES).sort();
    expect(keys).toHaveLength(3);
    for (const source of Object.values(SOURCES)) expect(source.length).toBeGreaterThan(500);
  });

  it.each(Object.entries(SOURCES))('%s makes no outbound call', (file, source) => {
    expect(source).toMatch(/export (function|async function|interface|type|const)/);
    expect(scan(source)).toEqual([]);
  });

  it('the only allowed external surface is the canonical local store', () => {
    const plan = Object.entries(SOURCES).find(([file]) => file.endsWith('store/plan.ts'))?.[1] ?? '';
    const imports = [...plan.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]).sort();
    expect(imports).toEqual(['../domain/skill-measures', '../domain/training-plan', '../model/types', './repo', './validate']);
  });
});
