<script lang="ts">
  import { onMount } from 'svelte';
  import { GpuLeaseManager } from '../../lib/agent-kit/runtime/gpu-lease';
  import type { AgentProposal } from '../../lib/agent-kit/types';
  import {
    DynamicKeyframeMachine,
    MOVEMENT_RULES,
    MediaPipePoseDetector,
    STATIC_SLOT_GUIDE,
    StaticPostureGuide,
    aggregateMetrics,
    buildExternalVisionPrompt,
    buildSyntheticPoseFrame,
    computeBiomechanicsMetrics,
    createDiaryEntryFromSession,
    renderLocalFrameSnapshots,
    renderSkeletonSvg,
    renderTechnicalCollagePng,
    type BiomechanicsMetrics,
    type CaptureMode,
    type CaptureSessionPackage,
    type CapturedKeyframe,
    type MovementPreset,
    type PostureDiaryEntry,
    type PrivacyLevel,
    type VisionCoachAnalysis,
  } from '../../lib/agent-kit/vision';
  import { VoiceOutputController } from '../../lib/agent-kit/voice/tts';
  import { analyzeBiohumanPostureSession } from '../../lib/biohuman-agent/posture-coach';
  import {
    deletePostureDiaryEntry,
    loadPostureDiary,
    savePostureDiaryEntry,
  } from '../../lib/biohuman-agent/posture-diary-store';
  import { loadVoicePreferences } from '../../lib/biohuman-agent/provider-config';
  import { createBiohumanAgentRuntime } from '../../lib/biohuman-agent/runtime';
  import { hydrateCustomExercisesIntoCatalogue } from '../../lib/biohuman-agent/store-adapter';
  import PostureDiaryPanel from './PostureDiaryPanel.svelte';
  import ProposalDiffCard from './ProposalDiffCard.svelte';

  interface Props {
    gpuLease?: GpuLeaseManager;
    onDataChanged?: () => void | Promise<void>;
    onSessionCaptured?: (keyframes: CapturedKeyframe[], privacyLevel: PrivacyLevel, aggregate: BiomechanicsMetrics) => void;
  }

  let { gpuLease = new GpuLeaseManager(), onDataChanged, onSessionCaptured }: Props = $props();

  const runtime = createBiohumanAgentRuntime({ gpuLease });
  const { registry, domainPort } = runtime;

  let mode = $state<CaptureMode>('static-posture');
  let preset = $state<MovementPreset>('pull-up');
  let privacyLevel = $state<PrivacyLevel>('face-blurred');
  let facingMode = $state<'user' | 'environment'>('user');
  let voiceGuideEnabled = $state(true);

  let cameraActive = $state(false);
  let runningGuide = $state(false);
  let countdown = $state<number | null>(null);
  let activePrompt = $state<string>('Elige Postura Estática o Movimiento Dinámico y abre la cámara (o prueba el Modo Demo).');
  let statusError = $state<string | null>(null);
  let actionBanner = $state<{ tone: 'ok' | 'info' | 'error'; text: string } | null>(null);
  let liveMetrics = $state<BiomechanicsMetrics | null>(null);
  let keyframes = $state<CapturedKeyframe[]>([]);
  let detectorBackend = $state<string>('inactivo');

  // F8 Vision Coach + Diary state
  let analyzingCoach = $state(false);
  let busyProposal = $state(false);
  let coachAnalysis = $state<VisionCoachAnalysis | null>(null);
  let coachProposal = $state<AgentProposal | null>(null);
  let lastUndoReceiptId = $state<string | null>(null);
  let diaryEntries = $state<PostureDiaryEntry[]>([]);
  let diaryNote = $state('');
  let saveThumbInDiary = $state(true);

  let videoEl = $state<HTMLVideoElement | null>(null);
  let stream: MediaStream | null = null;
  let detector: MediaPipePoseDetector | null = null;
  let rafId: number | null = null;
  let guideTimer: ReturnType<typeof setInterval> | null = null;

  const tts = new VoiceOutputController({ prefs: { ttsEnabled: true, cooldownMs: 800 } });
  const staticGuide = new StaticPostureGuide();
  let dynamicMachine = new DynamicKeyframeMachine('pull-up');

  const aggregate = $derived(aggregateMetrics(keyframes.map((k) => k.metrics)));
  const movementOptions = Object.values(MOVEMENT_RULES);

  onMount(() => {
    void hydrateCustomExercisesIntoCatalogue();
    void loadPostureDiary().then((list) => {
      diaryEntries = list;
    });
    void loadVoicePreferences().then((prefs) => {
      tts.updatePreferences({ ...prefs, ttsEnabled: voiceGuideEnabled, cooldownMs: 700 });
    });

    return () => {
      void stopCamera();
    };
  });

  function buildCurrentSessionPackage(): CaptureSessionPackage {
    return {
      schema: 'swal/vision-capture-v1',
      id: `cap-${Date.now()}`,
      createdAt: new Date().toISOString(),
      mode,
      movementPreset: mode === 'dynamic-movement' ? preset : undefined,
      privacyLevel,
      keyframes,
      aggregateMetrics: aggregate,
    };
  }

  function clearTimers() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (guideTimer !== null) {
      clearInterval(guideTimer);
      guideTimer = null;
    }
    countdown = null;
    runningGuide = false;
  }

  async function stopCamera() {
    clearTimers();
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      stream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
    }
    if (detector) {
      await detector.dispose();
      detector = null;
    }
    cameraActive = false;
    detectorBackend = 'inactivo';
  }

  async function startCamera() {
    statusError = null;
    await stopCamera();
    if (!navigator?.mediaDevices?.getUserMedia) {
      statusError = 'Este navegador no expone cámara (getUserMedia). Usa el Modo Demo para probar la captura.';
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play();
      }
      cameraActive = true;

      detector = new MediaPipePoseDetector({ gpuLease });
      try {
        await detector.init();
        detectorBackend = detector.backend;
        activePrompt = 'Cámara y MediaPipe Pose 3D activos (VRAM exclusiva adquirida).';
        startDetectionLoop();
      } catch (err) {
        detectorBackend = 'cámara sin MediaPipe';
        statusError =
          err instanceof Error
            ? err.message
            : 'No se pudo cargar MediaPipe; puedes usar capturas manuales o Modo Demo.';
      }
    } catch (err) {
      statusError =
        err instanceof Error ? err.message : 'Permiso de cámara denegado o dispositivo no disponible.';
      await stopCamera();
    }
  }

  function startDetectionLoop() {
    dynamicMachine = new DynamicKeyframeMachine(preset);
    const loop = (ts: number) => {
      if (!cameraActive || !videoEl || !detector) return;
      if (videoEl.readyState >= 2) {
        const frame = detector.detectVideoFrame(videoEl, ts);
        if (frame) {
          const metrics = computeBiomechanicsMetrics(frame);
          liveMetrics = metrics;

          if (mode === 'dynamic-movement' && runningGuide && !dynamicMachine.isComplete) {
            const trigger = dynamicMachine.push(frame, metrics);
            if (trigger) {
              captureFromVideoFrame(trigger.label, trigger.phase, trigger.frame.landmarks, trigger.metrics);
              if (voiceGuideEnabled) {
                void tts.speak(trigger.label, { priority: 'immediate', bypassEnabled: true });
              }
              if (dynamicMachine.isComplete) {
                runningGuide = false;
                activePrompt = '4 keyframes dinámicos capturados. Analízalos con el Coach IA, exporta el collage o guárdalos en tu diario.';
                onSessionCaptured?.(keyframes, privacyLevel, aggregateMetrics(keyframes.map((k) => k.metrics)));
              }
            }
          }
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
  }

  function captureFromVideoFrame(
    label: string,
    phaseOrView: CapturedKeyframe['phaseOrView'],
    landmarks2D: CapturedKeyframe['landmarks2D'],
    metrics: BiomechanicsMetrics,
  ) {
    const svgSkeleton = renderSkeletonSvg(landmarks2D, metrics, { label });
    let blurredDataUrl: string | undefined;
    let fullOverlayDataUrl: string | undefined;

    if (videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      try {
        const snaps = renderLocalFrameSnapshots(videoEl, landmarks2D, metrics, {
          width: Math.min(480, videoEl.videoWidth),
          height: Math.min(640, videoEl.videoHeight),
        });
        blurredDataUrl = snaps.blurredDataUrl;
        fullOverlayDataUrl = snaps.fullOverlayDataUrl;
      } catch {
        // Fallback to SVG-only
      }
    }

    keyframes = [
      ...keyframes,
      {
        id: `kf-${Date.now()}-${keyframes.length}`,
        label,
        phaseOrView,
        timestampMs: Date.now(),
        metrics,
        landmarks2D,
        svgSkeleton,
        blurredDataUrl,
        fullOverlayDataUrl,
      },
    ];
  }

  function startGuidedCapture() {
    clearTimers();
    statusError = null;
    coachAnalysis = null;
    coachProposal = null;
    keyframes = [];

    if (mode === 'dynamic-movement') {
      dynamicMachine = new DynamicKeyframeMachine(preset);
      runningGuide = true;
      activePrompt = `Ejecuta 1 repetición controlada de ${MOVEMENT_RULES[preset].label}. Capturaré los 4 instantes clave automáticamente.`;
      if (voiceGuideEnabled) {
        void tts.speak(activePrompt, { priority: 'immediate', bypassEnabled: true });
      }
      return;
    }

    staticGuide.reset();
    runningGuide = true;
    let secs = 3;
    countdown = secs;
    activePrompt = staticGuide.getCountdownCue(secs);
    if (voiceGuideEnabled) {
      void tts.speak(activePrompt, { priority: 'immediate', bypassEnabled: true });
    }

    guideTimer = setInterval(() => {
      secs -= 1;
      if (secs > 0) {
        countdown = secs;
        const cue = staticGuide.getCountdownCue(secs);
        activePrompt = cue;
        if (voiceGuideEnabled) {
          void tts.speak(cue, { priority: 'immediate', bypassEnabled: true });
        }
        return;
      }

      const step = staticGuide.currentStep;
      if (step) {
        const frame =
          cameraActive && videoEl && detector
            ? detector.detectVideoFrame(videoEl, performance.now())
            : null;
        const usedFrame =
          frame ??
          buildSyntheticPoseFrame({
            timestampMs: Date.now(),
            forwardHeadDeg: step.slot === 'profile-right' ? 19 : 8,
            shoulderTiltDeg: step.slot === 'front' ? 5 : 2,
          });
        const metrics = computeBiomechanicsMetrics(usedFrame);
        liveMetrics = metrics;
        captureFromVideoFrame(step.label, step.slot, usedFrame.landmarks, metrics);
        staticGuide.advance();
      }

      if (staticGuide.isComplete) {
        clearTimers();
        activePrompt = 'Captura postural completa (3 vistas). Revisa tu privacidad y analiza con el Coach IA o guarda en tu diario.';
        if (voiceGuideEnabled) {
          void tts.speak('Captura postural completada.', { priority: 'immediate', bypassEnabled: true });
        }
        onSessionCaptured?.(keyframes, privacyLevel, aggregateMetrics(keyframes.map((k) => k.metrics)));
      } else {
        secs = 3;
        countdown = secs;
        const nextCue = staticGuide.getCountdownCue(secs);
        activePrompt = nextCue;
        if (voiceGuideEnabled) {
          void tts.speak(nextCue, { priority: 'immediate', bypassEnabled: true });
        }
      }
    }, 1000);
  }

  function runDemoCapture() {
    clearTimers();
    statusError = null;
    coachAnalysis = null;
    coachProposal = null;
    detectorBackend = 'demo-3d';

    const makeSyntheticCanvas = (label: string, landmarks2D: CapturedKeyframe['landmarks2D'], metrics: BiomechanicsMetrics) => {
      const w = 320;
      const h = 420;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#e7e5e4';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#d6d3cd';
        ctx.beginPath();
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2, h);
        ctx.stroke();
        ctx.fillStyle = '#78716c';
        ctx.font = '600 13px sans-serif';
        ctx.fillText(`Demo Local · ${label}`, 14, 24);
        const nose = landmarks2D[0];
        if (nose) {
          ctx.fillStyle = '#a8a29e';
          ctx.beginPath();
          ctx.arc(nose.x * w, nose.y * h, 24, 0, Math.PI * 2);
          ctx.fill();
        }
        return renderLocalFrameSnapshots(canvas, landmarks2D, metrics, { width: w, height: h });
      }
      return { blurredDataUrl: undefined, fullOverlayDataUrl: undefined };
    };

    const nextFrames: CapturedKeyframe[] = [];

    if (mode === 'static-posture') {
      const configs: Array<{ slot: (typeof STATIC_SLOT_GUIDE)[number]; fwd: number; tilt: number }> = [
        { slot: STATIC_SLOT_GUIDE[0], fwd: 8, tilt: 6 },
        { slot: STATIC_SLOT_GUIDE[1], fwd: 21, tilt: 3 },
        { slot: STATIC_SLOT_GUIDE[2], fwd: 10, tilt: 5 },
      ];
      configs.forEach(({ slot, fwd, tilt }, idx) => {
        const frame = buildSyntheticPoseFrame({
          timestampMs: Date.now() + idx * 500,
          forwardHeadDeg: fwd,
          shoulderTiltDeg: tilt,
        });
        const metrics = computeBiomechanicsMetrics(frame);
        const snaps = makeSyntheticCanvas(slot.label, frame.landmarks, metrics);
        nextFrames.push({
          id: `demo-static-${slot.slot}`,
          label: slot.label,
          phaseOrView: slot.slot,
          timestampMs: frame.timestampMs,
          metrics,
          landmarks2D: frame.landmarks,
          svgSkeleton: renderSkeletonSvg(frame.landmarks, metrics, { label: slot.label }),
          blurredDataUrl: snaps.blurredDataUrl,
          fullOverlayDataUrl: snaps.fullOverlayDataUrl,
        });
      });
      activePrompt = 'Demo postural completado (3 vistas). Cambia entre Nivel 0, 1 y 2 o analiza con el Coach IA.';
    } else {
      const machine = new DynamicKeyframeMachine(preset, { emaAlpha: 0.9 });
      const trajectory = [0.0, 0.25, 0.55, 0.85, 1.0, 0.8, 0.45, 0.1, 0.0];
      trajectory.forEach((progress, idx) => {
        const frame = buildSyntheticPoseFrame({
          timestampMs: Date.now() + idx * 120,
          preset,
          progress,
          forwardHeadDeg: 15,
          shoulderTiltDeg: 4,
        });
        const metrics = computeBiomechanicsMetrics(frame);
        const trigger = machine.push(frame, metrics);
        if (trigger) {
          const snaps = makeSyntheticCanvas(trigger.label, trigger.frame.landmarks, trigger.metrics);
          nextFrames.push({
            id: `demo-dyn-${trigger.phase}`,
            label: trigger.label,
            phaseOrView: trigger.phase,
            timestampMs: trigger.frame.timestampMs,
            metrics: trigger.metrics,
            landmarks2D: trigger.frame.landmarks,
            svgSkeleton: renderSkeletonSvg(trigger.frame.landmarks, trigger.metrics, { label: trigger.label }),
            blurredDataUrl: snaps.blurredDataUrl,
            fullOverlayDataUrl: snaps.fullOverlayDataUrl,
          });
        }
      });
      activePrompt = `Demo dinámico completado (${nextFrames.length} keyframes de ${MOVEMENT_RULES[preset].label}).`;
    }

    keyframes = nextFrames;
    liveMetrics = nextFrames[nextFrames.length - 1]?.metrics ?? null;
    onSessionCaptured?.(nextFrames, privacyLevel, aggregateMetrics(nextFrames.map((k) => k.metrics)));
  }

  async function runVisionCoach() {
    if (keyframes.length === 0 || analyzingCoach) return;
    analyzingCoach = true;
    actionBanner = null;
    try {
      const sessionPkg = buildCurrentSessionPackage();
      const res = await analyzeBiohumanPostureSession(sessionPkg, {
        registry,
        domainPort,
      });
      coachAnalysis = res.analysis;
      coachProposal = res.proposal;
      actionBanner = {
        tone: 'ok',
        text:
          res.analysis.source === 'vision-llm'
            ? `Análisis Vision LLM completado (${res.analysis.imagesSent} imagen(es) enviadas bajo ${res.analysis.privacyLevelUsed}).`
            : 'Análisis 3D local completado y propuesta correctiva lista para aprobar.',
      };
    } catch (err) {
      actionBanner = {
        tone: 'error',
        text: err instanceof Error ? err.message : 'Error ejecutando el análisis técnico.',
      };
    } finally {
      analyzingCoach = false;
    }
  }

  async function handleApproveCoachProposal(proposalId: string, strategy: 'copy' | 'replace') {
    busyProposal = true;
    try {
      if (coachProposal && typeof coachProposal.input === 'object' && coachProposal.input !== null) {
        (coachProposal.input as { collisionStrategy?: 'copy' | 'replace' }).collisionStrategy = strategy;
      }
      const res = await registry.approveProposal(proposalId, domainPort, 'user');
      if (res.status === 'ok') {
        lastUndoReceiptId = res.receipt?.id ?? null;
        coachProposal = coachProposal ? { ...coachProposal, status: 'approved' } : null;
        await onDataChanged?.();
        actionBanner = {
          tone: 'ok',
          text: 'Rutina postural añadida a tu Plan. Ya puedes entrenarla desde /rutinas o revertir con Deshacer.',
        };
      }
    } finally {
      busyProposal = false;
    }
  }

  async function handleRejectCoachProposal(proposalId: string) {
    busyProposal = true;
    try {
      await registry.rejectProposal(proposalId, 'Descartado desde /postura', 'user');
      coachProposal = null;
      actionBanner = { tone: 'info', text: 'Propuesta postural descartada.' };
    } finally {
      busyProposal = false;
    }
  }

  async function handleUndoProposal() {
    if (!lastUndoReceiptId) return;
    busyProposal = true;
    try {
      const res = await registry.undoReceipt(lastUndoReceiptId, domainPort, 'user');
      if (res.ok) {
        lastUndoReceiptId = null;
        coachProposal = null;
        await onDataChanged?.();
        actionBanner = { tone: 'info', text: 'Rutina postural revertida correctamente.' };
      }
    } finally {
      busyProposal = false;
    }
  }

  async function exportCollagePng() {
    if (keyframes.length === 0) return;
    try {
      const sessionPkg = buildCurrentSessionPackage();
      const { blob } = await renderTechnicalCollagePng(sessionPkg);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `biohuman-collage-${sessionPkg.createdAt.slice(0, 10)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      actionBanner = {
        tone: 'ok',
        text: `Collage técnico PNG descargado (${privacyLevel}). Puedes pegarlo en cualquier agente junto al prompt técnico.`,
      };
    } catch (err) {
      actionBanner = {
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo generar el collage PNG.',
      };
    }
  }

  async function copyExternalPrompt() {
    if (keyframes.length === 0) return;
    const prompt = buildExternalVisionPrompt(buildCurrentSessionPackage());
    try {
      await navigator.clipboard.writeText(prompt);
      actionBanner = {
        tone: 'ok',
        text: 'Prompt técnico + tabla de ángulos 3D copiado al portapapeles.',
      };
    } catch {
      actionBanner = { tone: 'info', text: 'Prompt técnico generado (permiso de portapapeles no disponible).' };
    }
  }

  async function saveToPostureDiary() {
    if (keyframes.length === 0) return;
    const sessionPkg = buildCurrentSessionPackage();
    const entry = createDiaryEntryFromSession(sessionPkg, {
      summary: coachAnalysis?.summary,
      notes: diaryNote,
      includeBlurredThumbnail: saveThumbInDiary && privacyLevel !== 'metrics-svg-only',
    });
    diaryEntries = await savePostureDiaryEntry(entry);
    diaryNote = '';
    actionBanner = {
      tone: 'ok',
      text: 'Snapshot guardado en tu Diario Postural local (respaldado en tu copia cifrada @swal/vault).',
    };
  }

  async function handleDeleteDiaryEntry(entryId: string) {
    diaryEntries = await deletePostureDiaryEntry(entryId);
    actionBanner = { tone: 'info', text: 'Entrada eliminada del Diario Postural.' };
  }

  function resetCapture() {
    clearTimers();
    keyframes = [];
    liveMetrics = null;
    coachAnalysis = null;
    coachProposal = null;
    actionBanner = null;
    activePrompt = 'Captura limpiada. Listo para una nueva toma.';
  }
</script>

<div class="bh-posture-lab" data-testid="camera-posture-lab">
  <header class="bh-head">
    <div>
      <p class="bh-eyebrow">Laboratorio de Movimiento · GPU Local & Privacidad</p>
      <h1 class="bh-h1">Postura y Cámara 3D</h1>
      <p class="bh-lead">
        Captura 3 vistas posturales guiadas por voz o 4 keyframes automáticos de tu ejercicio con MediaPipe Pose 3D. Analízalos con el Coach IA, exporta un collage técnico PNG o registra tu evolución en tu diario cifrado.
      </p>
    </div>
    <span class="bh-badge" data-testid="posture-backend-badge">{detectorBackend}</span>
  </header>

  {#if actionBanner}
    <div
      class={`bh-banner bh-banner-${actionBanner.tone}`}
      role={actionBanner.tone === 'error' ? 'alert' : 'status'}
      data-testid="posture-action-banner"
    >
      <span>{actionBanner.text}</span>
      {#if lastUndoReceiptId && actionBanner.tone === 'ok'}
        <button
          type="button"
          class="bh-btn bh-btn-ghost bh-btn-sm"
          disabled={busyProposal}
          onclick={() => void handleUndoProposal()}
          data-testid="posture-undo-btn"
        >
          Deshacer
        </button>
      {/if}
    </div>
  {/if}

  <!-- CONTROLES DE MODO -->
  <section class="bh-card">
    <div class="bh-mode-tabs" role="tablist" aria-label="Modo de captura">
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'static-posture'}
        class="bh-tab"
        class:bh-tab-active={mode === 'static-posture'}
        onclick={() => {
          mode = 'static-posture';
          resetCapture();
        }}
        data-testid="mode-static-btn"
      >
        Postura Estática (3 fotos)
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'dynamic-movement'}
        class="bh-tab"
        class:bh-tab-active={mode === 'dynamic-movement'}
        onclick={() => {
          mode = 'dynamic-movement';
          resetCapture();
        }}
        data-testid="mode-dynamic-btn"
      >
        Movimiento Dinámico (4 keyframes)
      </button>
    </div>

    {#if mode === 'dynamic-movement'}
      <div class="bh-field">
        <label for="bh-movement-preset">Ejercicio a analizar</label>
        <select id="bh-movement-preset" class="bh-input" bind:value={preset}>
          {#each movementOptions as opt}
            <option value={opt.preset}>{opt.label}</option>
          {/each}
        </select>
      </div>
    {/if}

    <div class="bh-controls-row">
      {#if !cameraActive}
        <button type="button" class="bh-btn bh-btn-primary" onclick={() => void startCamera()}>
          Abrir cámara
        </button>
      {:else}
        <button type="button" class="bh-btn bh-btn-ghost" onclick={() => void stopCamera()}>
          Cerrar cámara
        </button>
        <button
          type="button"
          class="bh-btn bh-btn-ghost"
          onclick={() => {
            facingMode = facingMode === 'user' ? 'environment' : 'user';
            void startCamera();
          }}
        >
          Cambiar lente
        </button>
        <button type="button" class="bh-btn bh-btn-primary" disabled={runningGuide} onclick={startGuidedCapture}>
          {runningGuide ? 'Capturando...' : mode === 'static-posture' ? 'Iniciar guía 3-2-1' : 'Capturar 1 repetición'}
        </button>
      {/if}

      <button
        type="button"
        class="bh-btn bh-btn-ghost"
        onclick={runDemoCapture}
        data-testid="posture-demo-capture-btn"
      >
        Probar Modo Demo (sin cámara)
      </button>

      {#if keyframes.length > 0}
        <button type="button" class="bh-btn bh-btn-ghost" onclick={resetCapture}>
          Limpiar
        </button>
      {/if}
    </div>

    <label class="bh-check">
      <input type="checkbox" bind:checked={voiceGuideEnabled} />
      <span>Guía por voz manos libres (cuenta regresiva y confirmación de fases)</span>
    </label>

    {#if statusError}
      <p class="bh-error" role="alert">{statusError}</p>
    {/if}
  </section>

  <!-- VISOR DE CÁMARA CON REJILLA -->
  <section class="bh-stage-card" aria-label="Visor de cámara">
    <div class="bh-stage">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={videoEl} class="bh-video" class:bh-video-hidden={!cameraActive} playsinline muted></video>
      {#if !cameraActive}
        <div class="bh-stage-placeholder">
          <p class="bh-stage-msg">{activePrompt}</p>
        </div>
      {/if}
      <div class="bh-grid-overlay" aria-hidden="true">
        <span class="bh-grid-v"></span>
        <span class="bh-grid-h"></span>
      </div>
      {#if countdown !== null}
        <div class="bh-countdown" aria-live="assertive">{countdown}</div>
      {/if}
    </div>
    <p class="bh-stage-caption" role="status" data-testid="posture-status-text">{activePrompt}</p>
  </section>

  <!-- SELECTOR DE PRIVACIDAD (3 NIVELES ADR-006) -->
  <section class="bh-card" aria-labelledby="sec-privacy-title">
    <h2 id="sec-privacy-title">Control de privacidad local (antes de analizar o exportar)</h2>
    <div class="bh-privacy-grid" role="radiogroup" aria-label="Nivel de privacidad">
      <label class="bh-privacy-opt" class:bh-privacy-selected={privacyLevel === 'metrics-svg-only'}>
        <input
          type="radio"
          name="posture-privacy"
          value="metrics-svg-only"
          bind:group={privacyLevel}
          data-testid="privacy-level-0"
        />
        <span>
          <strong>Nivel 0 · Solo métricas + SVG</strong>
          <small>0 píxeles reales salen del dispositivo.</small>
        </span>
      </label>

      <label class="bh-privacy-opt" class:bh-privacy-selected={privacyLevel === 'face-blurred'}>
        <input
          type="radio"
          name="posture-privacy"
          value="face-blurred"
          bind:group={privacyLevel}
          data-testid="privacy-level-1"
        />
        <span>
          <strong>Nivel 1 · Rostro difuminado (recomendado)</strong>
          <small>Pixelación automática sobre landmarks faciales en canvas local.</small>
        </span>
      </label>

      <label class="bh-privacy-opt" class:bh-privacy-selected={privacyLevel === 'full-overlay'}>
        <input
          type="radio"
          name="posture-privacy"
          value="full-overlay"
          bind:group={privacyLevel}
          data-testid="privacy-level-2"
        />
        <span>
          <strong>Nivel 2 · Fotos completas + ángulos</strong>
          <small>Imagen completa con superposición técnica local.</small>
        </span>
      </label>
    </div>
  </section>

  <!-- MÉTRICAS 3D, TIRA DE KEYFRAMES Y ACCIONES F8 -->
  {#if keyframes.length > 0}
    <section class="bh-card" aria-labelledby="sec-results-title" data-testid="posture-results-section">
      <h2 id="sec-results-title">Métricas biomecánicas 3D ({keyframes.length} capturas)</h2>

      <div class="bh-metrics-grid">
        <div class="bh-metric-box">
          <span>Inclinación cervical</span>
          <strong data-testid="metric-cervical">
            {aggregate.cranioCervicalDeg !== null ? `${aggregate.cranioCervicalDeg}°` : '—'}
          </strong>
        </div>
        <div class="bh-metric-box">
          <span>Desnivel hombros</span>
          <strong data-testid="metric-shoulders">
            {aggregate.shoulderSlopeDeg !== null ? `${aggregate.shoulderSlopeDeg}°` : '—'}
          </strong>
        </div>
        <div class="bh-metric-box">
          <span>Inclinación tronco</span>
          <strong>{aggregate.trunkLeanDeg !== null ? `${aggregate.trunkLeanDeg}°` : '—'}</strong>
        </div>
        <div class="bh-metric-box">
          <span>Codo izq / der</span>
          <strong>
            {aggregate.leftElbowDeg !== null ? `${aggregate.leftElbowDeg}°` : '—'} / {aggregate.rightElbowDeg !== null ? `${aggregate.rightElbowDeg}°` : '—'}
          </strong>
        </div>
      </div>

      {#if aggregate.motorCues.length > 0}
        <ul class="bh-cues-list" data-testid="posture-motor-cues">
          {#each aggregate.motorCues as cue}
            <li>{cue}</li>
          {/each}
        </ul>
      {/if}

      <div class="bh-keyframes-strip" data-testid="keyframes-strip">
        {#each keyframes as kf (kf.id)}
          <figure class="bh-kf-card" data-testid="keyframe-card">
            {#if privacyLevel === 'metrics-svg-only' || !kf.blurredDataUrl}
              <div class="bh-kf-svg" data-testid="keyframe-svg-preview">
                {@html kf.svgSkeleton}
              </div>
            {:else if privacyLevel === 'face-blurred'}
              <img
                class="bh-kf-img"
                src={kf.blurredDataUrl}
                alt={`${kf.label} con rostro difuminado`}
                data-testid="keyframe-blurred-img"
              />
            {:else}
              <img
                class="bh-kf-img"
                src={kf.fullOverlayDataUrl ?? kf.blurredDataUrl}
                alt={`${kf.label} con superposición de ángulos`}
                data-testid="keyframe-full-img"
              />
            {/if}
            <figcaption class="bh-kf-cap">
              <strong>{kf.label}</strong>
              <span>
                Cuello {kf.metrics.cranioCervicalDeg ?? '—'}° · Hombros {kf.metrics.shoulderSlopeDeg ?? '—'}°
              </span>
            </figcaption>
          </figure>
        {/each}
      </div>

      <!-- ACCIONES F8: VISION COACH + COLLAGE PNG + DIARIO -->
      <div class="bh-f8-toolbar">
        <button
          type="button"
          class="bh-btn bh-btn-primary"
          disabled={analyzingCoach}
          onclick={() => void runVisionCoach()}
          data-testid="run-vision-coach-btn"
        >
          {analyzingCoach ? 'Analizando...' : 'Analizar con Coach IA + proponer rutina'}
        </button>
        <button
          type="button"
          class="bh-btn bh-btn-ghost"
          onclick={() => void exportCollagePng()}
          data-testid="export-collage-png-btn"
        >
          Exportar collage PNG (1 clic)
        </button>
        <button
          type="button"
          class="bh-btn bh-btn-ghost"
          onclick={() => void copyExternalPrompt()}
          data-testid="copy-vision-prompt-btn"
        >
          Copiar prompt técnico
        </button>
      </div>

      <div class="bh-diary-save-row">
        <input
          class="bh-input bh-diary-note-input"
          type="text"
          bind:value={diaryNote}
          placeholder="Nota breve opcional para el diario (ej. semana 1 tras ajustar silla)..."
          data-testid="diary-note-input"
        />
        <label class="bh-check">
          <input type="checkbox" bind:checked={saveThumbInDiary} />
          <span>Incluir miniatura difuminada</span>
        </label>
        <button
          type="button"
          class="bh-btn bh-btn-ghost"
          onclick={() => void saveToPostureDiary()}
          data-testid="save-posture-diary-btn"
        >
          Guardar en Diario Postural
        </button>
      </div>
    </section>
  {:else if liveMetrics}
    <section class="bh-card">
      <h2>Lectura en vivo</h2>
      <p class="bh-muted">
        Cuello: {liveMetrics.cranioCervicalDeg ?? '—'}° · Hombros: {liveMetrics.shoulderSlopeDeg ?? '—'}° · Confianza: {Math.round(liveMetrics.confidence * 100)}%
      </p>
    </section>
  {/if}

  <!-- RESULTADO DEL COACH VISION + PROPOSAL DIFF CARD -->
  {#if coachAnalysis}
    <section class="bh-card" aria-labelledby="sec-coach-title" data-testid="vision-coach-report">
      <div class="bh-head">
        <h2 id="sec-coach-title">Reporte Técnico Motor (No Médico)</h2>
        <span class="bh-badge">
          {coachAnalysis.source === 'vision-llm' ? 'Vision LLM BYOK' : 'Análisis 3D Local'}
        </span>
      </div>
      <p class="bh-lead">{coachAnalysis.summary}</p>
      {#if coachAnalysis.observations.length > 0}
        <ul class="bh-cues-list">
          {#each coachAnalysis.observations as obs}
            <li>{obs}</li>
          {/each}
        </ul>
      {/if}
      {#if coachAnalysis.recommendedFocus.length > 0}
        <div>
          <strong class="bh-subhead">Focos recomendados:</strong>
          <ul class="bh-cues-list">
            {#each coachAnalysis.recommendedFocus as foc}
              <li>{foc}</li>
            {/each}
          </ul>
        </div>
      {/if}
    </section>
  {/if}

  {#if coachProposal}
    <ProposalDiffCard
      proposal={coachProposal}
      busy={busyProposal}
      onApprove={handleApproveCoachProposal}
      onReject={handleRejectCoachProposal}
    />
  {/if}

  <!-- DIARIO POSTURAL LOCAL CIFRADO -->
  <PostureDiaryPanel entries={diaryEntries} onDelete={handleDeleteDiaryEntry} />
</div>

<style>
  .bh-posture-lab {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    max-width: 860px;
    margin: 0 auto;
    color: var(--swal-text, #1c1917);
  }
  .bh-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.65rem;
  }
  .bh-eyebrow {
    margin: 0;
    font-size: 0.76rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-h1 {
    margin: 0.2rem 0 0.3rem;
    font-size: 1.55rem;
    line-height: 1.2;
  }
  .bh-subhead {
    display: block;
    font-size: 0.88rem;
    margin-bottom: 0.25rem;
  }
  .bh-lead,
  .bh-muted {
    margin: 0;
    font-size: 0.9rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-badge {
    padding: 0.25rem 0.65rem;
    border-radius: 999px;
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
    font-size: 0.76rem;
    font-weight: 700;
  }
  .bh-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.55rem;
    padding: 0.7rem 0.9rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-size: 0.88rem;
    border: 1px solid var(--swal-border-strong, #d6d3cd);
  }
  .bh-banner-ok {
    background: rgba(22, 163, 74, 0.12);
    border-color: #16a34a;
  }
  .bh-banner-error {
    background: rgba(220, 38, 38, 0.12);
    border-color: #dc2626;
  }
  .bh-banner-info {
    background: var(--swal-surface, #fff);
  }
  .bh-card,
  .bh-stage-card {
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius, 12px);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .bh-card h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .bh-mode-tabs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 0.45rem;
  }
  .bh-tab {
    min-height: 44px;
    padding: 0.5rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-text-secondary, var(--swal-text-muted, #78716c));
    background: transparent;
    color: var(--swal-text, #1c1917);
    font-weight: 600;
    font-size: 0.88rem;
    cursor: pointer;
  }
  .bh-tab-active {
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
    border-color: var(--swal-text, #1c1917);
  }
  .bh-field {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.86rem;
  }
  .bh-field label {
    font-weight: 600;
  }
  .bh-input {
    min-height: 44px;
    padding: 0.45rem 0.7rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-border-strong, var(--swal-border, #d6d3cd));
    background: var(--swal-bg, #faf8f5);
    color: var(--swal-text, #1c1917);
    font-size: 0.9rem;
    box-sizing: border-box;
  }
  .bh-controls-row,
  .bh-f8-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .bh-diary-save-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    align-items: center;
    padding-top: 0.4rem;
    border-top: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-diary-note-input {
    flex: 1;
    min-width: 200px;
  }
  .bh-btn {
    min-height: 44px;
    padding: 0.5rem 0.9rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-weight: 600;
    font-size: 0.88rem;
    cursor: pointer;
    border: 1px solid transparent;
  }
  .bh-btn-sm {
    min-height: 36px;
    padding: 0.3rem 0.7rem;
    font-size: 0.82rem;
  }
  .bh-btn-primary {
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
  }
  .bh-btn-ghost {
    background: transparent;
    color: var(--swal-text, #1c1917);
    border-color: var(--swal-text-secondary, var(--swal-text-muted, #78716c));
  }
  .bh-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .bh-check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.86rem;
    cursor: pointer;
  }
  .bh-error {
    margin: 0;
    padding: 0.55rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid #dc2626;
    background: rgba(220, 38, 38, 0.1);
    font-size: 0.86rem;
  }
  .bh-stage {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 3;
    max-height: 360px;
    border-radius: var(--swal-radius-sm, 8px);
    overflow: hidden;
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .bh-video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .bh-video-hidden {
    display: none;
  }
  .bh-stage-placeholder {
    padding: 1.25rem;
    text-align: center;
    max-width: 44ch;
  }
  .bh-stage-msg {
    margin: 0;
    font-size: 0.92rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-grid-overlay {
    pointer-events: none;
    position: absolute;
    inset: 0;
  }
  .bh-grid-v {
    position: absolute;
    left: 50%;
    top: 8%;
    bottom: 8%;
    border-left: 1px dashed rgba(120, 113, 108, 0.45);
  }
  .bh-grid-h {
    position: absolute;
    top: 33%;
    left: 8%;
    right: 8%;
    border-top: 1px dashed rgba(120, 113, 108, 0.45);
  }
  .bh-countdown {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 4.5rem;
    font-weight: 800;
    color: #faf8f5;
    background: rgba(28, 25, 23, 0.42);
  }
  .bh-stage-caption {
    margin: 0;
    font-size: 0.86rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-privacy-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.55rem;
  }
  .bh-privacy-opt {
    display: flex;
    gap: 0.55rem;
    align-items: flex-start;
    padding: 0.65rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-border, #d6d3cd);
    background: var(--swal-bg, #f7f5f0);
    cursor: pointer;
  }
  .bh-privacy-selected {
    border-color: var(--swal-text, #1c1917);
    box-shadow: inset 0 0 0 1px var(--swal-text, #1c1917);
  }
  .bh-privacy-opt span {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    font-size: 0.85rem;
  }
  .bh-privacy-opt small {
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-metrics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
    gap: 0.55rem;
  }
  .bh-metric-box {
    padding: 0.65rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-metric-box span {
    display: block;
    font-size: 0.76rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-metric-box strong {
    font-size: 1.15rem;
    font-family: var(--swal-font-mono, monospace);
  }
  .bh-cues-list {
    margin: 0;
    padding-left: 1.15rem;
    font-size: 0.88rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .bh-keyframes-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
    gap: 0.65rem;
  }
  .bh-kf-card {
    margin: 0;
    border-radius: var(--swal-radius-sm, 8px);
    overflow: hidden;
    border: 1px solid var(--swal-border, #d6d3cd);
    background: var(--swal-bg, #f7f5f0);
    display: flex;
    flex-direction: column;
  }
  .bh-kf-img {
    width: 100%;
    height: auto;
    display: block;
  }
  .bh-kf-svg :global(svg) {
    width: 100%;
    height: auto;
    display: block;
  }
  .bh-kf-cap {
    padding: 0.5rem 0.6rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    font-size: 0.78rem;
  }
  .bh-kf-cap span {
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
    font-family: var(--swal-font-mono, monospace);
  }
</style>
