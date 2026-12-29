// BioHuman — Tier 1 Deterministic Intent Engine (0 MB download, 100% offline, ES/EN)
import type { DeterministicIntentHandler } from '../agent-kit/runtime/types';
import { ruleAdvice } from '../localAi/rules';
import { parseAndValidateAgentPlan, suggestSlugsFromCatalogue } from './agent-plan';
import type { AgentRoutineV2, BiohumanDomainPort } from './types';

export interface ParsedSetCommand {
  reps?: number;
  weightKg?: number;
  durationS?: number;
  rir?: number;
  restS?: number;
}

const MUSCLE_SYNONYMS: Array<[RegExp, string]> = [
  [/\b(espalda|dorsal|back|trapecio|escapul)/i, 'back'],
  [/\b(pecho|pectoral|chest)/i, 'chest'],
  [/\b(hombro|deltoid|shoulder)/i, 'shoulders'],
  [/\b(pierna|cuadricep|femoral|leg|sentadilla)/i, 'legs'],
  [/\b(gluteo|glute|cadera)/i, 'glutes'],
  [/\b(abdomen|abdominal|core|plancha)/i, 'core'],
  [/\b(brazo|bicep|tricep|arm)/i, 'arms'],
  [/\b(cuello|cervical|neck|mandibula)/i, 'neck'],
];

const EQUIPMENT_SYNONYMS: Array<[RegExp, string]> = [
  [/\b(sin equipo|peso corporal|calistenia|bodyweight|en casa)\b/i, 'Bodyweight'],
  [/\b(barra|pull.?up bar|dominada)\b/i, 'Pull-up Bar'],
  [/\b(mancuerna|dumbbell)\b/i, 'Dumbbell'],
  [/\b(banda|elastica|band)\b/i, 'Band'],
];

/**
 * Parses hands-free workout logging utterances like:
 * "hice 8 reps con 10 kg rir 2, descansa 90s" or "30 segundos de plancha"
 */
export function parseSetUtterance(text: string): ParsedSetCommand | null {
  const s = text.toLowerCase();
  const repsMatch = s.match(/(\d{1,3})\s*(?:reps?|repeticiones?)\b/);
  const weightMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?)\b/);
  const rirMatch = s.match(/\brir\s*[:=]?\s*(\d(?:\.\d)?)\b/);
  const restMatch = s.match(/(?:descans[ao]|rest|pausa)\s*(?:a|de)?\s*(\d{1,3})\s*(?:s|seg|segundos?)?\b/);
  const durationMatch = s.match(/(\d{1,4})\s*(?:s|seg|segundos?)\b/);

  const result: ParsedSetCommand = {};
  if (repsMatch) result.reps = Number(repsMatch[1]);
  if (weightMatch) result.weightKg = Number(weightMatch[1].replace(',', '.'));
  if (rirMatch) result.rir = Number(rirMatch[1]);
  if (restMatch) result.restS = Number(restMatch[1]);
  if (durationMatch && (!restMatch || durationMatch.index !== restMatch.index)) {
    // Avoid confusing restS with exercise duration when "descansa 90s" was already matched
    const val = Number(durationMatch[1]);
    if (val !== result.restS) {
      result.durationS = val;
    }
  }

  return Object.keys(result).length > 0 ? result : null;
}

function buildQuickAdjustedRoutine(
  base: AgentRoutineV2,
  opts: { targetMinutes?: number; restS?: number; now: string },
): AgentRoutineV2 {
  const items = base.items.map((it) => ({
    ...it,
    restS: opts.restS !== undefined ? opts.restS : it.restS,
  }));

  let adjusted = items;
  if (opts.targetMinutes !== undefined && opts.targetMinutes <= 25) {
    // Trim to at most 4 priority exercises and cap sets at 3 with shorter rest (60-75s)
    adjusted = items.slice(0, Math.min(4, items.length)).map((it) => ({
      ...it,
      sets: Math.min(it.sets, 3),
      restS: opts.restS !== undefined ? opts.restS : Math.min(it.restS, 75),
    }));
  }

  return {
    ...base,
    updatedAt: opts.now,
    items: adjusted,
  };
}

