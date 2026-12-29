import { describe, expect, it, vi } from 'vitest';
import { MemoryAgentStorage } from '../proposals';
import { ActionRegistry } from '../registry';
import { CapabilityRouter } from '../runtime/capability-router';
import { GpuLeaseManager } from '../runtime/gpu-lease';
import { OpenAiCompatibleProvider, validateProviderBaseUrl } from '../runtime/providers/openai-compatible';
import { DEFAULT_BYOK_CONFIG } from '../runtime/providers/types';
import { VoiceNoteRecorder, type MediaRecorderLike } from './stt';
import { VoiceOutputController, sanitizeForSpeech } from './tts';

describe('F6: GpuLeaseManager (ADR-005 exclusive mobile VRAM)', () => {
  it('releases previous holder cleanly before granting GPU lease to next runtime', async () => {
    const lease = new GpuLeaseManager();
    const events: string[] = [];

    lease.register('webllm', async () => {
      events.push('release:webllm');
    });
    lease.register('mediapipe', async () => {
      events.push('release:mediapipe');
    });

    await lease.acquire('webllm');
    expect(lease.getActiveHolder()).toBe('webllm');

    // Opening Camera/MediaPipe automatically unloads WebLLM first
    await lease.acquire('mediapipe');
    expect(events).toEqual(['release:webllm']);
    expect(lease.getActiveHolder()).toBe('mediapipe');
    expect(lease.getSnapshot().transitions).toBe(2);
  });
});

