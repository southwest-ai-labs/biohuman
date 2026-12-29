import { describe, expect, it } from 'vitest';
import { MemoryAgentStorage } from '../agent-kit/proposals';
import { aggregateMetrics, computeBiomechanicsMetrics } from '../agent-kit/vision/biomechanics';
import { buildSyntheticPoseFrame } from '../agent-kit/vision/mediapipe-loader';
import { renderSkeletonSvg } from '../agent-kit/vision/privacy-canvas';
import type { CaptureSessionPackage } from '../agent-kit/vision/types';
import { createBiohumanRegistry } from './actions';
import { analyzeBiohumanPostureSession } from './posture-coach';
import type {
  AgentCustomExercise,
  AgentProgram,
  AgentRoutineV2,
  BiohumanDomainPort,
  CatalogueEntryRef,
} from './types';

function makeInMemoryPort(): BiohumanDomainPort {
  const routines = new Map<string, AgentRoutineV2>();
  const customs = new Map<string, AgentCustomExercise>();
  let program: AgentProgram | undefined;
  const catalogue: CatalogueEntryRef[] = [
    { id: 'wg:pull-up', slug: 'pull-up', name: 'Pull Up', name_es: 'Dominada', muscleGroup: 'back', equipment: 'Pull-up Bar', exerciseType: 'bodyweight_reps' },
  ];

  return {
    getTrainingProfile: async () => ({ goal: 'strength', level: 'intermediate', daysPerWeek: 3, units: 'kg' }),
    searchCatalogue: () => catalogue,
    hasCatalogueRef: (ref) => catalogue.some((c) => c.id === ref),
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

describe('F8: BioHuman Vision Coach -> ActionRegistry ProposalDiffCard -> Approve -> Undo', () => {
  it('turns 3D posture capture into an approvable & reversible corrective routine offline', async () => {
    const registry = createBiohumanRegistry(new MemoryAgentStorage());
    const port = makeInMemoryPort();

    const frame = buildSyntheticPoseFrame({ timestampMs: 1000, forwardHeadDeg: 22, shoulderTiltDeg: 7 });
    const metrics = computeBiomechanicsMetrics(frame);
    const session: CaptureSessionPackage = {
      schema: 'swal/vision-capture-v1',
      id: 'cap-bh-1',
      createdAt: '2026-12-18T22:45:00Z',
      mode: 'static-posture',
      privacyLevel: 'face-blurred',
      keyframes: [
        {
          id: 'kf-1',
          label: 'Perfil Derecho',
          phaseOrView: 'profile-right',
          timestampMs: 1000,
          metrics,
          landmarks2D: frame.landmarks,
          svgSkeleton: renderSkeletonSvg(frame.landmarks, metrics),
          blurredDataUrl: 'data:image/jpeg;base64,BLUR',
        },
      ],
      aggregateMetrics: aggregateMetrics([metrics]),
    };

    const result = await analyzeBiohumanPostureSession(session, {
      registry,
      domainPort: port,
      provider: null,
      now: '2026-12-18T22:45:00Z',
    });

    expect(result.analysis.source).toBe('offline-3d-rules');
    expect(result.proposal).not.toBeNull();
    expect(await port.listRoutines()).toHaveLength(0);

    // Approving proposal saves the corrective routine + custom exercises
    const approved = await registry.approveProposal(result.proposal!.id, port, 'user');
    expect(approved.status).toBe('ok');
    expect(await port.listRoutines()).toHaveLength(1);
    expect((await port.listCustomExercises()).some((c) => c.slug === 'wall-chin-tuck')).toBe(true);

    // Undo restores clean state
    const undone = await registry.undoLast(port, 'user');
    expect(undone.ok).toBe(true);
    expect(await port.listRoutines()).toHaveLength(0);
    expect(await port.listCustomExercises()).toHaveLength(0);
  });
});
