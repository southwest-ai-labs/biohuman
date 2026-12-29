// BioHuman — Strict parser, validator, diff engine & repair reporter for biohuman/agent-plan-v1
import {
  assertSafeJsonTree,
  isPlainObject,
  scanRawJsonForForbiddenKeys,
} from '../agent-kit/safety';
import type {
  ProposalDiff,
  ProposalDiffItem,
  ValidationIssue,
  ValidationResult,
} from '../agent-kit/types';
import type {
  AgentCustomExercise,
  AgentExerciseType,
  AgentGoal,
  AgentItemMode,
  AgentMuscleGroup,
  AgentPlanV1,
  AgentProgram,
  AgentProgramDay,
  AgentProgression,
  AgentRoutineItem,
  AgentRoutineKind,
  AgentRoutineV2,
  CatalogueEntryRef,
  SafeTrainingProfile,
  SessionSummaryPoint,
} from './types';

export const AGENT_PLAN_SCHEMA_ID = 'biohuman/agent-plan-v1' as const;

const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REF_RE = /^(wg|custom):([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MUSCLE_GROUPS = new Set<AgentMuscleGroup>([
  'back',
  'chest',
  'shoulders',
  'arms',
  'core',
  'legs',
  'glutes',
  'neck',
  'forearms',
  'full_body',
  'cardio',
]);

const EXERCISE_TYPES = new Set<AgentExerciseType>([
  'weight_reps',
  'bodyweight_reps',
  'assisted_bodyweight',
  'duration',
  'distance_duration',
]);

const ROUTINE_KINDS = new Set<AgentRoutineKind>([
  'strength',
  'hypertrophy',
  'calisthenics',
  'mobility',
  'cardio',
  'mixed',
]);

const ITEM_MODES = new Set<AgentItemMode>(['reps', 'time', 'cardio']);
const PROGRESSIONS = new Set<AgentProgression>(['none', 'linear', 'double', 'greyskull', 'time']);
const GOALS = new Set<AgentGoal>(['strength', 'hypertrophy', 'endurance', 'mobility', 'skill']);

const ROOT_ALLOWED_KEYS = new Set([
  'schema',
  'generatedAt',
  'generatedBy',
  'summary',
  'safetyNotes',
  'customExercises',
  'routines',
  'program',
]);

const CUSTOM_EX_ALLOWED_KEYS = new Set([
  'slug',
  'name',
  'name_es',
  'muscleGroup',
  'equipment',
  'exerciseType',
  'instructions',
]);

const ROUTINE_ALLOWED_KEYS = new Set(['v', 'id', 'name', 'kind', 'updatedAt', 'items']);

const ITEM_ALLOWED_KEYS = new Set([
  'ref',
  'mode',
  'sets',
  'repsMin',
  'reps',
  'weightKg',
  'durationS',
  'distanceM',
  'restS',
  'prog',
  'goal',
  'notes',
]);

const PROGRAM_ALLOWED_KEYS = new Set([
  'id',
  'name',
  'goal',
  'startDate',
  'weeks',
  'daysPerWeek',
  'days',
  'deload',
  'source',
]);

const PROGRAM_DAY_ALLOWED_KEYS = new Set(['week', 'day', 'routineId']);
const DELOAD_ALLOWED_KEYS = new Set(['everyNWeeks', 'factor', 'reactive']);

export interface PlanValidationDeps {
  hasWgSlug: (slug: string) => boolean;
  suggestWgSlugs?: (query: string, limit?: number) => string[];
  existingCustomSlugs?: ReadonlySet<string>;
  existingRoutineIds?: ReadonlySet<string>;
}

/**
 * Extracts raw JSON even if an LLM wrapped it in ```json ... ``` fences.
 */
export function unwrapJsonInput(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function checkUnknownKeys(
  obj: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  path: string,
  issues: ValidationIssue[],
): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      issues.push({
        path: path === '$' ? key : `${path}.${key}`,
        code: 'UNKNOWN_KEY',
        message: `Unexpected key "${key}" is not allowed by biohuman/agent-plan-v1.`,
      });
    }
  }
}

