# BioHuman — Fase 6: Conector OpenCode Go / BYOK (Tier 0.5) + GPU Lease (ADR-005) + Notas de Voz Bidireccionales (STT/TTS)

- **Paquete:** `biohuman-fase6-opencode-byok-voice-gpu-lease.zip`
- **Fecha:** 2026-12-18
- **Base esperada:** Tag `v0.2.0-agentic-stable` (`feat/biohuman-agentic-f5 @ 48b96d6`, 68/68 archivos · 877/877 tests PASS · 15/15 Playwright E2E PASS)
- **Dependencias nuevas obligatorias:** **0** (todo compila y pasa tests con 0 dependencias nuevas; `@huggingface/transformers` y `kokoro-js` son lazy/opt-in exclusivamente dentro de Web Workers dedicados, 0 KB en bundle inicial).

## Qué entrega esta Fase 6 (y prepara para F7–F8)

1. **ADRs y Roadmap F6–F8 (Diseño congelado):**
   - `docs/adr/ADR-005-byok-voice-and-gpu-lease.md`: Conector OpenAI-compatible (OpenCode Go / BYOK), notas de voz bidireccionales y exclusividad VRAM (`GpuLeaseManager`) en móviles.
   - `docs/adr/ADR-006-camera-biomechanics-and-vision-privacy.md`: Especificación congelada para Fase 7 (Cámara + MediaPipe Pose 3D + Keyframes + Blur facial local) y Fase 8 (Vision LLM -> `ProposalDiffCard` + Diario postural + Collage técnico PNG).
   - `.gitcore/features.delta.f6.json`: Añade `FEAT-051`..`FEAT-056` al ledger (56 features totales) y marca `FEAT-051..053` tras pruebas en verde.
2. **GPU Lease Manager (`src/lib/agent-kit/runtime/gpu-lease.ts`):**
   - Arbitraje exclusivo de VRAM entre `webllm`, `whisper`, `kokoro` y `mediapipe`.
   - Antes de que Cámara/MediaPipe (F7) o Whisper/Kokoro (F6) tomen la GPU en un teléfono, descarga limpiamente el titular anterior (p. ej. `webllm.unload()`) evitando OOM y `device-lost`.
3. **Conector OpenCode Go / BYOK (`src/lib/agent-kit/runtime/providers/openai-compatible.ts` + Tier 0.5 en `CapabilityRouter`):**
   - Compatible con **OpenCode Go** (`https://opencode.ai/inference/custom/<connection_id>`), **Ollama/Xavier local**, **OpenAI**, **Gemini OpenAI-compat** y cualquier gateway OpenAI-compatible.
   - **Enrutamiento inteligente por tarea:** comandos cortos de entrenamiento (`8 reps RIR 2, descansa 90s`) siguen resolviéndose en **Tier 1 determinista (0 ms, 0 tokens)**; consultas abiertas/ajustes usan **Tier 0.5 (BYOK)** cuando está configurado y degradan automáticamente a **WebGPU local** o **Tier 1** si no hay red o falla el endpoint.
   - Incluye soporte nativo de mensajes multimodales (`image_url`) y transcripción de audio (`/audio/transcriptions`) listos para F6 y F8.
   - Incluye micro-proxy CORS opcional y stateless (`workers/mcp/byok-proxy.ts`) con lista blanca estricta de hosts (anti-SSRF) y cero almacenamiento de claves o payloads.
4. **Notas de Voz Bidireccionales (`src/lib/agent-kit/voice/` + `<AgentBar/>` + `<ProviderVoicePanel/>`):**
   - **Entrada (STT):** Modo instantáneo 0 MB (`SpeechRecognition`) + Modo Nota de Voz real (`MediaRecorder` Opus/WebM → transcripción vía proveedor BYOK o `whisper.worker.ts` local opt-in en WebGPU/WASM).
   - **Salida (TTS):** `window.speechSynthesis` (0 MB, selección de voz ES/EN) + `kokoro.worker.ts` local opt-in (~86 MB), con **cooldown/debounce** y cancelación inmediata para coaching manos libres en `/entrenar`.
   - **`ProviderVoicePanel.svelte`** integrado en `/agente` y **`AgentBar.svelte`** actualizado con Push-to-Talk + toggle **🔊 Voz**.
