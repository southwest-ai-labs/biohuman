// BioHuman — Local-only persistence for OpenCode Go / BYOK provider & Voice preferences
import {
  DEFAULT_BYOK_CONFIG,
  type ByokProviderConfig,
} from '../agent-kit/runtime/providers/types';
import {
  DEFAULT_VOICE_PREFERENCES,
  type VoicePreferences,
} from '../agent-kit/voice/types';
import { getMeta, setMeta } from '../store/repo';

const META_PROVIDER = 'agent-provider-config' as const;
const META_VOICE = 'agent-voice-config' as const;

export async function loadByokProviderConfig(): Promise<ByokProviderConfig> {
  try {
    const saved = (await getMeta(META_PROVIDER as any)) as Partial<ByokProviderConfig> | undefined;
    if (!saved || typeof saved !== 'object') {
      return { ...DEFAULT_BYOK_CONFIG };
    }
    return {
      ...DEFAULT_BYOK_CONFIG,
      ...saved,
      enabled: Boolean(saved.enabled),
      apiKey: typeof saved.apiKey === 'string' ? saved.apiKey : '',
      baseUrl: typeof saved.baseUrl === 'string' ? saved.baseUrl : DEFAULT_BYOK_CONFIG.baseUrl,
      textModel: typeof saved.textModel === 'string' ? saved.textModel : DEFAULT_BYOK_CONFIG.textModel,
      visionModel: typeof saved.visionModel === 'string' ? saved.visionModel : DEFAULT_BYOK_CONFIG.visionModel,
      audioModel: typeof saved.audioModel === 'string' ? saved.audioModel : DEFAULT_BYOK_CONFIG.audioModel,
      corsProxyUrl: typeof saved.corsProxyUrl === 'string' ? saved.corsProxyUrl : '',
      preferDeterministicFastCommands:
        saved.preferDeterministicFastCommands !== undefined
          ? Boolean(saved.preferDeterministicFastCommands)
          : true,
    };
  } catch {
    return { ...DEFAULT_BYOK_CONFIG };
  }
}

export async function saveByokProviderConfig(cfg: ByokProviderConfig): Promise<void> {
  await setMeta(META_PROVIDER as any, cfg as any);
}

export async function clearByokCredentials(): Promise<ByokProviderConfig> {
  const clean: ByokProviderConfig = {
    ...DEFAULT_BYOK_CONFIG,
    enabled: false,
    apiKey: '',
  };
  await saveByokProviderConfig(clean);
  return clean;
}

export async function loadVoicePreferences(): Promise<VoicePreferences> {
  try {
    const saved = (await getMeta(META_VOICE as any)) as Partial<VoicePreferences> | undefined;
    if (!saved || typeof saved !== 'object') {
      return { ...DEFAULT_VOICE_PREFERENCES };
    }
    return {
      ...DEFAULT_VOICE_PREFERENCES,
      ...saved,
      ttsEnabled: Boolean(saved.ttsEnabled),
      ttsRate:
        typeof saved.ttsRate === 'number' && saved.ttsRate >= 0.7 && saved.ttsRate <= 1.6
          ? saved.ttsRate
          : DEFAULT_VOICE_PREFERENCES.ttsRate,
      cooldownMs:
        typeof saved.cooldownMs === 'number' && saved.cooldownMs >= 0 && saved.cooldownMs <= 15000
          ? saved.cooldownMs
          : DEFAULT_VOICE_PREFERENCES.cooldownMs,
    };
  } catch {
    return { ...DEFAULT_VOICE_PREFERENCES };
  }
}

export async function saveVoicePreferences(prefs: VoicePreferences): Promise<void> {
  await setMeta(META_VOICE as any, prefs as any);
}

/**
 * Heuristic for BioHuman fast commands that should execute in Tier 1 deterministic (0 ms, 0 tokens).
 */
export function isBiohumanFastDeterministicCommand(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (t.includes('biohuman/agent-plan-v1') && (t.startsWith('{') || t.startsWith('```'))) {
    return true;
  }
  if (/\b(hice|serie|anota|registra|rir|reps?|repeticiones?|descans[ao])\b/i.test(t) && /\d/.test(t)) {
    return true;
  }
  if (/^(analiza mi semana|resumen semanal|como voy|cómo voy)$/i.test(t)) {
    return true;
  }
  return false;
}
