import { describe, expect, it } from 'vitest';
import { MemoryAgentStorage } from '../agent-kit/proposals';
import { createBiohumanRegistry } from './actions';
import {
  buildSafeAgentContext,
  computePlanDiff,
  exportRoutinesAsAgentPlan,
  formatRepairReport,
  parseAndValidateAgentPlan,
  suggestSlugsFromCatalogue,
} from './agent-plan';
import type {
  AgentCustomExercise,
  AgentPlanV1,
  AgentProgram,
  AgentRoutineV2,
  BiohumanDomainPort,
  CatalogueEntryRef,
} from './types';

const MOCK_CATALOGUE: CatalogueEntryRef[] = [
  { id: 'wg:pull-up', slug: 'pull-up', name: 'Pull Up', name_es: 'Dominada', muscleGroup: 'back', equipment: 'Pull-up Bar', exerciseType: 'bodyweight_reps' },
  { id: 'wg:inverted-row', slug: 'inverted-row', name: 'Inverted Row', name_es: 'Remo invertido', muscleGroup: 'back', equipment: 'Bar', exerciseType: 'bodyweight_reps' },
  { id: 'wg:push-up', slug: 'push-up', name: 'Push Up', name_es: 'Flexión', muscleGroup: 'chest', equipment: 'Bodyweight', exerciseType: 'bodyweight_reps' },
  { id: 'wg:plank', slug: 'plank', name: 'Plank', name_es: 'Plancha', muscleGroup: 'core', equipment: 'Bodyweight', exerciseType: 'duration' },
];

const VALID_PLAN: AgentPlanV1 = {
  schema: 'biohuman/agent-plan-v1',
  generatedAt: '2026-12-18T18:00:00Z',
  generatedBy: 'gemini',
  summary: 'Bloque de postura y espalda media con calistenia base.',
  safetyNotes: ['Propuesta editable de entrenamiento general.'],
  customExercises: [
    {
      slug: 'wall-chin-tuck',
      name: 'Wall Chin Tuck',
      name_es: 'Retracción cervical en pared',
      muscleGroup: 'neck',
      equipment: 'Wall',
      exerciseType: 'duration',
      instructions: 'Espalda y nuca contra la pared, retracción suave del mentón.',
    },
  ],
  routines: [
    {
      v: 2,
      id: 'ag-postura-espalda-a',
      name: 'Postura y Espalda A',
      kind: 'calisthenics',
      updatedAt: '2026-12-18T18:00:00Z',
      items: [
        {
          ref: 'wg:inverted-row',
          mode: 'reps',
          sets: 4,
          repsMin: 6,
          reps: 10,
          weightKg: 0,
          durationS: 0,
          distanceM: 0,
          restS: 120,
          prog: 'double',
          goal: 'strength',
        },
        {
          ref: 'custom:wall-chin-tuck',
          mode: 'time',
          sets: 3,
          reps: 0,
          weightKg: 0,
          durationS: 20,
          distanceM: 0,
          restS: 45,
          prog: 'time',
          goal: 'mobility',
        },
      ],
    },
  ],
  program: {
    id: 'program-postura-4w',
    name: 'Postura 4 semanas',
    goal: 'strength',
    startDate: '2026-12-21',
    weeks: 4,
    daysPerWeek: 3,
    days: [
      { week: 1, day: 1, routineId: 'ag-postura-espalda-a' },
      { week: 1, day: 3, routineId: 'ag-postura-espalda-a' },
      { week: 1, day: 5, routineId: 'ag-postura-espalda-a' },
    ],
    deload: { everyNWeeks: 4, factor: 0.7, reactive: true },
    source: 'user',
  },
};

function makeInMemoryPort(): BiohumanDomainPort {
  const routines = new Map<string, AgentRoutineV2>();
  const customs = new Map<string, AgentCustomExercise>();
  let program: AgentProgram | undefined;

  return {
    getTrainingProfile: async () => ({ goal: 'strength', level: 'intermediate', daysPerWeek: 3, units: 'kg' }),
    searchCatalogue: (q) => {
      const all: CatalogueEntryRef[] = [
        ...MOCK_CATALOGUE,
        ...Array.from(customs.values()).map((c) => ({
          id: `custom:${c.slug}`,
          slug: c.slug,
          name: c.name,
          name_es: c.name_es,
          muscleGroup: c.muscleGroup,
          equipment: c.equipment,
          exerciseType: c.exerciseType,
        })),
      ];
      if (!q) return all;
      const needle = q.toLowerCase();
      return all.filter((e) => `${e.slug} ${e.name} ${e.name_es ?? ''}`.toLowerCase().includes(needle));
    },
    hasCatalogueRef: (ref) =>
      MOCK_CATALOGUE.some((e) => e.id === ref) ||
      Array.from(customs.keys()).some((slug) => `custom:${slug}` === ref),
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
    getHistorySummary: async (days = 28) => ({
      periodDays: days,
      totalSessions: 0,
      totalSets: 0,
      totalVolumeKg: 0,
      recent: [],
    }),
  };
}

