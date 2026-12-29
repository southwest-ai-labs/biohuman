// BioHuman — Canonical ActionRegistry wiring (1:1 parity with MCP_TOOLS_CATALOG.md)
import { ActionRegistry } from '../agent-kit/registry';
import { isPlainObject } from '../agent-kit/safety';
import type { AgentKitStoragePort } from '../agent-kit/types';
import {
  computePlanDiff,
  parseAndValidateAgentPlan,
  suggestSlugsFromCatalogue,
} from './agent-plan';
import type {
  AgentCustomExercise,
  AgentPlanV1,
  AgentProgram,
  AgentRoutineV2,
  BiohumanDomainPort,
} from './types';

export interface ProposePlanInput {
  plan: AgentPlanV1;
  collisionStrategy?: 'copy' | 'replace';
}

interface PlanUndoPayload {
  createdCustomSlugs: string[];
  previousCustom: AgentCustomExercise[];
  createdRoutineIds: string[];
  previousRoutines: AgentRoutineV2[];
  previousProgram?: AgentProgram;
  savedProgramId?: string;
}

export function createBiohumanRegistry(
  storage: AgentKitStoragePort,
): ActionRegistry<BiohumanDomainPort> {
  const registry = new ActionRegistry<BiohumanDomainPort>('biohuman', storage);

  // 1. biohuman.profile.get
  registry.register<Record<string, never>, Awaited<ReturnType<BiohumanDomainPort['getTrainingProfile']>>>({
    id: 'biohuman.profile.get',
    mcpName: 'biohuman_profile_get',
    version: '1.0.0',
    title: 'Obtener perfil de entrenamiento',
    description: 'Lee el perfil de entrenamiento (objetivo, equipo, unidades) sin PII ni datos médicos.',
    risk: 'read',
    requiredScopes: ['biohuman:profile:read'],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    validate(raw) {
      if (raw !== undefined && !isPlainObject(raw)) {
        return { ok: false, issues: [{ path: '$', code: 'EXPECTED_OBJECT', message: 'Expected empty object.' }] };
      }
      return { ok: true, value: {} as Record<string, never> };
    },
    async execute(_input, port) {
      const profile = await port.getTrainingProfile();
      return { output: profile, entityIds: ['training-profile'], summary: 'Read training profile' };
    },
  });

  // 2. biohuman.exercises.search
  registry.register<{ query?: string; muscle?: string; equipment?: string; limit?: number }, unknown>({
    id: 'biohuman.exercises.search',
    mcpName: 'biohuman_exercises_search',
    version: '1.0.0',
    title: 'Buscar ejercicios en el catálogo',
    description: 'Busca ejercicios en los 302 oficiales wg:* y en custom:* por nombre, músculo o equipo.',
    risk: 'read',
    requiredScopes: [],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', maxLength: 80 },
        muscle: { type: 'string', maxLength: 40 },
        equipment: { type: 'string', maxLength: 40 },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
    },
    validate(raw) {
      if (!isPlainObject(raw ?? {})) {
        return { ok: false, issues: [{ path: '$', code: 'EXPECTED_OBJECT', message: 'Expected object.' }] };
      }
      const o = (raw ?? {}) as Record<string, unknown>;
      return {
        ok: true,
        value: {
          query: typeof o.query === 'string' ? o.query : undefined,
          muscle: typeof o.muscle === 'string' ? o.muscle : undefined,
          equipment: typeof o.equipment === 'string' ? o.equipment : undefined,
          limit: typeof o.limit === 'number' ? Math.min(50, Math.max(1, Math.floor(o.limit))) : 20,
        },
      };
    },
    execute(input, port) {
      const results = port.searchCatalogue(input.query, input.muscle, input.equipment).slice(0, input.limit ?? 20);
      return {
        output: results,
        entityIds: results.map((r) => r.id),
        summary: `Found ${results.length} exercises`,
      };
    },
  });

  // 3. biohuman.routines.list
  registry.register<Record<string, never>, AgentRoutineV2[]>({
    id: 'biohuman.routines.list',
    mcpName: 'biohuman_routines_list',
    version: '1.0.0',
    title: 'Listar rutinas',
    description: 'Devuelve todas las rutinas v2 guardadas por el usuario.',
    risk: 'read',
    requiredScopes: ['biohuman:routines:read'],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    validate: () => ({ ok: true, value: {} as Record<string, never> }),
    async execute(_input, port) {
      const list = await port.listRoutines();
      return { output: list, entityIds: list.map((r) => r.id), summary: `Listed ${list.length} routines` };
    },
  });

  // 4. biohuman.routines.get
  registry.register<{ id: string }, AgentRoutineV2 | null>({
    id: 'biohuman.routines.get',
    mcpName: 'biohuman_routine_get',
    version: '1.0.0',
    title: 'Obtener rutina por ID',
    description: 'Devuelve una rutina v2 específica por su identificador.',
    risk: 'read',
    requiredScopes: ['biohuman:routines:read'],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string', minLength: 1, maxLength: 64 } },
    },
    validate(raw) {
      if (!isPlainObject(raw) || typeof raw.id !== 'string' || !raw.id.trim()) {
        return { ok: false, issues: [{ path: 'id', code: 'REQUIRED', message: 'Routine id is required.' }] };
      }
      return { ok: true, value: { id: raw.id } };
    },
    async execute(input, port) {
      const found = (await port.getRoutine(input.id)) ?? null;
      return { output: found, entityIds: found ? [found.id] : [], summary: found ? `Read ${found.id}` : 'Not found' };
    },
  });

  // 5. biohuman.program.get
  registry.register<Record<string, never>, AgentProgram | null>({
    id: 'biohuman.program.get',
    mcpName: 'biohuman_program_get',
    version: '1.0.0',
    title: 'Obtener programa activo',
    description: 'Devuelve el programa semanal activo del usuario.',
    risk: 'read',
    requiredScopes: ['biohuman:programs:read'],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    validate: () => ({ ok: true, value: {} as Record<string, never> }),
    async execute(_input, port) {
      const program = (await port.getActiveProgram()) ?? null;
      return { output: program, entityIds: program ? [program.id] : [], summary: program ? `Read ${program.id}` : 'No active program' };
    },
  });

  // 6. biohuman.history.summary
  registry.register<{ days?: number }, Awaited<ReturnType<BiohumanDomainPort['getHistorySummary']>>>({
    id: 'biohuman.history.summary',
    mcpName: 'biohuman_history_summary',
    version: '1.0.0',
    title: 'Resumen de historial',
    description: 'Devuelve métricas agregadas de sesiones recientes sin notas privadas ni Strava.',
    risk: 'read',
    requiredScopes: ['biohuman:sessions:read'],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: { days: { type: 'integer', minimum: 7, maximum: 365 } },
    },
    validate(raw) {
      const o = isPlainObject(raw) ? raw : {};
      const days = typeof o.days === 'number' ? Math.min(365, Math.max(7, Math.floor(o.days))) : 28;
      return { ok: true, value: { days } };
    },
    async execute(input, port) {
      const summary = await port.getHistorySummary(input.days);
      return { output: summary, entityIds: ['history'], summary: `Summary for ${summary.periodDays}d` };
    },
  });

  // 7. biohuman.plan.validate
  registry.register<{ plan: unknown }, { valid: boolean; issues?: unknown[]; summary?: string }>({
    id: 'biohuman.plan.validate',
    mcpName: 'biohuman_plan_validate',
    version: '1.0.0',
    title: 'Validar plan JSON (dry-run)',
    description: 'Valida un sobre biohuman/agent-plan-v1 contra el catálogo real sin escribir cambios.',
    risk: 'read',
    requiredScopes: [],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['plan'],
      properties: { plan: { type: 'object' } },
    },
    validate(raw) {
      if (!isPlainObject(raw) || raw.plan === undefined) {
        return { ok: false, issues: [{ path: 'plan', code: 'REQUIRED', message: 'plan is required.' }] };
      }
      return { ok: true, value: { plan: raw.plan } };
    },
    async execute(input, port) {
      const [routines, customs] = await Promise.all([port.listRoutines(), port.listCustomExercises()]);
      const catalogue = port.searchCatalogue();
      const res = parseAndValidateAgentPlan(input.plan, {
        hasWgSlug: (slug) => port.hasCatalogueRef(`wg:${slug}`),
        suggestWgSlugs: (slug, limit) => suggestSlugsFromCatalogue(slug, catalogue, limit),
        existingCustomSlugs: new Set(customs.map((c) => c.slug)),
        existingRoutineIds: new Set(routines.map((r) => r.id)),
      });
      if (!res.ok) {
        return { output: { valid: false, issues: res.issues }, entityIds: [], summary: `Invalid (${res.issues.length} issues)` };
      }
      return { output: { valid: true, summary: res.value.summary }, entityIds: res.value.routines.map((r) => r.id), summary: 'Plan valid' };
    },
  });

  // 8. biohuman.plan.propose (validates, diffs, applies with collision handling + full undo)
  registry.register<ProposePlanInput, { appliedRoutines: string[]; appliedCustom: string[]; appliedProgramId?: string }>({
    id: 'biohuman.plan.propose',
    mcpName: 'biohuman_plan_propose',
    version: '1.0.0',
    title: 'Proponer e importar plan de entrenamiento',
    description: 'Valida y propone un sobre biohuman/agent-plan-v1 con ejercicios custom, rutinas y programa semanal.',
    risk: 'propose',
    requiredScopes: ['biohuman:routines:propose'],
    reversible: true,
    requiresHumanApprovalByDefault: true,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['plan'],
      properties: {
        plan: { type: 'object' },
        collisionStrategy: { type: 'string', enum: ['copy', 'replace'] },
      },
    },
    validate(raw, port) {
      if (!isPlainObject(raw) || raw.plan === undefined) {
        return { ok: false, issues: [{ path: 'plan', code: 'REQUIRED', message: 'plan object is required.' }] };
      }
      const strategy = raw.collisionStrategy;
      if (strategy !== undefined && strategy !== 'copy' && strategy !== 'replace') {
        return { ok: false, issues: [{ path: 'collisionStrategy', code: 'INVALID_ENUM', message: 'Must be "copy" or "replace".' }] };
      }
      const catalogue = port.searchCatalogue();
      const res = parseAndValidateAgentPlan(raw.plan, {
        hasWgSlug: (slug) => port.hasCatalogueRef(`wg:${slug}`),
        suggestWgSlugs: (slug, limit) => suggestSlugsFromCatalogue(slug, catalogue, limit),
      });
      if (!res.ok) return res;
      return { ok: true, value: { plan: res.value, collisionStrategy: strategy ?? 'copy' } };
    },
    async preview(input, port) {
      const [routines, customs] = await Promise.all([port.listRoutines(), port.listCustomExercises()]);
      return computePlanDiff(input.plan, routines, new Set(customs.map((c) => c.slug)));
    },
    async execute(input, port) {
      const [existingRoutines, existingCustoms, previousProgram] = await Promise.all([
        port.listRoutines(),
        port.listCustomExercises(),
        port.getActiveProgram(),
      ]);
      const existingRoutineMap = new Map(existingRoutines.map((r) => [r.id, r]));
      const existingCustomMap = new Map(existingCustoms.map((c) => [c.slug, c]));

      const undoPayload: PlanUndoPayload = {
        createdCustomSlugs: [],
        previousCustom: [],
        createdRoutineIds: [],
        previousRoutines: [],
        previousProgram,
      };

      const appliedCustom: string[] = [];
      for (const ex of input.plan.customExercises ?? []) {
        const prev = existingCustomMap.get(ex.slug);
        if (prev) undoPayload.previousCustom.push(prev);
        else undoPayload.createdCustomSlugs.push(ex.slug);
        await port.upsertCustomExercise(ex);
        appliedCustom.push(`custom:${ex.slug}`);
      }

      const idRemap = new Map<string, string>();
      const appliedRoutines: string[] = [];
      for (const routine of input.plan.routines) {
        const prev = existingRoutineMap.get(routine.id);
        let finalRoutine = routine;
        if (prev && input.collisionStrategy === 'copy') {
          const suffix = Math.floor(Date.now() / 1000).toString(36).slice(-4);
          const copyId = `${routine.id.slice(0, 56)}-c${suffix}`;
          idRemap.set(routine.id, copyId);
          finalRoutine = { ...routine, id: copyId, name: `${routine.name} (copia)` };
          undoPayload.createdRoutineIds.push(copyId);
        } else if (prev) {
          undoPayload.previousRoutines.push(prev);
        } else {
          undoPayload.createdRoutineIds.push(routine.id);
        }
        await port.upsertRoutine(finalRoutine);
        appliedRoutines.push(finalRoutine.id);
      }

      let appliedProgramId: string | undefined;
      if (input.plan.program) {
        const remappedProgram: AgentProgram = {
          ...input.plan.program,
          days: input.plan.program.days.map((d) => ({
            ...d,
            routineId: idRemap.get(d.routineId) ?? d.routineId,
          })),
        };
        await port.saveProgram(remappedProgram);
        appliedProgramId = remappedProgram.id;
        undoPayload.savedProgramId = remappedProgram.id;
      }

      return {
        output: { appliedRoutines, appliedCustom, appliedProgramId },
        entityIds: [...appliedCustom, ...appliedRoutines, ...(appliedProgramId ? [appliedProgramId] : [])],
        summary: `Imported ${appliedRoutines.length} routine(s), ${appliedCustom.length} custom exercise(s)`,
        beforeSnapshot: { routineCount: existingRoutines.length, programId: previousProgram?.id ?? null },
        afterSnapshot: { appliedRoutines, appliedCustom, appliedProgramId },
        undoPayload,
      };
    },
    async undo(rawPayload, port) {
      const payload = rawPayload as PlanUndoPayload;
      for (const id of payload.createdRoutineIds) {
        await port.deleteRoutine(id);
      }
      for (const prev of payload.previousRoutines) {
        await port.upsertRoutine(prev);
      }
      for (const slug of payload.createdCustomSlugs) {
        await port.deleteCustomExercise(slug);
      }
      for (const prevEx of payload.previousCustom) {
        await port.upsertCustomExercise(prevEx);
      }
      if (payload.savedProgramId) {
        if (payload.previousProgram) {
          await port.saveProgram(payload.previousProgram);
        } else {
          await port.deleteProgram(payload.savedProgramId);
        }
      }
    },
  });

  // 9. biohuman.routine.upsert
  registry.register<{ routine: AgentRoutineV2 }, { routineId: string }>({
    id: 'biohuman.routine.upsert',
    mcpName: 'biohuman_routine_upsert',
    version: '1.0.0',
    title: 'Crear o actualizar rutina',
    description: 'Guarda una rutina v2 validada con soporte de reversión (undo).',
    risk: 'write',
    requiredScopes: ['biohuman:routines:write'],
    reversible: true,
    requiresHumanApprovalByDefault: true,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['routine'],
      properties: { routine: { type: 'object' } },
    },
    validate(raw, port) {
      if (!isPlainObject(raw) || !isPlainObject(raw.routine)) {
        return { ok: false, issues: [{ path: 'routine', code: 'REQUIRED', message: 'routine object is required.' }] };
      }
      const wrapped = {
        schema: 'biohuman/agent-plan-v1',
        generatedAt: new Date().toISOString(),
        generatedBy: 'routine-upsert',
        summary: 'Single routine validation',
        routines: [raw.routine],
      };
      const catalogue = port.searchCatalogue();
      const res = parseAndValidateAgentPlan(wrapped, {
        hasWgSlug: (slug) => port.hasCatalogueRef(`wg:${slug}`),
        suggestWgSlugs: (slug, limit) => suggestSlugsFromCatalogue(slug, catalogue, limit),
      });
      if (!res.ok) return res;
      return { ok: true, value: { routine: res.value.routines[0] } };
    },
    async preview(input, port) {
      const existing = await port.getRoutine(input.routine.id);
      return {
        title: existing ? `Actualizar ${input.routine.name}` : `Crear ${input.routine.name}`,
        summary: `${input.routine.items.length} ejercicios`,
        hasCollisions: Boolean(existing),
        warnings: [],
        items: [
          {
            op: existing ? 'update' : 'add',
            entityType: 'routine',
            entityId: input.routine.id,
            label: input.routine.name,
            summary: `${input.routine.items.length} ejercicios · ${input.routine.kind}`,
          },
        ],
      };
    },
    async execute(input, port) {
      const prev = await port.getRoutine(input.routine.id);
      await port.upsertRoutine(input.routine);
      return {
        output: { routineId: input.routine.id },
        entityIds: [input.routine.id],
        summary: `${prev ? 'Updated' : 'Created'} routine ${input.routine.id}`,
        beforeSnapshot: prev ?? null,
        afterSnapshot: input.routine,
        undoPayload: { id: input.routine.id, prev },
      };
    },
    async undo(payload, port) {
      const { id, prev } = payload as { id: string; prev?: AgentRoutineV2 };
      if (prev) await port.upsertRoutine(prev);
      else await port.deleteRoutine(id);
    },
  });

  return registry;
}
