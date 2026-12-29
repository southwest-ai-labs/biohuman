// BioHuman — Vision Coach -> ActionRegistry ProposalDiffCard pipeline (FEAT-055)
import type { ActionRegistry } from '../agent-kit/registry';
import { OpenAiCompatibleProvider } from '../agent-kit/runtime/providers/openai-compatible';
import type { ByokProviderPort } from '../agent-kit/runtime/providers/types';
import type { AgentProposal } from '../agent-kit/types';
import type { CaptureSessionPackage } from '../agent-kit/vision/types';
import { runVisionCoachPipeline, type VisionCoachAnalysis } from '../agent-kit/vision/vision-coach';
import { parseAndValidateAgentPlan, suggestSlugsFromCatalogue } from './agent-plan';
import { loadByokProviderConfig } from './provider-config';
import type { AgentCustomExercise, AgentPlanV1, AgentRoutineItem, BiohumanDomainPort } from './types';

export interface BiohumanPostureCoachResult {
  analysis: VisionCoachAnalysis;
  proposal: AgentProposal | null;
  proposalWarnings: string[];
}

/**
 * Builds a deterministic, strictly valid biohuman/agent-plan-v1 corrective routine tailored
 * to the captured 3D biomechanics (non-medical conditioning & mobility only).
 */
export function buildCorrectivePlanFromMetrics(
  session: CaptureSessionPackage,
  now = new Date().toISOString(),
): AgentPlanV1 {
  const m = session.aggregateMetrics;
  const customExercises: AgentCustomExercise[] = [];
  const items: AgentRoutineItem[] = [];

  const addCustom = (ex: AgentCustomExercise) => {
    if (!customExercises.some((c) => c.slug === ex.slug)) {
      customExercises.push(ex);
    }
  };

  // Cervical alignment cue (>= 12 deg or default desk mobility)
  if (m.cranioCervicalDeg === null || m.cranioCervicalDeg >= 12) {
    addCustom({
      slug: 'wall-chin-tuck',
      name: 'Wall Chin Tuck',
      name_es: 'Retracción cervical en pared',
      muscleGroup: 'neck',
      equipment: 'Wall',
      exerciseType: 'duration',
      instructions: 'Apoya espalda alta y cabeza en la pared; lleva el mentón suave hacia atrás respirando por la nariz.',
    });
    items.push({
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
      notes: 'Prioridad detectada en análisis 3D: alinear orejas sobre hombros.',
    });
  }

  // Scapular control & horizontal pull (always helpful for shoulder slope or rounded shoulders)
  addCustom({
    slug: 'australian-inverted-row',
    name: 'Australian Inverted Row',
    name_es: 'Remo australiano controlado',
    muscleGroup: 'back',
    equipment: 'Low Bar',
    exerciseType: 'bodyweight_reps',
    instructions: 'Cuerpo recto bajo la barra, lleva el pecho hacia la barra con pausa de 1s juntando escápulas.',
  });
  items.push({
    ref: 'custom:australian-inverted-row',
    mode: 'reps',
    sets: 3,
    repsMin: 8,
    reps: 12,
    weightKg: 0,
    durationS: 0,
    distanceM: 0,
    restS: 90,
    prog: 'double',
    goal: 'strength',
    notes:
      m.shoulderSlopeDeg !== null && m.shoulderSlopeDeg >= 5
        ? `Desnivel hombros ${m.shoulderSlopeDeg}°: controla simetría al subir y bajar.`
        : 'Fortalece espalda media y mejora control escapular.',
  });

  // Thoracic opening / Wall Angels
  addCustom({
    slug: 'wall-angels',
    name: 'Wall Angels',
    name_es: 'Ángeles en pared',
    muscleGroup: 'shoulders',
    equipment: 'Wall',
    exerciseType: 'bodyweight_reps',
    instructions: 'Mantén lumbar, escápulas y cabeza en contacto con la pared mientras deslizas los brazos arriba y abajo.',
  });
  items.push({
    ref: 'custom:wall-angels',
    mode: 'reps',
    sets: 3,
    repsMin: 8,
    reps: 12,
    weightKg: 0,
    durationS: 0,
    distanceM: 0,
    restS: 60,
    prog: 'double',
    goal: 'mobility',
    notes: 'Exhala al subir los brazos evitando arquear costillas.',
  });

  // Chest / anterior opening
  addCustom({
    slug: 'doorway-pec-stretch',
    name: 'Doorway Pec Stretch',
    name_es: 'Apertura de pecho en marco',
    muscleGroup: 'chest',
    equipment: 'Wall',
    exerciseType: 'duration',
    instructions: 'Apoya antebrazos a 90° en un marco y da un paso suave hacia adelante abriendo el pecho.',
  });
  items.push({
    ref: 'custom:doorway-pec-stretch',
    mode: 'time',
    sets: 2,
    reps: 0,
    weightKg: 0,
    durationS: 40,
    distanceM: 0,
    restS: 30,
    prog: 'time',
    goal: 'mobility',
    notes: 'Descarga la tensión anterior acumulada tras horas sentado.',
  });

  const stamp = now.slice(0, 10);
  return {
    schema: 'biohuman/agent-plan-v1',
    generatedAt: now,
    generatedBy: 'biohuman-vision-coach',
    summary: `Bloque técnico-postural generado desde tu captura 3D (${stamp}): movilidad cervical, apertura torácica y tracción horizontal.`,
    safetyNotes: [
      'Propuesta editable de acondicionamiento y movilidad general (no médica); ajusta volumen según sensaciones.',
    ],
    customExercises,
    routines: [
      {
        v: 2,
        id: `vision-postura-${stamp}`,
        name: `Ajuste Postural 3D (${stamp})`,
        kind: 'mobility',
        updatedAt: now,
        items,
      },
    ],
  };
}

