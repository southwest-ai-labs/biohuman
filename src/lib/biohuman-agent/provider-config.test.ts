import { describe, expect, it } from 'vitest';
import { filterScopedMcpPayload } from '../agent-kit/auth/e2ee-boundary';
import { isBiohumanFastDeterministicCommand } from './provider-config';

describe('BioHuman F6 provider-config & fast-path safety', () => {
  it('routes quick workout logging & pasted agent-plan JSON to Tier 1 (0 tokens) while leaving open coaching to BYOK/GPU', () => {
    expect(isBiohumanFastDeterministicCommand('hice 8 reps con 10 kg rir 2, descansa 90s')).toBe(true);
    expect(isBiohumanFastDeterministicCommand('analiza mi semana')).toBe(true);
    expect(isBiohumanFastDeterministicCommand('{"schema":"biohuman/agent-plan-v1"}')).toBe(true);
    expect(
      isBiohumanFastDeterministicCommand(
        'crea un bloque de 6 semanas priorizando dominadas y postura cervical',
      ),
    ).toBe(false);
  });

  it('guarantees BYOK apiKey/providerConfig are always stripped by E2EE/MCP cloud boundary', () => {
    const filtered = filterScopedMcpPayload(
      {
        routines: [{ id: 'r1', apiKey: 'must-strip' }],
        'agent-provider-config': { apiKey: 'oc_secret' },
        byokConfig: { bearerToken: 'secret' },
      },
      'scoped-mcp-cloud',
      ['routines', 'agent-provider-config', 'byokConfig'],
    );
    expect(filtered.allowedKeys).toEqual(['routines']);
    expect(filtered.strippedKeys).toContain('agent-provider-config');
    expect(filtered.strippedKeys).toContain('byokConfig');
    expect(filtered.strippedKeys).toContain('routines[0].apiKey');
  });
});
