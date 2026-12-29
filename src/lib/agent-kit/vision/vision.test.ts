import { describe, expect, it, vi } from 'vitest';
import { GpuLeaseManager } from '../runtime/gpu-lease';
import {
  aggregateMetrics,
  computeBiomechanicsMetrics,
  computeJointAngleDeg,
  horizontalTiltDeg,
} from './biomechanics';
import { DynamicKeyframeMachine, StaticPostureGuide } from './keyframe-machine';
import { MediaPipePoseDetector, buildSyntheticPoseFrame } from './mediapipe-loader';
import { computeFaceBlurBox, renderSkeletonSvg } from './privacy-canvas';
import { FACE_LANDMARK_INDICES, POSE_IDX } from './types';

describe('F7: 3D Biomechanics math & distance invariance', () => {
  it('computes exact 90° and 180° joint angles invariant to scale and camera distance', () => {
    const a = { x: 0, y: 1, z: 0 };
    const b = { x: 0, y: 0, z: 0 };
    const c = { x: 1, y: 0, z: 0 };
    expect(computeJointAngleDeg(a, b, c)).toBe(90);
    expect(computeJointAngleDeg({ x: 0, y: 1, z: 0 }, b, { x: 0, y: -1, z: 0 })).toBe(180);

    // Uniform scale 3.5x + translation (+12, -5, +8) leaves 3D angle unchanged
    const scaleTranslate = (p: { x: number; y: number; z: number }) => ({
      x: p.x * 3.5 + 12,
      y: p.y * 3.5 - 5,
      z: p.z * 3.5 + 8,
    });
    expect(computeJointAngleDeg(scaleTranslate(a), scaleTranslate(b), scaleTranslate(c))).toBe(90);
    expect(horizontalTiltDeg({ x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })).toBe(0);
  });

  it('extracts forward-head angle, shoulder slope and non-medical motor cues from 3D worldLandmarks', () => {
    const aligned = buildSyntheticPoseFrame({ timestampMs: 100, forwardHeadDeg: 5, shoulderTiltDeg: 1 });
    const mAligned = computeBiomechanicsMetrics(aligned);
    expect(mAligned.cranioCervicalDeg).toBeLessThan(10);
    expect(mAligned.shoulderSlopeDeg).toBeLessThan(3);

    const forwardHead = buildSyntheticPoseFrame({ timestampMs: 200, forwardHeadDeg: 24, shoulderTiltDeg: 8 });
    const mForward = computeBiomechanicsMetrics(forwardHead);
    expect(mForward.cranioCervicalDeg).toBeGreaterThanOrEqual(20);
    expect(mForward.shoulderSlopeDeg).toBeGreaterThanOrEqual(6);
    expect(mForward.motorCues.some((c) => c.toLowerCase().includes('cervical'))).toBe(true);
    // Strict non-medical boundary
    expect(mForward.motorCues.join(' ').toLowerCase()).not.toMatch(/diagn[oó]stico|hernia|medicaci[oó]n/);

    const agg = aggregateMetrics([mAligned, mForward]);
    expect(agg.confidence).toBeGreaterThan(0.8);
  });
});

