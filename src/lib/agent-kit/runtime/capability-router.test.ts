import { describe, expect, it, vi } from 'vitest';
import { MemoryAgentStorage } from '../proposals';
import { ActionRegistry } from '../registry';
import { CapabilityRouter } from './capability-router';
import { probeDeviceCapabilities } from './presets';
import type { EngineState, MeshOffloadPort, RuntimeProbeEnv, WebLlmClientPort } from './types';
import { WebLlmWorkerClient, type VisibilitySource, type WorkerLike } from './webllm-client';
import type { WorkerEvent, WorkerRequest } from './worker-protocol';

interface DemoCtx {
  notes: string[];
}

function makeRegistry() {
  const reg = new ActionRegistry<DemoCtx>('demo', new MemoryAgentStorage());
  reg.register<{ text: string }, { count: number }>({
    id: 'demo.note.add',
    mcpName: 'demo_note_add',
    version: '1.0.0',
    title: 'Add note',
    description: 'Adds a short note.',
    risk: 'write',
    requiredScopes: ['demo:notes:write'],
    reversible: true,
    requiresHumanApprovalByDefault: true,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['text'],
      properties: { text: { type: 'string', minLength: 3 } },
    },
    validate(raw) {
      const o = raw as Record<string, unknown>;
      if (!o || typeof o.text !== 'string' || o.text.trim().length < 3) {
        return {
          ok: false,
          issues: [{ path: 'text', code: 'TOO_SHORT', message: 'text must have at least 3 characters' }],
        };
      }
      return { ok: true, value: { text: o.text.trim() } };
    },
    preview(input) {
      return {
        title: 'Añadir nota',
        summary: input.text,
        hasCollisions: false,
        warnings: [],
        items: [{ op: 'add', entityType: 'note', entityId: 'new', label: input.text, summary: 'new note' }],
      };
    },
    execute(input, ctx) {
      ctx.notes.push(input.text);
      return {
        output: { count: ctx.notes.length },
        entityIds: ['new'],
        summary: `Added ${input.text}`,
        undoPayload: input.text,
      };
    },
    undo(_payload, ctx) {
      ctx.notes.pop();
    },
  });
  return reg;
}

class MockWebLlmClient implements WebLlmClientPort {
  state: EngineState = 'idle';
  loadedModelId: string | null = null;
  initCalls = 0;
  unloadCalls = 0;
  purgeCalls = 0;
  responses: Array<string | Error> = [];
  private deviceLostListeners = new Set<(r: string) => void>();

  async init(modelId: string, onProgress?: (p: number, t: string) => void): Promise<void> {
    this.initCalls += 1;
    onProgress?.(0.5, 'Downloading...');
    onProgress?.(1, 'Ready');
    this.loadedModelId = modelId;
    this.state = 'ready';
  }

  async generateJson(): Promise<string> {
    const next = this.responses.shift();
    if (next instanceof Error) throw next;
    return next ?? '{"reply":"ok"}';
  }

  async unload(): Promise<void> {
    this.unloadCalls += 1;
    this.loadedModelId = null;
    this.state = 'unloaded';
  }

  async purgeCache(): Promise<number> {
    this.purgeCalls += 1;
    this.loadedModelId = null;
    this.state = 'idle';
    return 2;
  }

  onDeviceLost(listener: (reason: string) => void): () => void {
    this.deviceLostListeners.add(listener);
    return () => this.deviceLostListeners.delete(listener);
  }

  emitDeviceLost(reason: string): void {
    this.state = 'error';
    this.loadedModelId = null;
    for (const l of this.deviceLostListeners) l(reason);
  }

  dispose(): void {
    this.deviceLostListeners.clear();
  }
}

