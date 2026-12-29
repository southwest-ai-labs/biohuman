import { describe, expect, it } from 'vitest';

const KIT_SOURCES = import.meta.glob('./**/*.ts', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

const FORBIDDEN_PATTERNS = [
  /from\s+['"]svelte/,
  /from\s+['"]astro/,
  /from\s+['"]@swal\/ui/,
  /from\s+['"]node:/,
  /exercises\.json/,
  /biohuman/i,
];

const IMPORT_SPEC_RE = /(?:from|import)\s+['"]([^'"]+)['"]/g;

function escapesAgentKit(fileKey: string, specifier: string): boolean {
  if (!specifier.startsWith('.')) return false;
  const dirParts = fileKey.replace(/^\.\//, '').split('/').slice(0, -1);
  const specParts = specifier.split('/');
  let depth = dirParts.length;
  for (const part of specParts) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      depth -= 1;
      if (depth < 0) return true;
    } else {
      depth += 1;
    }
  }
  return false;
}

describe('@swal/agent-kit portability boundary (core + runtime + providers + voice + vision + auth + mcp)', () => {
  it('has zero imports escaping src/lib/agent-kit/ and zero framework/node/domain coupling', () => {
    const nonTestFiles = Object.entries(KIT_SOURCES).filter(
      ([key]) => !key.endsWith('.test.ts'),
    );
    expect(nonTestFiles.length).toBeGreaterThanOrEqual(34);

    for (const [fileKey, content] of nonTestFiles) {
      for (const pattern of FORBIDDEN_PATTERNS) {
        expect(
          pattern.test(content),
          `Portability violation in ${fileKey}: matched ${pattern}`,
        ).toBe(false);
      }

      let match: RegExpExecArray | null;
      IMPORT_SPEC_RE.lastIndex = 0;
      while ((match = IMPORT_SPEC_RE.exec(content)) !== null) {
        const spec = match[1];
        expect(
          escapesAgentKit(fileKey, spec),
          `Relative import "${spec}" in ${fileKey} escapes src/lib/agent-kit/`,
        ).toBe(false);
      }
    }
  });
});
