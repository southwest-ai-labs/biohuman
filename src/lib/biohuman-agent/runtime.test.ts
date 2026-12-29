import { describe, expect, it } from 'vitest';
import { MemoryAgentStorage } from '../agent-kit/proposals';
import type { EngineState, WebLlmClientPort } from '../agent-kit/runtime/types';
import { parseSetUtterance } from './deterministic-intent';
import { createBiohumanAgentRuntime } from './runtime';
import type {
  AgentCustomExercise,
  AgentProgram,
  AgentRoutineV2,
  BiohumanDomainPort,
  CatalogueEntryRef,
} from './types';

const SAMPLE_CATALOGUE: CatalogueEntryRef[] = [
  { id: 'wg:pull-up', slug: 'pull-up', name: 'Pull Up', name_es: 'Dominada', muscleGroup: 'back', equipment: 'Pull-up Bar', exerciseType: 'bodyweight_reps' },
  { id: 'wg:inverted-row', slug: 'inverted-row', name: 'Inverted Row', name_es: 'Remo invertido', muscleGroup: 'back', equipment: 'Pull-up Bar', exerciseType: 'bodyweight_reps' },
  { id: 'wg:push-up', slug: 'push-up', name: 'Push Up', name_es: 'Flexión', muscleGroup: 'chest', equipment: 'Bodyweight', exerciseType: 'bodyweight_reps' },
  { id: 'wg:plank', slug: 'plank', name: 'Plank', name_es: 'Plancha', muscleGroup: 'core', equipment: 'Bodyweight', exerciseType: 'duration' },
];

const SEED_ROUTINE: AgentRoutineV2 = {
  v: 2,
  id: 'espalda-base',
  name: 'Espalda Base',
  kind: 'calisthenics',
  updatedAt: '2026-12-18T18:00:00Z',
  items: [
    { ref: 'wg:pull-up', mode: 'reps', sets: 4, reps: 8, weightKg: 0, durationS: 0, distanceM: 0, restS: 120, prog: 'double', goal: 'strength' },
    { ref: 'wg:inverted-row', mode: 'reps', sets: 4, reps: 10, weightKg: 0, durationS: 0, distanceM: 0, restS: 120, prog: 'double', goal: 'strength' },
    { ref: 'wg:push-up', mode: 'reps', sets: 4, reps: 12, weightKg: 0, durationS: 0, distanceM: 0, restS: 90, prog: 'double', goal: 'strength' },
    { ref: 'wg:plank', mode: 'time', sets: 4, reps: 0, weightKg: 0, durationS: 45, distanceM: 0, restS: 60, prog: 'time', goal: 'mobility' },
    { ref: 'wg:pull-up', mode: 'reps', sets: 3, reps: 6, weightKg: 0, durationS: 0, distanceM: 0, restS: 120, prog: 'double', goal: 'strength' },
  ],
};

