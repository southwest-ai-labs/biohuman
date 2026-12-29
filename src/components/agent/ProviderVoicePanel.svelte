<script lang="ts">
  import { onMount } from 'svelte';
  import { OpenAiCompatibleProvider, validateProviderBaseUrl } from '../../lib/agent-kit/runtime/providers/openai-compatible';
  import {
    BYOK_PROVIDER_PRESETS,
    DEFAULT_BYOK_CONFIG,
    type ByokPresetId,
    type ByokProviderConfig,
  } from '../../lib/agent-kit/runtime/providers/types';
  import { VoiceOutputController } from '../../lib/agent-kit/voice/tts';
  import { DEFAULT_VOICE_PREFERENCES, type VoicePreferences } from '../../lib/agent-kit/voice/types';
  import {
    clearByokCredentials,
    loadByokProviderConfig,
    loadVoicePreferences,
    saveByokProviderConfig,
    saveVoicePreferences,
  } from '../../lib/biohuman-agent/provider-config';

  interface Props {
    onConfigChanged?: (cfg: ByokProviderConfig, voice: VoicePreferences) => void | Promise<void>;
  }

  let { onConfigChanged }: Props = $props();

  let cfg = $state<ByokProviderConfig>({ ...DEFAULT_BYOK_CONFIG });
  let voice = $state<VoicePreferences>({ ...DEFAULT_VOICE_PREFERENCES });
  let showKey = $state(false);
  let testing = $state(false);
  let notice = $state<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);

  const tts = new VoiceOutputController();

  onMount(async () => {
    const [loadedCfg, loadedVoice] = await Promise.all([
      loadByokProviderConfig(),
      loadVoicePreferences(),
    ]);
    cfg = loadedCfg;
    voice = loadedVoice;
    tts.updatePreferences(loadedVoice);
  });

  function selectPreset(presetId: ByokPresetId) {
    const preset = BYOK_PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    cfg = {
      ...cfg,
      presetId: preset.id,
      label: preset.label.split(' (')[0],
      baseUrl: preset.defaultBaseUrl,
      textModel: preset.defaultTextModel,
      visionModel: preset.defaultVisionModel,
      audioModel: preset.defaultAudioModel,
    };
  }

  async function saveAll() {
    if (cfg.enabled) {
      const check = validateProviderBaseUrl(cfg.baseUrl);
      if (!check.ok) {
        notice = { tone: 'error', text: check.reason ?? 'Revisa la URL del proveedor.' };
        return;
      }
    }
    await Promise.all([saveByokProviderConfig(cfg), saveVoicePreferences(voice)]);
    tts.updatePreferences(voice);
    await onConfigChanged?.(cfg, voice);
    notice = {
      tone: 'ok',
      text: 'Configuración de proveedor BYOK y voz guardada localmente (nunca se sube a MCP ni backups públicos).',
    };
  }

  async function testByokConnection() {
    testing = true;
    notice = null;
    try {
      const provider = new OpenAiCompatibleProvider({ ...cfg, enabled: true });
      const res = await provider.testConnection();
      notice = {
        tone: res.ok ? 'ok' : 'error',
        text: `${res.message}${res.latencyMs ? ` (${res.latencyMs} ms)` : ''}`,
      };
    } finally {
      testing = false;
    }
  }

  async function wipeCredentials() {
    cfg = await clearByokCredentials();
    await onConfigChanged?.(cfg, voice);
    notice = { tone: 'info', text: 'Credenciales BYOK eliminadas del dispositivo.' };
  }

  async function testVoiceOutput() {
    tts.updatePreferences(voice);
    const res = await tts.speak(
      'Coach de voz activo. Escápulas abajo, cuello neutro y respiración constante.',
      { priority: 'immediate', bypassEnabled: true },
    );
    notice = res.spoken
      ? { tone: 'ok', text: 'Reproduciendo prueba de voz.' }
      : { tone: 'error', text: `No se pudo reproducir voz (${res.reason ?? 'no soportado'}).` };
  }