describe('F6: OpenCode Go / BYOK Provider (Tier 0.5) & smart 0-token fast-path', () => {
  it('validates HTTPS/localhost URLs and rejects placeholder connection IDs', () => {
    expect(validateProviderBaseUrl(DEFAULT_BYOK_CONFIG.baseUrl).ok).toBe(false);
    expect(validateProviderBaseUrl('https://opencode.ai/inference/custom/conn_123/v1').ok).toBe(true);
    expect(validateProviderBaseUrl('http://localhost:11434/v1').ok).toBe(true);
    expect(validateProviderBaseUrl('http://insecure.example.com/v1').ok).toBe(false);
  });

  it('calls OpenCode Go OpenAI-compatible chat & audio endpoints, routes fast commands to Tier 1 (0 tokens) and degrades on network error', async () => {
    const fetchCalls: Array<{ url: string; body?: string }> = [];
    let failNext = false;

    const fakeFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      fetchCalls.push({ url, body: typeof init?.body === 'string' ? init.body : undefined });
      if (failNext) {
        return new Response('Upstream unavailable', { status: 503 });
      }
      if (url.endsWith('/audio/transcriptions')) {
        return new Response(JSON.stringify({ text: 'hice 10 reps rir 2' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Respuesta generada desde OpenCode Go.',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

    const provider = new OpenAiCompatibleProvider(
      {
        ...DEFAULT_BYOK_CONFIG,
        enabled: true,
        label: 'OpenCode Go',
        baseUrl: 'https://opencode.ai/inference/custom/conn_abc/v1',
        apiKey: 'oc_secret_test',
        textModel: 'gpt-4o-mini',
        visionModel: 'gpt-4o',
        audioModel: 'whisper-1',
        preferDeterministicFastCommands: true,
      },
      { fetchImpl: fakeFetch },
    );

    expect(provider.isConfigured()).toBe(true);

    const reg = new ActionRegistry<Record<string, never>>('demo', new MemoryAgentStorage());
    const router = new CapabilityRouter({
      registry: reg,
      systemPromptBuilder: () => 'sys',
      byokProvider: provider,
      isFastDeterministicCommand: (t) => /\breps?\b/i.test(t),
      deterministicHandler: async ({ text }) => ({
        handled: true,
        reply: `Tier1 rápido: ${text}`,
      }),
    });

    // 1. Fast workout command -> stays in Tier 1 (0 network calls, 0 tokens!)
    const fast = await router.runIntent({ text: 'hice 8 reps rir 2' }, {});
    expect(fast.tierUsed).toBe('tier1-rules');
    expect(fetchCalls).toHaveLength(0);

    // 2. Open coaching question -> routes to Tier 0.5 (OpenCode Go)
    const open = await router.runIntent({ text: 'diseña progresión de espalda para 4 semanas' }, {});
    expect(open.ok).toBe(true);
    expect(open.tierUsed).toBe('tier05-byok-provider');
    expect(open.reply).toContain('OpenCode Go');
    expect(fetchCalls).toHaveLength(1);

    // 3. Audio transcription via BYOK
    const transcript = await provider.transcribeAudio(new Blob(['fake-audio'], { type: 'audio/webm' }), {
      language: 'es',
    });
    expect(transcript).toBe('hice 10 reps rir 2');

    // 4. Network error degrades cleanly to Tier 1 without throwing
    failNext = true;
    const degraded = await router.runIntent({ text: 'pregunta abierta sin red' }, {});
    expect(degraded.ok).toBe(true);
    expect(degraded.tierUsed).toBe('tier1-rules');
    expect(degraded.degradedFrom).toBe('tier05-byok-provider');
  });
});

describe('F6: Bidirectional Voice (STT VoiceNoteRecorder + TTS cooldown/debounce)', () => {
  it('enforces TTS cooldown for normal cues, allows immediate priority, and strips markdown', async () => {
    let clock = 10_000;
    const spoken: string[] = [];
    const tts = new VoiceOutputController({
      prefs: { ttsEnabled: true, cooldownMs: 2500 },
      nowFn: () => clock,
      synth: {
        cancel: vi.fn(),
        speak: (u: any) => spoken.push(u.text),
      },
      utteranceFactory: (text) => ({ text }),
    });

    expect(sanitizeForSpeech('**Escápulas** abajo `wg:pull-up` ```json\n{}\n```')).toBe(
      'Escápulas abajo wg:pull-up',
    );

    const first = await tts.speak('Serie guardada: 8 reps.');
    expect(first.spoken).toBe(true);

    // Within 2500ms cooldown -> suppressed
    clock += 1000;
    const suppressed = await tts.speak('Otro aviso rápido');
    expect(suppressed.spoken).toBe(false);
    expect(suppressed.reason).toBe('cooldown');

    // Immediate priority bypasses cooldown
    const urgent = await tts.speak('Descanso terminado', { priority: 'immediate' });
    expect(urgent.spoken).toBe(true);

    // After cooldown -> allowed again
    clock += 3000;
    const next = await tts.speak('Cuello neutro');
    expect(next.spoken).toBe(true);
    expect(spoken).toEqual(['Serie guardada: 8 reps.', 'Descanso terminado', 'Cuello neutro']);
  });

  it('records audio note with MediaRecorder and transcribes via local Whisper holding GPU lease', async () => {
    const lease = new GpuLeaseManager();
    const released: string[] = [];
    lease.register('webllm', () => {
      released.push('webllm');
    });
    await lease.acquire('webllm');

    const stoppedTracks = vi.fn();
    let fakeRec: MediaRecorderLike;

    const recorder = new VoiceNoteRecorder({
      mode: 'voice-note-whisper-local',
      language: 'es-ES',
      gpuLease: lease,
      localWhisperTranscriber: {
        async transcribe(blob) {
          expect(blob.size).toBeGreaterThan(0);
          return 'ajusta la rutina a 20 minutos';
        },
      },
      getUserMedia: async () => ({
        getTracks: () => [{ stop: stoppedTracks }],
      }),
      mediaRecorderFactory: () => {
        fakeRec = {
          state: 'inactive',
          mimeType: 'audio/webm',
          ondataavailable: null,
          onstop: null,
          onerror: null,
          start() {
            this.state = 'recording';
            this.ondataavailable?.({ data: new Blob(['opus-bytes'], { type: 'audio/webm' }) });
          },
          stop() {
            this.state = 'inactive';
            this.onstop?.();
          },
        };
        return fakeRec;
      },
    });

    await recorder.start();
    expect(recorder.isRecording).toBe(true);

    const res = await recorder.stopAndTranscribe();
    expect(res.text).toBe('ajusta la rutina a 20 minutos');
    expect(res.modeUsed).toBe('voice-note-whisper-local');
    expect(stoppedTracks).toHaveBeenCalledTimes(1);
    expect(released).toEqual(['webllm']);
    expect(lease.getActiveHolder()).toBe('whisper');
  });
});