describe('@swal/agent-kit/runtime CapabilityRouter & WebGPU lifecycle', () => {
  it('classifies Desktop Full GPU, Mobile Lite GPU and Rules-only without downloading anything', async () => {
    const desktopEnv: RuntimeProbeEnv = {
      navigator: {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        deviceMemory: 16,
        gpu: {
          requestAdapter: async () => ({
            info: { description: 'AMD Radeon RX 6600' },
            limits: { maxBufferSize: 2 * 1024 * 1024 * 1024 },
          }),
        },
      },
    };
    const d = await probeDeviceCapabilities(desktopEnv);
    expect(d.recommendedTier).toBe('tier3-webgpu-full');
    expect(d.recommendedPresetId).toBe('qwen-1.5b-desktop');

    const mobileEnv: RuntimeProbeEnv = {
      navigator: {
        userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S906B) Mobile',
        deviceMemory: 6,
        gpu: {
          requestAdapter: async () => ({
            info: { description: 'Adreno 730' },
            limits: { maxBufferSize: 512 * 1024 * 1024 },
          }),
        },
      },
    };
    const m = await probeDeviceCapabilities(mobileEnv);
    expect(m.recommendedTier).toBe('tier2-webgpu-mobile');
    expect(m.recommendedPresetId).toBe('qwen-0.5b-mobile');

    const noGpu = await probeDeviceCapabilities({ navigator: { userAgent: 'Mozilla/5.0' } });
    expect(noGpu.recommendedTier).toBe('tier1-rules');
    expect(noGpu.recommendedPresetId).toBeNull();
  });

  it('never downloads on probe (opt-in strict), repairs invalid tool call in 1 round, and degrades cleanly on device-lost', async () => {
    const reg = makeRegistry();
    const mockClient = new MockWebLlmClient();
    const ctx: DemoCtx = { notes: [] };
    const env: RuntimeProbeEnv = {
      navigator: {
        userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile',
        deviceMemory: 6,
        gpu: {
          requestAdapter: async () => ({
            info: { description: 'Adreno' },
            limits: { maxBufferSize: 512 * 1024 * 1024 },
          }),
        },
      },
    };

    const router = new CapabilityRouter({
      registry: reg,
      systemPromptBuilder: (tools) => `Tools: ${tools}`,
      webLlmClient: mockClient,
      probeEnv: env,
      deterministicHandler: async ({ text }) => ({
        handled: true,
        reply: `Tier1 fallback: ${text}`,
      }),
    });

    await router.probe();
    expect(mockClient.initCalls).toBe(0);
    expect(router.getSnapshot().activeTier).toBe('tier1-rules');

    // Explicit opt-in loads mobile preset
    await router.enableLocalGpu();
    expect(mockClient.initCalls).toBe(1);
    expect(router.getSnapshot().activeTier).toBe('tier2-webgpu-mobile');

    // Attempt 1 fails validation ("a" < 3 chars), attempt 2 repairs cleanly into a proposal
    mockClient.responses.push(
      JSON.stringify({ reply: 'Anoto', toolCall: { action: 'demo_note_add', arguments: { text: 'a' } } }),
      JSON.stringify({ reply: 'Nota propuesta', toolCall: { action: 'demo_note_add', arguments: { text: 'Espalda 3x10' } } }),
    );
    const turn = await router.runIntent({ text: 'guarda nota espalda' }, ctx);
    expect(turn.ok).toBe(true);
    expect(turn.tierUsed).toBe('tier2-webgpu-mobile');
    expect(turn.repairRoundsUsed).toBe(1);
    expect(turn.proposalId).toBeDefined();

    // Simulate GPU device-lost -> degrades automatically to Tier 1 deterministic without throwing
    mockClient.responses.push(new Error('GPUDevice lost (OOM)'));
    const degraded = await router.runIntent({ text: 'analiza semana' }, ctx);
    expect(degraded.ok).toBe(true);
    expect(degraded.tierUsed).toBe('tier1-rules');
    expect(degraded.degradedFrom).toBe('tier2-webgpu-mobile');
    expect(degraded.reply).toContain('Tier1 fallback');

    // Purge cleans caches and resets opt-in
    const purged = await router.purgeLocalModelCache();
    expect(purged).toBe(2);
    expect(router.getSnapshot().gpuOptIn).toBe(false);
  });

  it('supports Tier 0 Mesh offload (Xavier/PC) when enabled', async () => {
    const reg = makeRegistry();
    const mesh: MeshOffloadPort = {
      peerLabel: 'Xavier-RX6600',
      isAvailable: async () => true,
      completeJson: async () =>
        JSON.stringify({
          reply: 'Procesado en tu nodo Xavier.',
          toolCall: { action: 'demo_note_add', arguments: { text: 'Bloque postura' } },
        }),
    };

    const router = new CapabilityRouter({
      registry: reg,
      systemPromptBuilder: () => 'sys',
      webLlmClient: new MockWebLlmClient(),
      meshPort: mesh,
      deterministicHandler: async () => ({ handled: true, reply: 'fallback' }),
    });
    router.setMeshPort(mesh, true);

    const turn = await router.runIntent({ text: 'crea bloque' }, { notes: [] });
    expect(turn.tierUsed).toBe('tier0-mesh-offload');
    expect(turn.proposalId).toBeDefined();
  });

  it('unloads VRAM automatically when tab stays hidden past idleUnloadMs', async () => {
    vi.useFakeTimers();
    try {
      const sent: WorkerRequest[] = [];
      const fakeWorker: WorkerLike = {
        onmessage: null,
        onerror: null,
        terminate: vi.fn(),
        postMessage(msg) {
          sent.push(msg);
          if (msg.type === 'init') {
            this.onmessage?.({ data: { id: msg.id, type: 'ready', modelId: msg.modelId } as WorkerEvent });
          } else if (msg.type === 'unload') {
            this.onmessage?.({ data: { id: msg.id, type: 'unloaded' } as WorkerEvent });
          }
        },
      };

      let visState = 'visible';
      let visListener: (() => void) | null = null;
      const visSource: VisibilitySource = {
        get visibilityState() {
          return visState;
        },
        addEventListener(_t, fn) {
          visListener = fn;
        },
        removeEventListener() {
          visListener = null;
        },
      };

      const client = new WebLlmWorkerClient({
        workerFactory: () => fakeWorker,
        visibilitySource: visSource,
        idleUnloadMs: 5000,
      });

      await client.init('Qwen2.5-0.5B-Instruct-q4f16_1-MLC');
      expect(client.state).toBe('ready');

      visState = 'hidden';
      (visListener as (() => void) | null)?.();
      await vi.advanceTimersByTimeAsync(5500);

      expect(sent.some((m) => m.type === 'unload')).toBe(true);
      expect(client.state).toBe('unloaded');
      client.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