</script>

<section class="bh-card" aria-labelledby="sec-byok-voice-title" data-testid="provider-voice-panel">
  <div class="bh-head">
    <div>
      <h2 id="sec-byok-voice-title">Conector OpenCode Go / BYOK y Voz Bidireccional</h2>
      <p class="bh-muted">
        Conecta tu propia suscripción (OpenCode Go, Ollama/Xavier local, Gemini u OpenAI) y configura notas de voz y coaching hablado. Tus tokens viven solo en este dispositivo.
      </p>
    </div>
    <span class="bh-pill">{cfg.enabled ? `BYOK · ${cfg.label}` : 'Solo Local'}</span>
  </div>

  {#if notice}
    <p class={`bh-notice bh-notice-${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
      {notice.text}
    </p>
  {/if}

  <div class="bh-grid">
    <label class="bh-check">
      <input type="checkbox" bind:checked={cfg.enabled} data-testid="byok-enable-toggle" />
      <span><strong>Activar proveedor OpenCode Go / BYOK</strong> (Tier 0.5 antes de WebGPU)</span>
    </label>

    <div class="bh-field">
      <label for="bh-byok-preset">Proveedor</label>
      <select
        id="bh-byok-preset"
        class="bh-input"
        value={cfg.presetId}
        onchange={(e) => selectPreset((e.currentTarget as HTMLSelectElement).value as ByokPresetId)}
      >
        {#each BYOK_PROVIDER_PRESETS as p}
          <option value={p.id}>{p.label}</option>
        {/each}
      </select>
    </div>

    <div class="bh-field">
      <label for="bh-byok-url">Endpoint Base URL (OpenAI-compatible)</label>
      <input
        id="bh-byok-url"
        class="bh-input bh-mono"
        type="url"
        bind:value={cfg.baseUrl}
        placeholder="https://opencode.ai/inference/custom/<connection_id>/v1"
        data-testid="byok-url-input"
      />
    </div>

    <div class="bh-field">
      <label for="bh-byok-key">Bearer Token / API Key (solo local)</label>
      <div class="bh-key-row">
        <input
          id="bh-byok-key"
          class="bh-input bh-mono"
          type={showKey ? 'text' : 'password'}
          bind:value={cfg.apiKey}
          placeholder="oc_... / sk-..."
          autocomplete="off"
        />
        <button type="button" class="bh-btn bh-btn-ghost bh-btn-sm" onclick={() => (showKey = !showKey)}>
          {showKey ? 'Ocultar' : 'Ver'}
        </button>
      </div>
    </div>

    <div class="bh-two-col">
      <div class="bh-field">
        <label for="bh-byok-text-model">Modelo texto / rutinas</label>
        <input id="bh-byok-text-model" class="bh-input bh-mono" type="text" bind:value={cfg.textModel} />
      </div>
      <div class="bh-field">
        <label for="bh-byok-vision-model">Modelo visión (F8 cámara)</label>
        <input id="bh-byok-vision-model" class="bh-input bh-mono" type="text" bind:value={cfg.visionModel} />
      </div>
    </div>

    <label class="bh-check">
      <input type="checkbox" bind:checked={cfg.preferDeterministicFastCommands} />
      <span>Comandos rápidos de entrenamiento (ej. "8 reps RIR 2") en Tier 1 local (0 ms, 0 tokens)</span>
    </label>
  </div>

  <hr class="bh-sep" />

  <div class="bh-grid">
    <h3 class="bh-h3">Notas de Voz (STT) y Coach Hablado (TTS)</h3>

    <div class="bh-two-col">
      <div class="bh-field">
        <label for="bh-stt-mode">Modo de entrada de voz</label>
        <select id="bh-stt-mode" class="bh-input" bind:value={voice.sttMode}>
          <option value="web-speech">Rápido Web Speech (0 MB)</option>
          <option value="voice-note-byok">Nota de Voz real (MediaRecorder → BYOK)</option>
          <option value="voice-note-whisper-local">Nota de Voz offline (Whisper Worker opt-in)</option>
        </select>
      </div>

      <div class="bh-field">
        <label for="bh-tts-mode">Motor de voz hablada</label>
        <select id="bh-tts-mode" class="bh-input" bind:value={voice.ttsMode}>
          <option value="speech-synthesis">Voz del navegador (0 MB)</option>
          <option value="kokoro-local">Kokoro-82M WebGPU local (opt-in)</option>
        </select>
      </div>
    </div>

    <label class="bh-check">
      <input type="checkbox" bind:checked={voice.ttsEnabled} data-testid="voice-tts-toggle" />
      <span><strong>Responder con voz</strong> (dicta confirmaciones de serie, descansos y recordatorios técnicos)</span>
    </label>

    <div class="bh-field">
      <label for="bh-tts-cooldown">Enfriamiento entre avisos de voz: {Math.round(voice.cooldownMs / 100) / 10}s</label>
      <input id="bh-tts-cooldown" type="range" min="0" max="8000" step="500" bind:value={voice.cooldownMs} />
    </div>
  </div>

  <div class="bh-actions">
    <button type="button" class="bh-btn bh-btn-primary" onclick={() => void saveAll()} data-testid="save-byok-voice-btn">
      Guardar configuración
    </button>
    <button type="button" class="bh-btn bh-btn-ghost" disabled={testing} onclick={() => void testByokConnection()}>
      {testing ? 'Probando...' : 'Probar conexión BYOK'}
    </button>
    <button type="button" class="bh-btn bh-btn-ghost" onclick={() => void testVoiceOutput()}>
      Probar voz
    </button>
    {#if cfg.apiKey}
      <button type="button" class="bh-btn bh-btn-ghost" onclick={() => void wipeCredentials()}>
        Borrar clave
      </button>
    {/if}
  </div>
</section>

<style>
  .bh-card {
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius, 12px);
    padding: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    color: var(--swal-text, #1c1917);
  }
  .bh-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5rem;
  }
  .bh-card h2 {
    margin: 0 0 0.25rem;
    font-size: 1.08rem;
  }
  .bh-h3 {
    margin: 0;
    font-size: 0.96rem;
  }
  .bh-muted {
    margin: 0;
    font-size: 0.86rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-pill {
    font-size: 0.76rem;
    font-weight: 700;
    padding: 0.25rem 0.65rem;
    border-radius: 999px;
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border-strong, #d6d3cd);
  }
  .bh-grid {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }
  .bh-two-col {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 0.65rem;
  }
  .bh-field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.85rem;
  }
  .bh-field label {
    font-weight: 600;
  }
  .bh-input {
    min-height: 42px;
    padding: 0.45rem 0.7rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-border-strong, var(--swal-border, #d6d3cd));
    background: var(--swal-bg, #faf8f5);
    color: var(--swal-text, #1c1917);
    font-size: 0.88rem;
    width: 100%;
    box-sizing: border-box;
  }
  .bh-mono {
    font-family: var(--swal-font-mono, monospace);
    font-size: 0.82rem;
  }
  .bh-key-row {
    display: flex;
    gap: 0.45rem;
    align-items: center;
  }
  .bh-check {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    font-size: 0.86rem;
    cursor: pointer;
  }
  .bh-sep {
    border: 0;
    border-top: 1px solid var(--swal-border, #d6d3cd);
    margin: 0.15rem 0;
  }
  .bh-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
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
    min-height: 40px;
    padding: 0.35rem 0.7rem;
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
  .bh-notice {
    margin: 0;
    padding: 0.6rem 0.8rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-size: 0.85rem;
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-notice-ok {
    background: rgba(22, 163, 74, 0.12);
    border-color: #16a34a;
  }
  .bh-notice-error {
    background: rgba(220, 38, 38, 0.12);
    border-color: #dc2626;
  }
  .bh-notice-info {
    background: var(--swal-bg, #f7f5f0);
  }
</style>
