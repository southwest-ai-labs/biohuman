# ADR-005: Conector BYOK / OpenCode Go (Tier 0.5), Notas de Voz Bidireccionales y GPU Lease Exclusivo

- **Estado:** Aceptado (Fase 6 — 2026-12-18)
- **Ámbito:** BioHuman → Portable vía `@swal/agent-kit` (Shelf, Fize, Gara-G, WorldExams)

## Contexto

Con F1–F5 cerradas (`v0.2.0-agentic-stable`), BioHuman opera 100% offline con `ActionRegistry`, `CapabilityRouter` (Tiers 0–3) y servidor MCP aislado. Ahora necesitamos:
1. Permitir que el usuario conecte su propia suscripción activa (**OpenCode Go** vía gateway OpenAI-compatible o cualquier proveedor BYOK/Ollama) sin introducir facturación ni intermediación en BioHuman.
2. Habilitar **notas de voz bidireccionales** (enviar voz con Push-to-Talk y recibir coaching hablado) para entrenar manos libres.
3. Evitar el conflicto de VRAM en teléfonos cuando coexisten múltiples runtimes GPU (`WebLLM`, `Whisper WebGPU`, `Kokoro TTS` y `MediaPipe Pose` en F7).

## Decisión

### 1. Tier 0.5 — Conector BYOK OpenAI-Compatible (`@swal/agent-kit/runtime/providers`)
- Se añade un proveedor genérico OpenAI-compatible (`POST /chat/completions` con soporte de texto + imágenes `image_url`, y `POST /audio/transcriptions` para notas de voz).
- Presets incluidos: **OpenCode Go** (`https://opencode.ai/inference/custom/<connection_id>`), **Ollama / Xavier LAN**, **OpenAI**, **Gemini OpenAI-compat** y **Custom**.
- **Enrutamiento por costo/latencia:**
  - Comandos cortos y estructurados de entrenamiento (*"hice 8 reps RIR 2, descansa 90s"*, *"analiza mi semana"*) se interceptan en el **fast-path Tier 1 determinista** (0 ms, 0 tokens).
  - Razonamiento abierto, ajuste complejo de rutinas y análisis multimodal (F8) usan **Tier 0.5 (BYOK)** cuando el usuario lo configura, degradando automáticamente a **Tier 2/3 WebGPU** o **Tier 1** ante falta de red o error HTTP.
- **Seguridad de credenciales:** El token Bearer del usuario vive exclusivamente en IndexedDB local (`agent-provider-config`), excluido de `buildSafeAgentContext()`, de `AuditEntry`, de `filterScopedMcpPayload()` y de cualquier sincronización cloud.

### 2. GPU Lease Exclusivo (`GpuLeaseManager`)
- Solo **un consumidor GPU pesado** (`webllm` | `whisper` | `kokoro` | `mediapipe`) puede mantener recursos activos simultáneamente en un dispositivo móvil.
- Cada consumidor registra un `release()` asíncrono. Al solicitar un lease (`acquire(holder)`), el gestor invoca `release()` del titular previo (p. ej. descarga WebLLM antes de abrir Cámara/MediaPipe o Whisper) y solo después cede el turno.

### 3. Notas de Voz Bidireccionales (`@swal/agent-kit/voice`)
- **STT (Entrada):**
  - *Rápido (0 MB):* Web Speech API (`SpeechRecognition`).
  - *Nota de Voz (`MediaRecorder` Opus/WebM):* Graba audio real y lo transcribe vía endpoint BYOK (`/audio/transcriptions`) o vía `whisper.worker.ts` (lazy `@huggingface/transformers`, opt-in explícito).
- **TTS (Salida):**
  - *Rápido (0 MB):* `window.speechSynthesis` con selección automática de voz en español, cancelación al hablar nuevo turno y **cooldown/debounce** (por defecto 2.5 s) para evitar saturar al usuario entre series.
  - *Neural local (opt-in):* `kokoro.worker.ts` (lazy `kokoro-js`, protegido por `GpuLeaseManager`).

## Consecuencias
- **Positivas:** Cero facturación en la app, 0 KB extra en el arranque inicial, experiencia manos libres real en el gimnasio/parque y prevención determinista de OOM en móviles al entrar a Fase 7.
- **Compromisos:** Si un endpoint externo bloquea CORS en navegador, el usuario puede usar el micro-proxy stateless opcional (`workers/mcp/byok-proxy.ts`) con lista blanca estricta de dominios.