export function createBiohumanDeterministicHandler(): DeterministicIntentHandler<BiohumanDomainPort> {
  return async ({ text, now, domainCtx, invokeAction }) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return {
        handled: false,
        reply: 'Escribe o dicta qué quieres hacer (ej. "analiza mi semana", "ejercicios de espalda", "ajusta la rutina a 20 min" o pega un JSON).',
      };
    }

    // 1. Direct JSON biohuman/agent-plan-v1 pasted in AgentBar
    if (trimmed.includes('biohuman/agent-plan-v1') && (trimmed.startsWith('{') || trimmed.startsWith('```'))) {
      const catalogue = domainCtx.searchCatalogue();
      const parsed = parseAndValidateAgentPlan(trimmed, {
        hasWgSlug: (slug) => domainCtx.hasCatalogueRef(`wg:${slug}`),
        suggestWgSlugs: (slug, limit) => suggestSlugsFromCatalogue(slug, catalogue, limit),
      });
      if (!parsed.ok) {
        return {
          handled: false,
          reply: `El JSON tiene ${parsed.issues.length} error(es) de validación. Ábrelo en /agente para copiar el reporte de reparación.`,
          data: { issues: parsed.issues },
        };
      }
      const res = await invokeAction('biohuman.plan.propose', { plan: parsed.value }, 'propose');
      if (res.status === 'proposed') {
        return {
          handled: true,
          reply: `Plan validado ("${parsed.value.summary}"). Revisa la tarjeta de cambios y pulsa Aplicar.`,
          actionId: res.proposal.actionId,
          proposalId: res.proposal.id,
          data: res.proposal,
          audit: res.audit,
        };
      }
    }

    // 2. Hands-free set logging command (for /entrenar Focus Mode)
    if (/\b(hice|serie|log|anota|registra|rir|reps?|repeticiones?)\b/i.test(trimmed)) {
      const parsedSet = parseSetUtterance(trimmed);
      if (parsedSet) {
        const parts: string[] = [];
        if (parsedSet.reps !== undefined) parts.push(`${parsedSet.reps} reps`);
        if (parsedSet.weightKg !== undefined) parts.push(`${parsedSet.weightKg} kg`);
        if (parsedSet.durationS !== undefined) parts.push(`${parsedSet.durationS}s`);
        if (parsedSet.rir !== undefined) parts.push(`RIR ${parsedSet.rir}`);
        if (parsedSet.restS !== undefined) parts.push(`descanso ${parsedSet.restS}s`);
        return {
          handled: true,
          reply: `Serie interpretada: ${parts.join(' · ')}. Lista para registrar en la sesión activa.`,
          actionId: 'biohuman.workout.parseSet',
          data: { parsedSet },
        };
      }
    }

    // 3. Weekly analysis / recovery / progress summary
    if (/\b(semana|analiz|resumen|progreso|fatiga|descanso|historial|cómo voy|como voy)\b/i.test(trimmed)) {
      const res = await invokeAction('biohuman.history.summary', { days: 7 });
      if (res.status === 'ok') {
        const summary = res.output as Awaited<ReturnType<BiohumanDomainPort['getHistorySummary']>>;
        const advice = ruleAdvice({
          sessionsLast7d: summary.totalSessions,
          setsByMuscleGroup: {},
        });
        const adviceText =
          advice.length > 0
            ? ` Sugerencia: ${advice.map((a) => a.text).join(' ')}`
            : ' Buen equilibrio de carga semanal.';
        return {
          handled: true,
          reply: `Últimos 7 días: ${summary.totalSessions} sesión(es), ${summary.totalSets} series totales (${summary.totalVolumeKg} kg).${adviceText}`,
          actionId: 'biohuman.history.summary',
          data: { summary, advice },
        };
      }
    }

    // 4. Quick routine time/rest adjustment -> creates approvable ProposalDiff
    const minMatch = trimmed.match(/\b(\d{1,2})\s*(?:min|minutos?)\b/i);
    const restAdjustMatch = trimmed.match(/\b(?:descanso|rest)\s*(?:a|de)?\s*(\d{2,3})\s*(?:s|seg)?\b/i);
    if (
      (minMatch || restAdjustMatch) &&
      /\b(ajusta|recorta|acorta|cambia|baja|sube|rutina|entreno|hoy)\b/i.test(trimmed)
    ) {
      const routines = await domainCtx.listRoutines();
      if (routines.length === 0) {
        return {
          handled: true,
          reply: 'Aún no tienes rutinas guardadas para ajustar. Puedes crear una o importar un plan JSON desde /agente.',
        };
      }
      const targetRoutine = routines[0];
      const updated = buildQuickAdjustedRoutine(targetRoutine, {
        targetMinutes: minMatch ? Number(minMatch[1]) : undefined,
        restS: restAdjustMatch ? Number(restAdjustMatch[1]) : undefined,
        now,
      });
      const res = await invokeAction('biohuman.routine.upsert', { routine: updated }, 'propose');
      if (res.status === 'proposed') {
        return {
          handled: true,
          reply: `Preparé un ajuste de "${targetRoutine.name}" (${updated.items.length} ejercicios). Revisa el diff y confirma si quieres aplicarlo.`,
          actionId: res.proposal.actionId,
          proposalId: res.proposal.id,
          data: res.proposal,
          audit: res.audit,
        };
      }
    }

    // 5. Catalogue search / exercise substitution
    const muscleMatch = MUSCLE_SYNONYMS.find(([re]) => re.test(trimmed));
    const equipMatch = EQUIPMENT_SYNONYMS.find(([re]) => re.test(trimmed));
    if (
      muscleMatch ||
      equipMatch ||
      /\b(busca|buscar|ejercicio|ejercicios|alternativa|sustitu|calistenia)\b/i.test(trimmed)
    ) {
      const res = await invokeAction('biohuman.exercises.search', {
        muscle: muscleMatch?.[1],
        equipment: equipMatch?.[1],
        limit: 6,
      });
      if (res.status === 'ok') {
        const list = res.output as Array<{ id: string; name: string; name_es?: string }>;
        if (list.length === 0) {
          return {
            handled: true,
            reply: 'No encontré ejercicios exactos con ese filtro en los 302 oficiales. Puedes añadir uno como custom:<slug>.',
            actionId: 'biohuman.exercises.search',
            data: { exercises: [] },
          };
        }
        const names = list.map((e) => `${e.name_es || e.name} (${e.id})`).join(', ');
        return {
          handled: true,
          reply: `Encontré ${list.length} opciones: ${names}.`,
          actionId: 'biohuman.exercises.search',
          data: { exercises: list },
        };
      }
    }

    return {
      handled: false,
      reply:
        'En modo offline determinista (Tier 1) puedo analizar tu semana, buscar ejercicios (ej. "ejercicios de espalda"), ajustar tu rutina a 20 min, interpretar series dictadas o importar un JSON biohuman/agent-plan-v1. Para conversación libre, activa la IA local en GPU desde /agente.',
    };
  };
}
