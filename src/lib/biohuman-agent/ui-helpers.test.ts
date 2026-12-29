import { describe, expect, it } from 'vitest';
import {
  PRIMARY_NAV_TABS,
  SECONDARY_NAV_LINKS,
  buildExternalAgentPrompt,
  formatDiffBadge,
  serializeRoutinePlanJson,
  slugifyFilename,
  tierBadgeLabel,
} from './ui-helpers';
import type { AgentRoutineV2 } from './types';

describe('BioHuman F4 UI helpers', () => {
  it('defines exactly 4 primary mobile tabs and keeps /creditos accessible in secondary nav', () => {
    expect(PRIMARY_NAV_TABS).toHaveLength(4);
    expect(PRIMARY_NAV_TABS.map((t) => t.href)).toEqual(['/', '/entrenar', '/rutinas', '/agente']);
    expect(SECONDARY_NAV_LINKS.some((l) => l.href === '/creditos')).toBe(true);
    expect(SECONDARY_NAV_LINKS.some((l) => l.href === '/biblioteca')).toBe(true);
  });

  it('generates self-contained external agent prompt pointing to canonical URLs', () => {
    const prompt = buildExternalAgentPrompt('https://biohuman.swal.network/');
    expect(prompt).toContain('biohuman/agent-plan-v1');
    expect(prompt).toContain('https://biohuman.swal.network/agent-rules.md');
    expect(prompt).toContain('https://biohuman.swal.network/exercises-index.json');
    expect(prompt).toContain('PROHIBIDO incluir campos médicos');
  });

  it('formats tier labels, diff badges and clean exported JSON filenames', () => {
    expect(tierBadgeLabel('tier1-rules')).toBe('Local · Reglas');
    expect(tierBadgeLabel('tier2-webgpu-mobile', 'qwen-0.5b-mobile')).toBe('GPU · 0.5B');
    expect(tierBadgeLabel('tier3-webgpu-full', 'qwen-3b-desktop')).toBe('GPU · 3B');
    expect(tierBadgeLabel('tier0-mesh-offload')).toBe('Xavier · Mesh');

    expect(formatDiffBadge('collision').tone).toBe('warn');
    expect(slugifyFilename('Espalda Media & Postura (Día 1)')).toBe('espalda-media-postura-dia-1');

    const routine: AgentRoutineV2 = {
      v: 2,
      id: 'espalda-a',
      name: 'Espalda A',
      kind: 'calisthenics',
      updatedAt: '2026-12-18T19:00:00Z',
      items: [
        {
          ref: 'wg:pull-up',
          mode: 'reps',
          sets: 3,
          reps: 8,
          weightKg: 0,
          durationS: 0,
          distanceM: 0,
          restS: 120,
          prog: 'double',
          goal: 'strength',
        },
      ],
    };
    const json = serializeRoutinePlanJson([routine]);
    const parsed = JSON.parse(json);
    expect(parsed.schema).toBe('biohuman/agent-plan-v1');
    expect(parsed.routines[0].id).toBe('espalda-a');
  });
});
