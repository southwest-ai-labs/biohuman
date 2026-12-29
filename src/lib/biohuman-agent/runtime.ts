// BioHuman — Factory wiring ActionRegistry + CapabilityRouter (Tiers 0-3 + 0.5 BYOK) + GpuLease
import { CapabilityRouter } from '../agent-kit/runtime/capability-router';
import { GpuLeaseManager } from '../agent-kit/runtime/gpu-lease';
import { OpenAiCompatibleProvider } from '../agent-kit/runtime/providers/openai-compatible';
import type { ByokProviderConfig, ByokProviderPort } from '../agent-kit/runtime/providers/types';
import type {
  MeshOffloadPort,
  RuntimeProbeEnv,
  WebLlmClientPort,
} from '../agent-kit/runtime/types';
import type { AgentKitStoragePort } from '../agent-kit/types';
import { createBiohumanRegistry } from './actions';
import { createBiohumanDeterministicHandler } from './deterministic-intent';
import { isBiohumanFastDeterministicCommand, loadByokProviderConfig } from './provider-config';
import { createBiohumanAgentStorage, createBiohumanDomainPort } from './store-adapter';
import type { BiohumanDomainPort } from './types';

export function buildBiohumanLocalSystemPrompt(toolsJson: string): string {
  return [
    'Eres el co-piloto de BioHuman (entrenamiento de fuerza, calistenia, movilidad y técnica motora).',
    'Reglas estrictas:',
    '1. Nunca solicites ni generes diagnósticos médicos, medicación ni tratamientos clínicos.',
    '2. Responde SIEMPRE en JSON válido con el formato {"reply":"respuesta breve en español","toolCall":{"action":"<mcpName>","arguments":{...}}} (omite toolCall si solo respondes texto).',
    '3. Usa únicamente los slugs oficiales wg:* del catálogo o declara custom:<slug> válidos.',
    '4. Herramientas disponibles:',
    toolsJson,
  ].join('\n');
}

export interface CreateBiohumanRuntimeOptions {
  storage?: AgentKitStoragePort;
  domainPort?: BiohumanDomainPort;
  webLlmClient?: WebLlmClientPort;
  meshPort?: MeshOffloadPort | null;
  byokProvider?: ByokProviderPort | null;
  gpuLease?: GpuLeaseManager;
  probeEnv?: RuntimeProbeEnv;
}

export function createBiohumanAgentRuntime(opts: CreateBiohumanRuntimeOptions = {}) {
  const storage = opts.storage ?? createBiohumanAgentStorage();
  const domainPort = opts.domainPort ?? createBiohumanDomainPort();
  const registry = createBiohumanRegistry(storage);
  const gpuLease = opts.gpuLease ?? new GpuLeaseManager();

  const router = new CapabilityRouter<BiohumanDomainPort>({
    registry,
    systemPromptBuilder: buildBiohumanLocalSystemPrompt,
    deterministicHandler: createBiohumanDeterministicHandler(),
    isFastDeterministicCommand: isBiohumanFastDeterministicCommand,
    webLlmClient: opts.webLlmClient,
    meshPort: opts.meshPort,
    byokProvider: opts.byokProvider,
    gpuLease,
    probeEnv: opts.probeEnv,
    maxRepairRounds: 1,
  });

  function applyByokConfig(cfg: ByokProviderConfig): ByokProviderPort | null {
    if (!cfg.enabled) {
      router.setByokProvider(null);
      return null;
    }
    const provider = new OpenAiCompatibleProvider(cfg);
    router.setByokProvider(provider.isConfigured() ? provider : null);
    return provider;
  }

  async function hydrateByokFromStore(): Promise<ByokProviderPort | null> {
    const cfg = await loadByokProviderConfig();
    return applyByokConfig(cfg);
  }

  return {
    registry,
    router,
    domainPort,
    gpuLease,
    applyByokConfig,
    hydrateByokFromStore,
    runIntent: (
      text: string,
      preferredTier?: Parameters<CapabilityRouter<BiohumanDomainPort>['runIntent']>[0]['preferredTier'],
    ) => router.runIntent({ text, preferredTier }, domainPort),
  };
}
