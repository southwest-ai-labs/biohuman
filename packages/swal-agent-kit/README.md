# @swal/agent-kit

Kit agéntico portable (cero dependencias obligatorias, licencia Apache-2.0) nacido en **BioHuman** y diseñado para todas las aplicaciones local-first del ecosistema SWAL (**Shelf, Fize, Gara-G, WorldExams**).

## Módulos incluidos

- `@swal/agent-kit/registry`: `ActionRegistry` Tool-First con JSON Schema estricto, cola de propuestas aprobables, `UndoReceipt` y `AuditEntry`.
- `@swal/agent-kit/runtime`: `CapabilityRouter` de 5 tiers (Xavier/Mesh -> BYOK/OpenCode Go -> WebGPU Full/Móvil -> Built-in/Reglas), `GpuLeaseManager` (ADR-005) y Worker WebLLM aislado.
- `@swal/agent-kit/providers`: Conector OpenAI-compatible (OpenCode Go, Ollama/Xavier LAN, Gemini, OpenAI) con soporte texto, visión multimodal y STT.
- `@swal/agent-kit/voice`: Notas de voz bidireccionales (`VoiceNoteRecorder` + `VoiceOutputController` con cooldown + Workers lazy Whisper/Kokoro).
- `@swal/agent-kit/vision`: Biomecánica 3D invariante a distancia, máquina de 4 keyframes automáticos, guía postural por voz, blur facial local en `<canvas>`, esqueleto SVG anónimo y cargador lazy MediaPipe coordinado con `GpuLeaseManager`.
- `@swal/agent-kit/auth` y `@swal/agent-kit/mcp`: WebCrypto PKCE `S256`, frontera E2EE y `PortableMcpServer` Streamable HTTP multi-conexión fail-closed.