function makeFakeDomainPort(): BiohumanDomainPort {
  const routines = new Map<string, AgentRoutineV2>([[SEED_ROUTINE.id, structuredClone(SEED_ROUTINE)]]);
  const customs = new Map<string, AgentCustomExercise>();
  let program: AgentProgram | undefined;

  return {
    getTrainingProfile: async () => ({ goal: 'strength', level: 'intermediate', daysPerWeek: 3, units: 'kg' }),
    searchCatalogue: (q, muscle, equipment) =>
      SAMPLE_CATALOGUE.filter((e) => {
        if (muscle && e.muscleGroup !== muscle) return false;
        if (equipment && e.equipment !== equipment) return false;
        if (q && !`${e.slug} ${e.name} ${e.name_es ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false;
        return true;
      }),
    hasCatalogueRef: (ref) => SAMPLE_CATALOGUE.some((e) => e.id === ref),
    listCustomExercises: async () => Array.from(customs.values()),
    upsertCustomExercise: async (ex) => {
      customs.set(ex.slug, ex);
    },
    deleteCustomExercise: async (slug) => {
      customs.delete(slug);
    },
    listRoutines: async () => Array.from(routines.values()),
    getRoutine: async (id) => routines.get(id),
    upsertRoutine: async (r) => {
      routines.set(r.id, r);
    },
    deleteRoutine: async (id) => {
      routines.delete(id);
    },
    getActiveProgram: async () => program,
    saveProgram: async (p) => {
      program = p;
    },
    deleteProgram: async () => {
      program = undefined;
    },
    getHistorySummary: async (days = 7) => ({
      periodDays: days,
      totalSessions: 3,
      totalSets: 24,
      totalVolumeKg: 3200,
      recent: [],
    }),
  };
}

class StubGpuClient implements WebLlmClientPort {
  state: EngineState = 'idle';
  loadedModelId: string | null = null;
  queue: string[] = [];

  async init(modelId: string): Promise<void> {
    this.loadedModelId = modelId;
    this.state = 'ready';
  }
  async generateJson(): Promise<string> {
    return this.queue.shift() ?? '{"reply":"Listo"}';
  }
  async unload(): Promise<void> {
    this.state = 'unloaded';
    this.loadedModelId = null;
  }
  async purgeCache(): Promise<number> {
    this.state = 'idle';
    this.loadedModelId = null;
    return 1;
  }
  onDeviceLost(): () => void {
    return () => {};
  }
  dispose(): void {}
}

describe('BioHuman Agent Runtime (Tier 1 offline + WebGPU repair)', () => {
  it('parses hands-free set utterances cleanly', () => {
    expect(parseSetUtterance('hice 8 reps con 12.5 kg rir 2, descansa 90s')).toEqual({
      reps: 8,
      weightKg: 12.5,
      rir: 2,
      restS: 90,
    });
    expect(parseSetUtterance('aguanté 35 segundos')).toEqual({ durationS: 35 });
  });

  it('handles weekly analysis, Spanish exercise search and 20-min routine adjustment in Tier 1 offline', async () => {
    const port = makeFakeDomainPort();
    const { runIntent, registry } = createBiohumanAgentRuntime({
      storage: new MemoryAgentStorage(),
      domainPort: port,
      webLlmClient: new StubGpuClient(),
    });

    const summary = await runIntent('analiza mi semana');
    expect(summary.ok).toBe(true);
    expect(summary.tierUsed).toBe('tier1-rules');
    expect(summary.reply).toContain('3 sesión(es)');

    const search = await runIntent('busca ejercicios de espalda en barra');
    expect(search.ok).toBe(true);
    expect(search.reply).toContain('wg:pull-up');

    const adjust = await runIntent('hoy solo tengo 20 min, ajusta la rutina');
    expect(adjust.ok).toBe(true);
    expect(adjust.proposalId).toBeDefined();

    // Approving proposal trims routine from 5 exercises to 4 with max 3 sets & <=75s rest
    const approved = await registry.approveProposal(adjust.proposalId!, port, 'user');
    expect(approved.status).toBe('ok');
    const updated = await port.getRoutine('espalda-base');
    expect(updated?.items).toHaveLength(4);
    expect(updated?.items[0].sets).toBe(3);
    expect(updated?.items[0].restS).toBe(75);

    // Undo restores original 5-exercise routine
    await registry.undoLast(port, 'user');
    expect((await port.getRoutine('espalda-base'))?.items).toHaveLength(5);
  });

  it('executes WebGPU local tool call with 1-round auto-repair against BioHuman ActionRegistry', async () => {
    const stubGpu = new StubGpuClient();
    const port = makeFakeDomainPort();
    const { router, runIntent } = createBiohumanAgentRuntime({
      storage: new MemoryAgentStorage(),
      domainPort: port,
      webLlmClient: stubGpu,
      probeEnv: {
        navigator: {
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          deviceMemory: 16,
          gpu: {
            requestAdapter: async () => ({
              info: { description: 'RX 6600' },
              limits: { maxBufferSize: 2 * 1024 * 1024 * 1024 },
            }),
          },
        },
      },
    });

    await router.enableLocalGpu();

    // First response omits required "id", second response succeeds
    stubGpu.queue.push(
      JSON.stringify({ reply: 'Busco rutina', toolCall: { action: 'biohuman_routine_get', arguments: {} } }),
      JSON.stringify({ reply: 'Aquí está tu rutina Espalda Base.', toolCall: { action: 'biohuman_routine_get', arguments: { id: 'espalda-base' } } }),
    );

    const res = await runIntent('muéstrame mi rutina espalda-base');
    expect(res.ok).toBe(true);
    expect(res.tierUsed).toBe('tier3-webgpu-full');
    expect(res.repairRoundsUsed).toBe(1);
    expect((res.data as AgentRoutineV2).id).toBe('espalda-base');
  });
});
