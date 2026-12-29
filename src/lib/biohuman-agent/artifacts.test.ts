import { describe, expect, it } from 'vitest';

const ARTIFACTS = import.meta.glob(
  [
    '../../../public/exercises-index.json',
    '../../../public/agent-rules.md',
    '../../../public/llms.txt',
    '../../../public/schemas/agent-plan-v1.schema.json',
  ],
  {
    eager: true,
    query: '?raw',
    import: 'default',
  },
) as Record<string, string>;

describe('FEAT-044: generated static agent discovery artifacts', () => {
  it('generates compact public/exercises-index.json matching src/data/exercises.json', () => {
    const raw = ARTIFACTS['../../../public/exercises-index.json'];
    expect(raw, 'Run pnpm run agent:artifacts first').toBeDefined();

    expect(new TextEncoder().encode(raw).length).toBeLessThan(160 * 1024);

    const parsed = JSON.parse(raw);
    expect(parsed.schema).toBe('biohuman/exercises-index-v1');
    expect(parsed.count).toBeGreaterThanOrEqual(300);
    expect(parsed.exercises).toHaveLength(parsed.count);
    expect(parsed.exercises[0].id).toMatch(/^wg:/);
  });

  it('publishes public/agent-rules.md, public/llms.txt and public/schemas/agent-plan-v1.schema.json', () => {
    for (const rel of [
      '../../../public/agent-rules.md',
      '../../../public/llms.txt',
      '../../../public/schemas/agent-plan-v1.schema.json',
    ]) {
      const content = ARTIFACTS[rel];
      expect(content, `Missing ${rel} — run pnpm run agent:artifacts`).toBeDefined();
      expect(content.length).toBeGreaterThan(100);
    }
  });
});
