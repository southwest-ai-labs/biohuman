<script lang="ts">
  import { onMount } from 'svelte';
  import type { AgentTurnResult, RuntimeTier } from '../../lib/agent-kit/runtime/types';
  import { VoiceNoteRecorder } from '../../lib/agent-kit/voice/stt';
  import { VoiceOutputController } from '../../lib/agent-kit/voice/tts';
  import { DEFAULT_VOICE_PREFERENCES, type VoicePreferences } from '../../lib/agent-kit/voice/types';
  import type { ParsedSetCommand } from '../../lib/biohuman-agent/deterministic-intent';
  import { loadVoicePreferences, saveVoicePreferences } from '../../lib/biohuman-agent/provider-config';
  import {
    QUICK_AGENT_CHIPS,
    WORKOUT_AGENT_CHIPS,
    tierBadgeLabel,
  } from '../../lib/biohuman-agent/ui-helpers';

  interface BrowserSpeechRecognition {
    lang: string;
    interimResults: boolean;
    maxAlternatives: number;
    onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    onerror: ((ev: { error?: string }) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
  }

  interface Props {
    mode?: 'home' | 'workout';
    compact?: boolean;
    activeTier?: RuntimeTier;
    loadedPresetId?: string | null;
    placeholder?: string;
    voiceConfig?: VoicePreferences;
    onTranscribeAudio?: (audio: Blob, language: string) => Promise<string>;
    onSubmitIntent: (text: string) => Promise<AgentTurnResult>;
    onParsedSet?: (parsed: ParsedSetCommand) => void;
    onProposalCreated?: (proposalId: string) => void;
  }

  let {
    mode = 'home',
    compact = false,
    activeTier = 'tier1-rules',
    loadedPresetId = null,
    placeholder,
    voiceConfig,
    onTranscribeAudio,
    onSubmitIntent,
    onParsedSet,
    onProposalCreated,
  }: Props = $props();

  let inputText = $state('');
  let busy = $state(false);
  let listening = $state(false);
  let recordingNote = $state(false);
  let speechSupported = $state(false);
  let recorderSupported = $state(false);
  let voicePrefs = $state<VoicePreferences>({ ...DEFAULT_VOICE_PREFERENCES });
  let lastReply = $state<string | null>(null);
  let lastError = $state<string | null>(null);
  let lastTierUsed = $state<RuntimeTier | null>(null);

  let recognition: BrowserSpeechRecognition | null = null;
  let noteRecorder: VoiceNoteRecorder | null = null;
  const tts = new VoiceOutputController();

  const chips = $derived(mode === 'workout' ? WORKOUT_AGENT_CHIPS : QUICK_AGENT_CHIPS);
  const badgeText = $derived(tierBadgeLabel(lastTierUsed ?? activeTier, loadedPresetId));
  const resolvedPlaceholder = $derived(
    placeholder ??
      (mode === 'workout'
        ? 'Dicta o escribe: "hice 8 reps RIR 2, descansa 90s"'
        : 'Pide un ajuste, busca ejercicios o pega un plan JSON...'),
  );

  $effect(() => {
    if (voiceConfig) {
      voicePrefs = { ...voiceConfig };
      tts.updatePreferences(voiceConfig);
    }
  });

  onMount(() => {
    const g = globalThis as unknown as Record<string, unknown>;
    const SpeechCtor = (g.SpeechRecognition ?? g.webkitSpeechRecognition) as
      | (new () => BrowserSpeechRecognition)
      | undefined;
    speechSupported = typeof SpeechCtor === 'function';

    noteRecorder = new VoiceNoteRecorder({
      byokTranscriber: onTranscribeAudio
        ? { transcribe: (blob, opts) => onTranscribeAudio(blob, opts?.language ?? 'es') }
        : null,
    });
    recorderSupported = noteRecorder.isSupported();

    if (!voiceConfig) {
      void loadVoicePreferences().then((loaded) => {
        voicePrefs = loaded;
        tts.updatePreferences(loaded);
      });
    }

    return () => {
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
      noteRecorder?.cancel();
      tts.stop();
    };
  });

  async function toggleTts() {
    const next: VoicePreferences = { ...voicePrefs, ttsEnabled: !voicePrefs.ttsEnabled };
    voicePrefs = next;
    tts.updatePreferences(next);
    await saveVoicePreferences(next);
  }

  async function toggleVoiceInput() {
    if (busy) return;
    lastError = null;

    // Real Voice Note recording via MediaRecorder when configured & supported
    if (voicePrefs.sttMode !== 'web-speech' && recorderSupported && noteRecorder) {
      if (recordingNote) {
        recordingNote = false;
        busy = true;
        try {
          const result = await noteRecorder.stopAndTranscribe(voicePrefs.sttMode);
          if (result.text) {
            inputText = result.text;
            busy = false;
            await submitText(result.text);
          } else {
            lastError = 'No se detectó voz en la nota grabada.';
          }
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
        } finally {
          busy = false;
        }
        return;
      }

      try {
        await noteRecorder.start();
        recordingNote = true;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'No se pudo acceder al micrófono.';
        recordingNote = false;
      }
      return;
    }

    // Fast 0 MB Web Speech API fallback
    if (!speechSupported) return;
    if (listening) {
      recognition?.stop();
      listening = false;
      return;
    }

    const g = globalThis as unknown as Record<string, unknown>;
    const SpeechCtor = (g.SpeechRecognition ?? g.webkitSpeechRecognition) as
      | (new () => BrowserSpeechRecognition)
      | undefined;
    if (!SpeechCtor) return;

    try {
      const rec = new SpeechCtor();
      rec.lang = voicePrefs.language || 'es-ES';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          inputText = transcript;
          void submitText(transcript);
        }
      };
      rec.onerror = () => {
        listening = false;
      };
      rec.onend = () => {
        listening = false;
      };
      recognition = rec;
      listening = true;
      rec.start();
    } catch {
      listening = false;
    }
  }

  async function submitText(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    busy = true;
    lastError = null;
    try {
      const res = await onSubmitIntent(text);
      lastReply = res.reply;
      lastTierUsed = res.tierUsed;
      inputText = '';

      if (res.proposalId) {
        onProposalCreated?.(res.proposalId);
      }
      const dataObj = res.data as { parsedSet?: ParsedSetCommand } | undefined;
      if (dataObj?.parsedSet) {
        onParsedSet?.(dataObj.parsedSet);
      }
      if (voicePrefs.ttsEnabled && res.reply) {
        void tts.speak(res.reply);
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      busy = false;
    }
  }

  function handleFormSubmit(ev: SubmitEvent) {
    ev.preventDefault();
    void submitText(inputText);
  }
</script>

<section
  class="bh-agent-bar"
  class:bh-agent-bar-compact={compact}
  aria-label="Barra de agente BioHuman"
  data-testid="agent-bar"
>
  <div class="bh-agent-bar-top">
    <span class="bh-tier-pill" data-testid="agent-tier-badge">{badgeText}</span>
    <button
      type="button"
      class="bh-voice-toggle"
      class:bh-voice-toggle-on={voicePrefs.ttsEnabled}
      aria-pressed={voicePrefs.ttsEnabled}
      title={voicePrefs.ttsEnabled ? 'Desactivar respuestas habladas' : 'Activar respuestas habladas'}
      onclick={() => void toggleTts()}
      data-testid="agent-tts-toggle"
    >
      {voicePrefs.ttsEnabled ? '🔊 Voz' : '🔇 Voz'}
    </button>
    <div class="bh-chips" role="list">
      {#each chips as chip}
        <button
          type="button"
          class="bh-chip"
          disabled={busy}
          onclick={() => void submitText(chip.prompt)}
        >
          {chip.label}
        </button>
      {/each}
    </div>
  </div>

  <form class="bh-agent-form" onsubmit={handleFormSubmit}>
    <label class="bh-sr-only" for="bh-agent-input">Instrucción para el agente</label>
    <input
      id="bh-agent-input"
      class="bh-agent-input"
      type="text"
      bind:value={inputText}
      placeholder={recordingNote ? 'Grabando nota de voz... pulsa ■ para enviar' : resolvedPlaceholder}
      disabled={busy || recordingNote}
      autocomplete="off"
    />
    {#if speechSupported || recorderSupported}
      <button
        type="button"
        class="bh-icon-btn"
        class:bh-icon-btn-active={listening || recordingNote}
        aria-label={listening || recordingNote ? 'Detener y enviar voz' : 'Grabar nota de voz o dictar'}
        aria-pressed={listening || recordingNote}
        disabled={busy}
        onclick={() => void toggleVoiceInput()}
        data-testid="agent-voice-btn"
      >
        {listening || recordingNote ? '■' : '🎙'}
      </button>
    {/if}
    <button
      type="submit"
      class="bh-send-btn"
      disabled={busy || recordingNote || inputText.trim().length === 0}
      data-testid="agent-bar-submit"
    >
      {busy ? '...' : 'Enviar'}
    </button>
  </form>

  {#if lastError}
    <p class="bh-agent-feedback bh-agent-error" role="alert">{lastError}</p>
  {:else if lastReply}
    <p class="bh-agent-feedback" role="status" data-testid="agent-bar-reply">{lastReply}</p>
  {/if}
</section>

<style>
  .bh-agent-bar {
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border-strong, var(--swal-border, #d6d3cd));
    border-radius: var(--swal-radius, 12px);
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    color: var(--swal-text, #1c1917);
  }
  .bh-agent-bar-compact {
    padding: 0.6rem;
  }
  .bh-agent-bar-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .bh-tier-pill {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    padding: 0.2rem 0.55rem;
    border-radius: 999px;
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
    white-space: nowrap;
  }
  .bh-voice-toggle {
    min-height: 30px;
    padding: 0.15rem 0.55rem;
    border-radius: 999px;
    border: 1px solid var(--swal-text-secondary, var(--swal-text-muted, #78716c));
    background: transparent;
    color: var(--swal-text, #1c1917);
    font-size: 0.74rem;
    font-weight: 600;
    cursor: pointer;
  }
  .bh-voice-toggle-on {
    background: rgba(22, 163, 74, 0.14);
    border-color: #16a34a;
  }
  .bh-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    min-width: 0;
  }
  .bh-chip {
    min-height: 32px;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    border: 1px solid var(--swal-border-strong, var(--swal-border, #d6d3cd));
    background: var(--swal-bg, #f7f5f0);
    color: var(--swal-text, #1c1917);
    font-size: 0.78rem;
    font-weight: 500;
    cursor: pointer;
  }
  .bh-agent-form {
    display: flex;
    gap: 0.45rem;
    align-items: stretch;
  }
  .bh-agent-input {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    padding: 0.55rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-border-strong, var(--swal-border, #d6d3cd));
    background: var(--swal-bg, #faf8f5);
    color: var(--swal-text, #1c1917);
    font-size: 0.95rem;
    font-family: inherit;
  }
  .bh-icon-btn {
    min-width: 44px;
    min-height: 44px;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-text-secondary, var(--swal-text-muted, #78716c));
    background: transparent;
    color: var(--swal-text, #1c1917);
    font-size: 1rem;
    cursor: pointer;
  }
  .bh-icon-btn-active {
    background: rgba(220, 38, 38, 0.14);
    border-color: #dc2626;
  }
  .bh-send-btn {
    min-height: 44px;
    padding: 0 0.95rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: none;
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
    font-weight: 600;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .bh-send-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .bh-agent-feedback {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.4;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-agent-error {
    color: #b91c1c;
  }
  :global(:root[data-theme='dark']) .bh-agent-error {
    color: #fca5a5;
  }
  .bh-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    border: 0;
  }
</style>