/**
 * Full F8 pipeline: runs Vision Coach (BYOK Vision model or offline 3D fallback),
 * validates any proposed biohuman/agent-plan-v1 (falling back to deterministic corrective plan if needed),
 * and queues a ProposalDiffCard through ActionRegistry with full Undo support.
 */
export async function analyzeBiohumanPostureSession(
  session: CaptureSessionPackage,
  opts: {
    registry: ActionRegistry<BiohumanDomainPort>;
    domainPort: BiohumanDomainPort;
    provider?: ByokProviderPort | null;
    extraUserPrompt?: string;
    now?: string;
    signal?: AbortSignal;
  },
): Promise<BiohumanPostureCoachResult> {
  const now = opts.now ?? new Date().toISOString();
  let provider = opts.provider;

  if (provider === undefined) {
    const cfg = await loadByokProviderConfig();
    if (cfg.enabled) {
      const candidate = new OpenAiCompatibleProvider(cfg);
      provider = candidate.isConfigured() ? candidate : null;
    } else {
      provider = null;
    }
  }

  const analysis = await runVisionCoachPipeline(session, {
    provider,
    extraUserPrompt: opts.extraUserPrompt,
    now,
    signal: opts.signal,
  });

  const proposalWarnings: string[] = [];
  let planToPropose: AgentPlanV1 | null = null;

  // If the Vision LLM returned a suggestedPlan, validate it strictly against biohuman/agent-plan-v1
  if (analysis.suggestedPlan) {
    const catalogue = opts.domainPort.searchCatalogue();
    const existingCustoms = await opts.domainPort.listCustomExercises();
    const validated = parseAndValidateAgentPlan(analysis.suggestedPlan, {
      hasWgSlug: (slug) => opts.domainPort.hasCatalogueRef(`wg:${slug}`),
      suggestWgSlugs: (slug, limit) => suggestSlugsFromCatalogue(slug, catalogue, limit),
      existingCustomSlugs: new Set(existingCustoms.map((c) => c.slug)),
    });
    if (validated.ok) {
      planToPropose = validated.value;
    } else {
      proposalWarnings.push(
        `El plan sugerido por el Vision LLM tuvo ${validated.issues.length} error(es) de esquema; se generó una propuesta correctiva validada localmente.`,
      );
    }
  }

  if (!planToPropose) {
    planToPropose = buildCorrectivePlanFromMetrics(session, now);
  }

  const invoked = await opts.registry.invoke(
    'biohuman.plan.propose',
    { plan: planToPropose, collisionStrategy: 'copy' },
    opts.domainPort,
    {
      origin: 'local-ai',
      actor: analysis.source === 'vision-llm' ? 'vision-llm-byok' : 'vision-3d-offline',
      mode: 'propose',
      now,
    },
  );

  if (invoked.status === 'proposed') {
    return {
      analysis,
      proposal: invoked.proposal,
      proposalWarnings,
    };
  }

  proposalWarnings.push('No se pudo generar una tarjeta de propuesta para este análisis.');
  return {
    analysis,
    proposal: null,
    proposalWarnings,
  };
}
