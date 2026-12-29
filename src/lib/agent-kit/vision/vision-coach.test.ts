import { describe, expect, it, vi } from 'vitest';
import { filterScopedMcpPayload } from '../auth/e2ee-boundary';
import type { ByokCompletionRequest, ByokProviderPort } from '../runtime/providers/types';
import { DEFAULT_BYOK_CONFIG } from '../runtime/providers/types';
import { aggregateMetrics, computeBiomechanicsMetrics } from './biomechanics';
import { buildExternalVisionPrompt, renderTechnicalCollageSvg } from './collage-exporter';
import { buildSyntheticPoseFrame } from './mediapipe-loader';
import { computePostureTrend, createDiaryEntryFromSession } from './posture-diary';
import { renderSkeletonSvg } from './privacy-canvas';
import type { CaptureSessionPackage, PrivacyLevel } from './types';
import { buildVisionCoachMessages, runVisionCoachPipeline } from './vision-coach';

function makeSession(privacyLevel: PrivacyLevel, forwardHeadDeg = 22, shoulderTiltDeg = 7): CaptureSessionPackage {
  const f1 = buildSyntheticPoseFrame({ timestampMs: 1000, forwardHeadDeg: 9, shoulderTiltDeg });
  const f2 = buildSyntheticPoseFrame({ timestampMs: 2000, forwardHeadDeg, shoulderTiltDeg: 3 });
  const m1 = computeBiomechanicsMetrics(f1);
  const m2 = computeBiomechanicsMetrics(f2);

  return {
    schema: 'swal/vision-capture-v1',
    id: 'cap-test-1',
    createdAt: '2026-12-18T22:00:00Z',
    mode: 'static-posture',
    privacyLevel,
    keyframes: [
      {
        id: 'kf-1',
        label: 'Vista Frontal',
        phaseOrView: 'front',
        timestampMs: 1000,
        metrics: m1,
        landmarks2D: f1.landmarks,
        svgSkeleton: renderSkeletonSvg(f1.landmarks, m1, { label: 'Vista Frontal' }),
        blurredDataUrl: 'data:image/jpeg;base64,BLURRED_FRONT',
        fullOverlayDataUrl: 'data:image/jpeg;base64,FULL_FRONT',
      },
      {
        id: 'kf-2',
        label: 'Perfil Derecho',
        phaseOrView: 'profile-right',
        timestampMs: 2000,
        metrics: m2,
        landmarks2D: f2.landmarks,
        svgSkeleton: renderSkeletonSvg(f2.landmarks, m2, { label: 'Perfil Derecho' }),
        blurredDataUrl: 'data:image/jpeg;base64,BLURRED_PROFILE',
        fullOverlayDataUrl: 'data:image/jpeg;base64,FULL_PROFILE',
      },
    ],
    aggregateMetrics: aggregateMetrics([m1, m2]),
  };
}