const VALIDATOR_DEPS = {
  hasWgSlug: (slug: string) => MOCK_CATALOGUE.some((e) => e.slug === slug),
  suggestWgSlugs: (slug: string, limit?: number) => suggestSlugsFromCatalogue(slug, MOCK_CATALOGUE, limit),
};

describe('biohuman/agent-plan-v1 validator & hostile payload suite', () => {
  it('accepts a valid plan with wg:* + custom:* exercises and weekly program (even wrapped in markdown fences)', () => {
    const fenced = '```json\n' + JSON.stringify(VALID_PLAN, null, 2) + '\n```';
    const res = parseAndValidateAgentPlan(fenced, VALIDATOR_DEPS);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.routines).toHaveLength(1);
      expect(res.value.customExercises?.[0].slug).toBe('wall-chin-tuck');
    }
  });

  it('rejects unknown wg:* slug and attaches fuzzy suggestions for 1-round auto-repair', () => {
    const broken = structuredClone(VALID_PLAN);
    broken.routines[0].items[0].ref = 'wg:inverted-rows-bar' as any;

    const res = parseAndValidateAgentPlan(broken, VALIDATOR_DEPS);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const issue = res.issues.find((i) => i.code === 'UNKNOWN_WG_EXERCISE');
      expect(issue).toBeDefined();
      expect(issue?.suggestions).toContain('wg:inverted-row');
      const report = formatRepairReport(res.issues);
      expect(report).toContain('wg:inverted-row');
    }
  });

  it('rejects undeclared custom:* exercise', () => {
    const broken = structuredClone(VALID_PLAN);
    broken.customExercises = [];
    const res = parseAndValidateAgentPlan(broken, VALIDATOR_DEPS);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.code === 'UNDECLARED_CUSTOM_EXERCISE')).toBe(true);
    }
  });

  it('rejects prototype pollution, medical fields, unknown keys and modality mismatches', () => {
    const protoRes = parseAndValidateAgentPlan('{"__proto__":{"x":1},"schema":"biohuman/agent-plan-v1"}', VALIDATOR_DEPS);
    expect(protoRes.ok).toBe(false);
    if (!protoRes.ok) expect(protoRes.issues[0].code).toBe('FORBIDDEN_PROTO_KEY');

    const medicalPayload = { ...structuredClone(VALID_PLAN), injuries: ['herniated disc'] };
    const medRes = parseAndValidateAgentPlan(medicalPayload, VALIDATOR_DEPS);
    expect(medRes.ok).toBe(false);
    if (!medRes.ok) expect(medRes.issues[0].code).toBe('FORBIDDEN_MEDICAL_FIELD');

    const badModality = structuredClone(VALID_PLAN);
    badModality.routines[0].items[0].repsMin = 15;
    badModality.routines[0].items[0].reps = 8;
    badModality.routines[0].items[1].durationS = 0;
    const modRes = parseAndValidateAgentPlan(badModality, VALIDATOR_DEPS);
    expect(modRes.ok).toBe(false);
    if (!modRes.ok) {
      expect(modRes.issues.some((i) => i.code === 'INVALID_REP_RANGE')).toBe(true);
      expect(modRes.issues.some((i) => i.code === 'MODE_COHERENCE')).toBe(true);
    }
  });

  it('detects routine ID collisions in diff and supports export + safe context', () => {
    const diff = computePlanDiff(VALID_PLAN, [VALID_PLAN.routines[0]], new Set());
    expect(diff.hasCollisions).toBe(true);
    expect(diff.items.some((i) => i.op === 'collision')).toBe(true);

    const exported = exportRoutinesAsAgentPlan([VALID_PLAN.routines[0]]);
    expect(exported.schema).toBe('biohuman/agent-plan-v1');

    const ctx = buildSafeAgentContext({
      profile: { goal: 'strength', equipment: ['Pull-up Bar'] },
      routines: [VALID_PLAN.routines[0]],
    });
    expect(ctx.schema).toBe('biohuman/agent-context-v1');
    expect(ctx.currentRoutines).toHaveLength(1);
  });

  it('runs end-to-end propose -> approve -> undo through BioHuman ActionRegistry', async () => {
    const storage = new MemoryAgentStorage();
    const reg = createBiohumanRegistry(storage);
    const port = makeInMemoryPort();

    const proposed = await reg.invoke(
      'biohuman.plan.propose',
      { plan: VALID_PLAN },
      port,
      { origin: 'json-import', actor: 'gemini' },
    );
    expect(proposed.status).toBe('proposed');
    expect(await port.listRoutines()).toHaveLength(0);

    if (proposed.status !== 'proposed') throw new Error('expected proposed');

    const approved = await reg.approveProposal(proposed.proposal.id, port, 'user');
    expect(approved.status).toBe('ok');
    expect(await port.listRoutines()).toHaveLength(1);
    expect(await port.listCustomExercises()).toHaveLength(1);
    expect((await port.getActiveProgram())?.id).toBe('program-postura-4w');

    // Full undo restores clean state
    const undone = await reg.undoLast(port, 'user');
    expect(undone.ok).toBe(true);
    expect(await port.listRoutines()).toHaveLength(0);
    expect(await port.listCustomExercises()).toHaveLength(0);
    expect(await port.getActiveProgram()).toBeUndefined();
  });
});