describe('F7: DynamicKeyframeMachine (4 auto keyframes) & StaticPostureGuide', () => {
  it('captures exactly 4 ordered keyframes across a full pull-up repetition without duplicates', () => {
    const machine = new DynamicKeyframeMachine('pull-up', { emaAlpha: 0.9 });
    // Full rep trajectory: extended (0) -> mid (0.55) -> peak flexion (1.0) -> rebound -> lockout (0)
    const trajectory = [0.0, 0.15, 0.45, 0.65, 0.85, 1.0, 0.85, 0.55, 0.25, 0.05, 0.0];
    const captured: string[] = [];

    trajectory.forEach((progress, idx) => {
      const frame = buildSyntheticPoseFrame({
        timestampMs: idx * 100,
        preset: 'pull-up',
        progress,
      });
      const metrics = computeBiomechanicsMetrics(frame);
      const trigger = machine.push(frame, metrics);
      if (trigger) captured.push(trigger.phase);
    });

    expect(captured).toEqual(['start', 'eccentric', 'inflection', 'lockout']);
    expect(machine.isComplete).toBe(true);
  });

  it('captures 4 keyframes for elevation-peak Wall Angels', () => {
    const machine = new DynamicKeyframeMachine('wall-angels', { emaAlpha: 0.9 });
    const trajectory = [0.0, 0.3, 0.6, 0.95, 1.0, 0.8, 0.4, 0.1];
    const captured: string[] = [];

    trajectory.forEach((progress, idx) => {
      const frame = buildSyntheticPoseFrame({
        timestampMs: idx * 100,
        preset: 'wall-angels',
        progress,
      });
      const metrics = computeBiomechanicsMetrics(frame);
      const trigger = machine.push(frame, metrics);
      if (trigger) captured.push(trigger.phase);
    });

    expect(captured).toEqual(['start', 'eccentric', 'inflection', 'lockout']);
  });

  it('guides static posture views with Spanish voice countdown prompts', () => {
    const guide = new StaticPostureGuide();
    expect(guide.totalSteps).toBe(3);
    expect(guide.getCountdownCue(3)).toContain('de frente');
    expect(guide.advance()).toBe('front');
    expect(guide.getCountdownCue(3)).toContain('perfil derecho');
    expect(guide.advance()).toBe('profile-right');
    expect(guide.advance()).toBe('back');
    expect(guide.isComplete).toBe(true);
  });
});

describe('F7: Local privacy (FaceBlurBox + SVG Skeleton) & MediaPipe GPU Lease coordination', () => {
  it('covers all 11 MediaPipe face landmarks (0..10) within clamped frame bounds and renders pure SVG skeleton', () => {
    const frame = buildSyntheticPoseFrame({ timestampMs: 100, forwardHeadDeg: 18 });
    const w = 640;
    const h = 480;
    const box = computeFaceBlurBox(frame.landmarks, w, h);
    expect(box).not.toBeNull();
    if (!box) throw new Error('expected face box');

    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(w);
    expect(box.y + box.height).toBeLessThanOrEqual(h);

    for (const idx of FACE_LANDMARK_INDICES) {
      const lm = frame.landmarks[idx];
      const px = lm.x * w;
      const py = lm.y * h;
      expect(px).toBeGreaterThanOrEqual(box.x);
      expect(px).toBeLessThanOrEqual(box.x + box.width);
      expect(py).toBeGreaterThanOrEqual(box.y);
      expect(py).toBeLessThanOrEqual(box.y + box.height);
    }

    const metrics = computeBiomechanicsMetrics(frame);
    const svg = renderSkeletonSvg(frame.landmarks, metrics, { label: 'Vista Frontal' });
    expect(svg).toContain('<svg');
    expect(svg).toContain('Cuello');
    expect(svg).not.toContain('data:image');
  });

  it('acquires exclusive GPU lease (unloading WebLLM) when initializing MediaPipe and releases on dispose', async () => {
    const lease = new GpuLeaseManager();
    const events: string[] = [];
    lease.register('webllm', () => {
      events.push('webllm-unloaded');
    });
    await lease.acquire('webllm');

    const closeSpy = vi.fn();
    const detector = new MediaPipePoseDetector({
      gpuLease: lease,
      moduleLoader: async () => ({
        FilesetResolver: { forVisionTasks: async () => ({}) },
        PoseLandmarker: {
          createFromOptions: async () => ({
            detectForVideo: () => ({
              landmarks: [buildSyntheticPoseFrame({ timestampMs: 10 }).landmarks],
              worldLandmarks: [buildSyntheticPoseFrame({ timestampMs: 10 }).worldLandmarks!],
            }),
            close: closeSpy,
          }),
        },
      }),
    });

    await detector.init();
    expect(events).toEqual(['webllm-unloaded']);
    expect(lease.getActiveHolder()).toBe('mediapipe');

    const out = detector.detectVideoFrame({} as HTMLVideoElement, 100);
    expect(out?.landmarks[POSE_IDX.LEFT_SHOULDER]).toBeDefined();

    await detector.dispose();
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(lease.getActiveHolder()).toBeNull();
  });
});