describe('F8: Vision Coach privacy enforcement & offline degradation', () => {
  it('sends 0 images on Nivel 0 (metrics-svg-only), ONLY blurredDataUrl on Nivel 1, and fullOverlayDataUrl on Nivel 2', () => {
    const level0 = buildVisionCoachMessages(makeSession('metrics-svg-only'));
    expect(level0.imagesSent).toBe(0);
    expect(typeof level0.messages[1].content).toBe('string');
    expect(JSON.stringify(level0.messages)).not.toContain('BLURRED_');
    expect(JSON.stringify(level0.messages)).not.toContain('FULL_');

    const level1 = buildVisionCoachMessages(makeSession('face-blurred'));
    expect(level1.imagesSent).toBe(2);
    const json1 = JSON.stringify(level1.messages);
    expect(json1).toContain('BLURRED_FRONT');
    expect(json1).toContain('BLURRED_PROFILE');
    expect(json1).not.toContain('FULL_FRONT');

    const level2 = buildVisionCoachMessages(makeSession('full-overlay'));
    expect(level2.imagesSent).toBe(2);
    expect(JSON.stringify(level2.messages)).toContain('FULL_FRONT');
  });

  it('calls BYOK Vision provider cleanly, rejects medical-field responses, and falls back offline', async () => {
    const seenReqs: ByokCompletionRequest[] = [];
    const mockProvider: ByokProviderPort = {
      label: 'OpenCode Go',
      config: { ...DEFAULT_BYOK_CONFIG, enabled: true },
      isConfigured: () => true,
      testConnection: async () => ({ ok: true, latencyMs: 10, message: 'ok' }),
      complete: vi.fn(async (req: ByokCompletionRequest) => {
        seenReqs.push(req);
        return JSON.stringify({
          summary: 'Se observa cabeza adelantada en perfil y ligera elevación de hombro izquierdo.',
          observations: ['Inclinación cervical superior a 15° en perfil derecho.'],
          recommendedFocus: ['Retracción cervical en pared', 'Remo horizontal pausado'],
        });
      }),
    };

    const res = await runVisionCoachPipeline(makeSession('face-blurred'), { provider: mockProvider });
    expect(res.source).toBe('vision-llm');
    expect(res.imagesSent).toBe(2);
    expect(seenReqs[0].task).toBe('vision');
    expect(res.observations).toHaveLength(1);

    // Provider returning forbidden medical key must be rejected and safely degraded to offline 3D rules
    const unsafeProvider: ByokProviderPort = {
      ...mockProvider,
      complete: async () => JSON.stringify({ summary: 'bad', diagnosis: 'cervical hernia' }),
    };
    const safeFallback = await runVisionCoachPipeline(makeSession('face-blurred'), { provider: unsafeProvider });
    expect(safeFallback.source).toBe('offline-3d-rules');
    expect(safeFallback.warnings.some((w) => w.includes('SAFETY_REJECTED'))).toBe(true);

    // Offline without provider works deterministically
    const offline = await runVisionCoachPipeline(makeSession('metrics-svg-only'));
    expect(offline.source).toBe('offline-3d-rules');
    expect(offline.recommendedFocus.length).toBeGreaterThan(0);
  });
});

describe('F8: Technical Collage Exporter & Posture Diary trends + E2EE privacy exclusion', () => {
  it('renders pure SVG collage respecting Nivel 0 privacy and generates external technical prompt', () => {
    const sess0 = makeSession('metrics-svg-only');
    const svg0 = renderTechnicalCollageSvg(sess0);
    expect(svg0).toContain('<svg');
    expect(svg0).not.toContain('BLURRED_FRONT');
    expect(svg0).not.toContain('FULL_FRONT');

    const prompt = buildExternalVisionPrompt(sess0);
    expect(prompt).toContain('Métricas 3D calculadas en el dispositivo');
    expect(prompt).toContain('sin diagnósticos médicos');
  });

  it('tracks objective before/after angle deltas in PostureDiary and strips posture-diary from MCP cloud sync', () => {
    const baselineSess = makeSession('face-blurred', 24, 8);
    const laterSess = makeSession('face-blurred', 10, 2);

    const e1 = createDiaryEntryFromSession(baselineSess, {
      now: '2026-12-01T10:00:00Z',
      includeBlurredThumbnail: true,
    });
    const e2 = createDiaryEntryFromSession(laterSess, {
      now: '2026-12-22T10:00:00Z',
      includeBlurredThumbnail: true,
    });

    expect(e1.blurredThumbnail).toBe('data:image/jpeg;base64,BLURRED_FRONT');

    const trend = computePostureTrend([e2, e1]);
    expect(trend.totalEntries).toBe(2);
    expect(trend.daysBetween).toBe(21);
    expect(trend.cranioCervical.direction).toBe('improved');
    expect((trend.cranioCervical.deltaDeg ?? 0) < 0).toBe(true);
    expect(trend.shoulderSlope.direction).toBe('improved');

    // E2EE boundary MUST strip posture-diary and frame images before any cloud MCP sync
    const syncCheck = filterScopedMcpPayload(
      {
        routines: [{ id: 'r1' }],
        'posture-diary': [e1, e2],
        visionFrames: [{ blurredDataUrl: 'data:image/jpeg;base64,abc' }],
      },
      'scoped-mcp-cloud',
      ['routines', 'posture-diary', 'visionFrames'],
    );
    expect(syncCheck.allowedKeys).toEqual(['routines']);
    expect(syncCheck.strippedKeys).toContain('posture-diary');
    expect(syncCheck.strippedKeys).toContain('visionFrames');
  });
});