function isIsoDateTime(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 10 && !Number.isNaN(Date.parse(value));
}

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isNumInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function checkString(
  value: unknown,
  min: number,
  max: number,
  path: string,
  issues: ValidationIssue[],
): value is string {
  if (typeof value !== 'string') {
    issues.push({ path, code: 'EXPECTED_STRING', message: 'Expected a string value.' });
    return false;
  }
  const len = value.trim().length;
  if (len < min || value.length > max) {
    issues.push({
      path,
      code: 'STRING_LENGTH',
      message: `String length must be between ${min} and ${max} characters.`,
    });
    return false;
  }
  return true;
}

export function parseAndValidateAgentPlan(
  rawInput: string | unknown,
  deps: PlanValidationDeps,
): ValidationResult<AgentPlanV1> {
  let parsed: unknown = rawInput;

  if (typeof rawInput === 'string') {
    const unwrapped = unwrapJsonInput(rawInput);
    const rawProtoIssues = scanRawJsonForForbiddenKeys(unwrapped);
    if (rawProtoIssues.length > 0) {
      return { ok: false, issues: rawProtoIssues };
    }
    try {
      parsed = JSON.parse(unwrapped);
    } catch (err) {
      return {
        ok: false,
        issues: [
          {
            path: '$',
            code: 'INVALID_JSON',
            message: `Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
      };
    }
  }

  const safetyIssues = assertSafeJsonTree(parsed);
  if (safetyIssues.length > 0) {
    return { ok: false, issues: safetyIssues };
  }

  const issues: ValidationIssue[] = [];
  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      issues: [{ path: '$', code: 'EXPECTED_OBJECT', message: 'Root payload must be a JSON object.' }],
    };
  }

  checkUnknownKeys(parsed, ROOT_ALLOWED_KEYS, '$', issues);

  if (parsed.schema !== AGENT_PLAN_SCHEMA_ID) {
    issues.push({
      path: 'schema',
      code: 'INVALID_SCHEMA',
      message: `Expected schema to be exactly "${AGENT_PLAN_SCHEMA_ID}".`,
    });
  }

  if (!isIsoDateTime(parsed.generatedAt)) {
    issues.push({
      path: 'generatedAt',
      code: 'INVALID_DATETIME',
      message: 'generatedAt must be a valid ISO-8601 date-time string.',
    });
  }

  checkString(parsed.generatedBy, 1, 64, 'generatedBy', issues);
  checkString(parsed.summary, 4, 400, 'summary', issues);

  // Optional safetyNotes
  if (parsed.safetyNotes !== undefined) {
    if (!Array.isArray(parsed.safetyNotes) || parsed.safetyNotes.length > 5) {
      issues.push({
        path: 'safetyNotes',
        code: 'INVALID_SAFETY_NOTES',
        message: 'safetyNotes must be an array of at most 5 short strings.',
      });
    } else {
      parsed.safetyNotes.forEach((note, idx) => {
        checkString(note, 4, 240, `safetyNotes[${idx}]`, issues);
      });
    }
  }

  // Optional customExercises
  const declaredCustomSlugs = new Set<string>(deps.existingCustomSlugs ?? []);
  const payloadCustomSlugs = new Set<string>();
  const validatedCustom: AgentCustomExercise[] = [];

  if (parsed.customExercises !== undefined) {
    if (!Array.isArray(parsed.customExercises) || parsed.customExercises.length > 30) {
      issues.push({
        path: 'customExercises',
        code: 'INVALID_CUSTOM_EXERCISES',
        message: 'customExercises must be an array of at most 30 exercises.',
      });
    } else {
      parsed.customExercises.forEach((rawEx, idx) => {
        const basePath = `customExercises[${idx}]`;
        if (!isPlainObject(rawEx)) {
          issues.push({ path: basePath, code: 'EXPECTED_OBJECT', message: 'Custom exercise must be an object.' });
          return;
        }
        checkUnknownKeys(rawEx, CUSTOM_EX_ALLOWED_KEYS, basePath, issues);

        const slugValid =
          typeof rawEx.slug === 'string' &&
          rawEx.slug.length <= 64 &&
          KEBAB_RE.test(rawEx.slug);
        if (!slugValid) {
          issues.push({
            path: `${basePath}.slug`,
            code: 'INVALID_SLUG',
            message: 'slug must be lowercase ASCII kebab-case (e.g. "wall-chin-tuck").',
          });
        } else if (payloadCustomSlugs.has(rawEx.slug as string)) {
          issues.push({
            path: `${basePath}.slug`,
            code: 'DUPLICATE_CUSTOM_SLUG',
            message: `Duplicate custom exercise slug "${rawEx.slug}".`,
          });
        } else {
          payloadCustomSlugs.add(rawEx.slug as string);
          declaredCustomSlugs.add(rawEx.slug as string);
        }

        checkString(rawEx.name, 2, 80, `${basePath}.name`, issues);
        checkString(rawEx.name_es, 2, 80, `${basePath}.name_es`, issues);
        checkString(rawEx.equipment, 2, 60, `${basePath}.equipment`, issues);

        if (!MUSCLE_GROUPS.has(rawEx.muscleGroup as AgentMuscleGroup)) {
          issues.push({
            path: `${basePath}.muscleGroup`,
            code: 'INVALID_ENUM',
            message: `muscleGroup must be one of: ${Array.from(MUSCLE_GROUPS).join(', ')}.`,
          });
        }
        if (!EXERCISE_TYPES.has(rawEx.exerciseType as AgentExerciseType)) {
          issues.push({
            path: `${basePath}.exerciseType`,
            code: 'INVALID_ENUM',
            message: `exerciseType must be one of: ${Array.from(EXERCISE_TYPES).join(', ')}.`,
          });
        }
        if (rawEx.instructions !== undefined) {
          checkString(rawEx.instructions, 1, 400, `${basePath}.instructions`, issues);
        }

        if (slugValid) {
          validatedCustom.push(rawEx as unknown as AgentCustomExercise);
        }
      });
    }
  }

  // Routines (required, 1..14)
  const payloadRoutineIds = new Set<string>();
  const validatedRoutines: AgentRoutineV2[] = [];

  if (!Array.isArray(parsed.routines) || parsed.routines.length < 1 || parsed.routines.length > 14) {
    issues.push({
      path: 'routines',
      code: 'INVALID_ROUTINES_ARRAY',
      message: 'routines must be a non-empty array with 1 to 14 routines.',
    });
  } else {
    parsed.routines.forEach((rawRoutine, rIdx) => {
      const rPath = `routines[${rIdx}]`;
      if (!isPlainObject(rawRoutine)) {
        issues.push({ path: rPath, code: 'EXPECTED_OBJECT', message: 'Routine must be an object.' });
        return;
      }
      checkUnknownKeys(rawRoutine, ROUTINE_ALLOWED_KEYS, rPath, issues);

      if (rawRoutine.v !== 2) {
        issues.push({ path: `${rPath}.v`, code: 'INVALID_VERSION', message: 'Routine version "v" must be 2.' });
      }
      const idOk =
        typeof rawRoutine.id === 'string' &&
        rawRoutine.id.length <= 64 &&
        KEBAB_RE.test(rawRoutine.id);
      if (!idOk) {
        issues.push({
          path: `${rPath}.id`,
          code: 'INVALID_ROUTINE_ID',
          message: 'Routine id must be lowercase kebab-case (max 64 chars).',
        });
      } else if (payloadRoutineIds.has(rawRoutine.id as string)) {
        issues.push({
          path: `${rPath}.id`,
          code: 'DUPLICATE_ROUTINE_ID',
          message: `Duplicate routine id "${rawRoutine.id}" in payload.`,
        });
      } else {
        payloadRoutineIds.add(rawRoutine.id as string);
      }

      checkString(rawRoutine.name, 2, 80, `${rPath}.name`, issues);
      if (!ROUTINE_KINDS.has(rawRoutine.kind as AgentRoutineKind)) {
        issues.push({
          path: `${rPath}.kind`,
          code: 'INVALID_ENUM',
          message: `kind must be one of: ${Array.from(ROUTINE_KINDS).join(', ')}.`,
        });
      }
      if (!isIsoDateTime(rawRoutine.updatedAt)) {
        issues.push({
          path: `${rPath}.updatedAt`,
          code: 'INVALID_DATETIME',
          message: 'updatedAt must be a valid ISO-8601 date-time string.',
        });
      }

      if (
        !Array.isArray(rawRoutine.items) ||
        rawRoutine.items.length < 1 ||
        rawRoutine.items.length > 25
      ) {
        issues.push({
          path: `${rPath}.items`,
          code: 'INVALID_ITEMS_ARRAY',
          message: 'Routine items must be an array of 1 to 25 exercises.',
        });
      } else {
        rawRoutine.items.forEach((rawItem, iIdx) => {
          const iPath = `${rPath}.items[${iIdx}]`;
          if (!isPlainObject(rawItem)) {
            issues.push({ path: iPath, code: 'EXPECTED_OBJECT', message: 'Routine item must be an object.' });
            return;
          }
          checkUnknownKeys(rawItem, ITEM_ALLOWED_KEYS, iPath, issues);

          // Reference validation
          if (typeof rawItem.ref !== 'string' || !REF_RE.test(rawItem.ref)) {
            issues.push({
              path: `${iPath}.ref`,
              code: 'INVALID_REF_FORMAT',
              message: 'ref must match "wg:<kebab-slug>" or "custom:<kebab-slug>".',
            });
          } else {
            const [, prefix, slug] = rawItem.ref.match(REF_RE)!;
            if (prefix === 'wg' && !deps.hasWgSlug(slug)) {
              const suggestions = deps.suggestWgSlugs ? deps.suggestWgSlugs(slug, 3) : [];
              issues.push({
                path: `${iPath}.ref`,
                code: 'UNKNOWN_WG_EXERCISE',
                message: `Official exercise "${rawItem.ref}" does not exist in exercises-index.json.`,
                suggestions: suggestions.length > 0 ? suggestions : undefined,
              });
            }
            if (prefix === 'custom' && !declaredCustomSlugs.has(slug)) {
              issues.push({
                path: `${iPath}.ref`,
                code: 'UNDECLARED_CUSTOM_EXERCISE',
                message: `Custom exercise "${rawItem.ref}" must be declared in customExercises[] or already exist locally.`,
              });
            }
          }

          const mode = rawItem.mode as AgentItemMode;
          if (!ITEM_MODES.has(mode)) {
            issues.push({
              path: `${iPath}.mode`,
              code: 'INVALID_ENUM',
              message: 'mode must be "reps", "time", or "cardio".',
            });
          }

          if (!isIntInRange(rawItem.sets, 1, 20)) {
            issues.push({ path: `${iPath}.sets`, code: 'OUT_OF_RANGE', message: 'sets must be an integer between 1 and 20.' });
          }
          if (!isIntInRange(rawItem.reps, 0, 200)) {
            issues.push({ path: `${iPath}.reps`, code: 'OUT_OF_RANGE', message: 'reps must be an integer between 0 and 200.' });
          }
          if (rawItem.repsMin !== undefined) {
            if (!isIntInRange(rawItem.repsMin, 1, 200)) {
              issues.push({ path: `${iPath}.repsMin`, code: 'OUT_OF_RANGE', message: 'repsMin must be an integer between 1 and 200.' });
            } else if (typeof rawItem.reps === 'number' && rawItem.repsMin > rawItem.reps) {
              issues.push({ path: `${iPath}.repsMin`, code: 'INVALID_REP_RANGE', message: 'repsMin cannot be greater than reps.' });
            }
          }
          if (!isNumInRange(rawItem.weightKg, 0, 600)) {
            issues.push({ path: `${iPath}.weightKg`, code: 'OUT_OF_RANGE', message: 'weightKg must be a number between 0 and 600.' });
          }
          if (!isIntInRange(rawItem.durationS, 0, 28800)) {
            issues.push({ path: `${iPath}.durationS`, code: 'OUT_OF_RANGE', message: 'durationS must be an integer between 0 and 28800.' });
          }
          if (!isNumInRange(rawItem.distanceM, 0, 200000)) {
            issues.push({ path: `${iPath}.distanceM`, code: 'OUT_OF_RANGE', message: 'distanceM must be a number between 0 and 200000.' });
          }
          if (!isIntInRange(rawItem.restS, 0, 600)) {
            issues.push({ path: `${iPath}.restS`, code: 'OUT_OF_RANGE', message: 'restS must be an integer between 0 and 600.' });
          }
          if (!PROGRESSIONS.has(rawItem.prog as AgentProgression)) {
            issues.push({
              path: `${iPath}.prog`,
              code: 'INVALID_ENUM',
              message: `prog must be one of: ${Array.from(PROGRESSIONS).join(', ')}.`,
            });
          }
          if (!GOALS.has(rawItem.goal as AgentGoal)) {
            issues.push({
              path: `${iPath}.goal`,
              code: 'INVALID_ENUM',
              message: `goal must be one of: ${Array.from(GOALS).join(', ')}.`,
            });
          }
          if (rawItem.notes !== undefined) {
            checkString(rawItem.notes, 1, 240, `${iPath}.notes`, issues);
          }

          // Modality coherence checks
          if (mode === 'reps' && (!isIntInRange(rawItem.reps, 1, 200))) {
            issues.push({
              path: `${iPath}.reps`,
              code: 'MODE_COHERENCE',
              message: 'When mode is "reps", reps must be at least 1.',
            });
          }
          if (mode === 'time' && (!isIntInRange(rawItem.durationS, 1, 7200))) {
            issues.push({
              path: `${iPath}.durationS`,
              code: 'MODE_COHERENCE',
              message: 'When mode is "time", durationS must be between 1 and 7200 seconds.',
            });
          }
          if (mode === 'cardio' && (!isIntInRange(rawItem.durationS, 1, 28800))) {
            issues.push({
              path: `${iPath}.durationS`,
              code: 'MODE_COHERENCE',
              message: 'When mode is "cardio", durationS must be at least 1 second.',
            });
          }
        });
      }

      validatedRoutines.push(rawRoutine as unknown as AgentRoutineV2);
    });
  }

  // Optional program
  let validatedProgram: AgentProgram | undefined;
  if (parsed.program !== undefined) {
    const p = parsed.program;
    if (!isPlainObject(p)) {
      issues.push({ path: 'program', code: 'EXPECTED_OBJECT', message: 'program must be an object.' });
    } else {
      checkUnknownKeys(p, PROGRAM_ALLOWED_KEYS, 'program', issues);
      if (typeof p.id !== 'string' || p.id.length > 64 || !KEBAB_RE.test(p.id)) {
        issues.push({ path: 'program.id', code: 'INVALID_ID', message: 'program.id must be lowercase kebab-case.' });
      }
      checkString(p.name, 2, 80, 'program.name', issues);
      if (!GOALS.has(p.goal as AgentGoal)) {
        issues.push({ path: 'program.goal', code: 'INVALID_ENUM', message: `program.goal must be one of: ${Array.from(GOALS).join(', ')}.` });
      }
      if (typeof p.startDate !== 'string' || !ISO_DATE_RE.test(p.startDate)) {
        issues.push({ path: 'program.startDate', code: 'INVALID_DATE', message: 'program.startDate must follow YYYY-MM-DD.' });
      }
      const weeksOk = isIntInRange(p.weeks, 1, 52);
      if (!weeksOk) {
        issues.push({ path: 'program.weeks', code: 'OUT_OF_RANGE', message: 'program.weeks must be an integer between 1 and 52.' });
      }
      if (!isIntInRange(p.daysPerWeek, 1, 7)) {
        issues.push({ path: 'program.daysPerWeek', code: 'OUT_OF_RANGE', message: 'program.daysPerWeek must be an integer between 1 and 7.' });
      }
      if (p.source !== 'user') {
        issues.push({ path: 'program.source', code: 'INVALID_SOURCE', message: 'program.source must be "user".' });
      }

      const validRoutineIds = new Set<string>([
        ...payloadRoutineIds,
        ...(deps.existingRoutineIds ?? []),
      ]);

      if (!Array.isArray(p.days) || p.days.length < 1 || p.days.length > 364) {
        issues.push({ path: 'program.days', code: 'INVALID_DAYS', message: 'program.days must be a non-empty array.' });
      } else {
        const maxWeeks = weeksOk ? (p.weeks as number) : 52;
        p.days.forEach((rawDay, dIdx) => {
          const dPath = `program.days[${dIdx}]`;
          if (!isPlainObject(rawDay)) {
            issues.push({ path: dPath, code: 'EXPECTED_OBJECT', message: 'Program day must be an object.' });
            return;
          }
          checkUnknownKeys(rawDay, PROGRAM_DAY_ALLOWED_KEYS, dPath, issues);
          if (!isIntInRange(rawDay.week, 1, maxWeeks)) {
            issues.push({ path: `${dPath}.week`, code: 'OUT_OF_RANGE', message: `week must be between 1 and ${maxWeeks}.` });
          }
          if (!isIntInRange(rawDay.day, 1, 7)) {
            issues.push({ path: `${dPath}.day`, code: 'OUT_OF_RANGE', message: 'day must be between 1 and 7.' });
          }
          if (typeof rawDay.routineId !== 'string' || !validRoutineIds.has(rawDay.routineId)) {
            issues.push({
              path: `${dPath}.routineId`,
              code: 'UNKNOWN_ROUTINE_REF',
              message: `routineId "${String(rawDay.routineId)}" does not match any routine in routines[] or local storage.`,
            });
          }
        });
      }

      if (p.deload !== undefined) {
        if (!isPlainObject(p.deload)) {
          issues.push({ path: 'program.deload', code: 'EXPECTED_OBJECT', message: 'deload must be an object.' });
        } else {
          checkUnknownKeys(p.deload, DELOAD_ALLOWED_KEYS, 'program.deload', issues);
          if (!isIntInRange(p.deload.everyNWeeks, 3, 12)) {
            issues.push({ path: 'program.deload.everyNWeeks', code: 'OUT_OF_RANGE', message: 'everyNWeeks must be 3..12.' });
          }
          if (!isNumInRange(p.deload.factor, 0.5, 0.9)) {
            issues.push({ path: 'program.deload.factor', code: 'OUT_OF_RANGE', message: 'factor must be 0.5..0.9.' });
          }
          if (typeof p.deload.reactive !== 'boolean') {
            issues.push({ path: 'program.deload.reactive', code: 'EXPECTED_BOOLEAN', message: 'reactive must be boolean.' });
          }
        }
      }

      validatedProgram = p as unknown as AgentProgram;
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const plan: AgentPlanV1 = {
    schema: AGENT_PLAN_SCHEMA_ID,
    generatedAt: parsed.generatedAt as string,
    generatedBy: parsed.generatedBy as string,
    summary: parsed.summary as string,
    ...(parsed.safetyNotes ? { safetyNotes: parsed.safetyNotes as string[] } : {}),
    ...(validatedCustom.length > 0 ? { customExercises: validatedCustom } : {}),
    routines: validatedRoutines,
    ...(validatedProgram ? { program: validatedProgram } : {}),
  };

  return { ok: true, value: plan };
}

/**
 * Formats validation issues into a compact prompt block that the user or CapabilityRouter
 * can send back to any LLM for 1-round auto-repair.
 */
export function formatRepairReport(issues: ValidationIssue[]): string {
  const lines = [
    'El JSON no pasó la validación de BioHuman (biohuman/agent-plan-v1). Corrige únicamente estos puntos y devuelve el JSON completo válido:',
    '',
  ];
  for (const issue of issues) {
    const sug =
      issue.suggestions && issue.suggestions.length > 0
        ? ` | Sugerencias válidas: ${issue.suggestions.join(', ')}`
        : '';
    lines.push(`- [${issue.code}] ${issue.path}: ${issue.message}${sug}`);
  }
  return lines.join('\n');
}

/**
 * Computes a human-readable ProposalDiff for <ProposalDiffCard/> including ID collision flags.
 */
export function computePlanDiff(
  plan: AgentPlanV1,
  existingRoutines: readonly AgentRoutineV2[],
  existingCustomSlugs: ReadonlySet<string>,
): ProposalDiff {
  const items: ProposalDiffItem[] = [];
  const warnings: string[] = [];
  let hasCollisions = false;

  const existingById = new Map(existingRoutines.map((r) => [r.id, r]));

  for (const ex of plan.customExercises ?? []) {
    const exists = existingCustomSlugs.has(ex.slug);
    items.push({
      op: exists ? 'update' : 'add',
      entityType: 'customExercise',
      entityId: `custom:${ex.slug}`,
      label: ex.name_es || ex.name,
      summary: `${ex.muscleGroup} · ${ex.equipment} (${ex.exerciseType})`,
    });
  }

  for (const routine of plan.routines) {
    const existing = existingById.get(routine.id);
    if (existing) {
      hasCollisions = true;
      warnings.push(
        `La rutina "${routine.id}" ya existe ("${existing.name}"). Elige si crear copia o reemplazarla.`,
      );
      items.push({
        op: 'collision',
        entityType: 'routine',
        entityId: routine.id,
        label: routine.name,
        summary: `${existing.items.length} → ${routine.items.length} ejercicios`,
        details: routine.items.map((it) => `${it.ref} (${it.sets}x${it.mode === 'time' ? `${it.durationS}s` : it.reps})`),
      });
    } else {
      items.push({
        op: 'add',
        entityType: 'routine',
        entityId: routine.id,
        label: routine.name,
        summary: `${routine.items.length} ejercicios · ${routine.kind}`,
        details: routine.items.map((it) => `${it.ref} (${it.sets}x${it.mode === 'time' ? `${it.durationS}s` : it.reps})`),
      });
    }
  }

  if (plan.program) {
    items.push({
      op: 'add',
      entityType: 'program',
      entityId: plan.program.id,
      label: plan.program.name,
      summary: `${plan.program.weeks} semanas · ${plan.program.daysPerWeek} días/sem · inicio ${plan.program.startDate}`,
    });
  }

  return {
    title: `Plan de ${plan.generatedBy}`,
    summary: plan.summary,
    items,
    hasCollisions,
    warnings,
  };
}

/**
 * Exports existing routines into a clean biohuman/agent-plan-v1 JSON document.
 */
export function exportRoutinesAsAgentPlan(
  routines: readonly AgentRoutineV2[],
  opts: {
    customExercises?: AgentCustomExercise[];
    program?: AgentProgram;
    summary?: string;
    now?: string;
  } = {},
): AgentPlanV1 {
  const now = opts.now ?? new Date().toISOString();
  return {
    schema: AGENT_PLAN_SCHEMA_ID,
    generatedAt: now,
    generatedBy: 'biohuman-export',
    summary: opts.summary ?? `Exportación de ${routines.length} rutina(s) desde BioHuman.`,
    ...(opts.customExercises && opts.customExercises.length > 0
      ? { customExercises: opts.customExercises }
      : {}),
    routines: routines.map((r) => ({ ...r, v: 2, updatedAt: r.updatedAt || now })),
    ...(opts.program ? { program: opts.program } : {}),
  };
}

/**
 * Builds a PII-free, Strava-free, medical-free context snapshot to share with external agents.
 */
export function buildSafeAgentContext(input: {
  profile: SafeTrainingProfile;
  routines: readonly AgentRoutineV2[];
  program?: AgentProgram;
  recentSessions?: readonly SessionSummaryPoint[];
  now?: string;
}) {
  return {
    schema: 'biohuman/agent-context-v1' as const,
    exportedAt: input.now ?? new Date().toISOString(),
    rulesUrl: 'https://biohuman.swal.network/agent-rules.md',
    exercisesIndexUrl: 'https://biohuman.swal.network/exercises-index.json',
    privacyNotice: 'Exportación segura sin PII, sin notas privadas, sin Strava y sin campos médicos.',
    profile: {
      goal: input.profile.goal ?? 'strength',
      level: input.profile.level ?? 'intermediate',
      daysPerWeek: input.profile.daysPerWeek ?? 3,
      sessionMinutes: input.profile.sessionMinutes ?? 45,
      equipment: input.profile.equipment ?? [],
      units: input.profile.units ?? 'kg',
    },
    currentRoutines: input.routines.map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind,
      items: r.items.map((it) => ({
        ref: it.ref,
        mode: it.mode,
        sets: it.sets,
        repsMin: it.repsMin,
        reps: it.reps,
        weightKg: it.weightKg,
        durationS: it.durationS,
        restS: it.restS,
      })),
    })),
    activeProgram: input.program
      ? {
          id: input.program.id,
          name: input.program.name,
          weeks: input.program.weeks,
          daysPerWeek: input.program.daysPerWeek,
          startDate: input.program.startDate,
        }
      : null,
    recentSessionsSummary: (input.recentSessions ?? []).slice(0, 12),
  };
}

/**
 * Simple deterministic token-similarity fuzzy search for suggesting official wg:* slugs.
 */
export function suggestSlugsFromCatalogue(
  querySlug: string,
  catalogue: readonly CatalogueEntryRef[],
  limit = 3,
): string[] {
  const tokens = querySlug
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  const scored = catalogue
    .map((entry) => {
      const hay = `${entry.slug} ${entry.name} ${entry.name_es ?? ''}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (entry.slug.includes(tok)) score += 3;
        else if (hay.includes(tok)) score += 1;
      }
      return { id: entry.id, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

  return scored.slice(0, limit).map((s) => s.id);
}
