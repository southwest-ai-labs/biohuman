# BioHuman — Fase 3: Motor de IA Local en GPU (`CapabilityRouter` + WebGPU/WebLLM Worker estilo Shelf)

- **Paquete:** `biohuman-fase3-webgpu-runtime.zip`
- **Fecha:** 2026-12-18
- **Base esperada:** `feat/biohuman-agentic-f2` (`2dbaebe`, 63 archivos / 863 tests PASS)
- **Alcance de Fase 3:** Construir la capa `src/lib/agent-kit/runtime/` (100% portable a Shelf, Fize, Gara-G y WorldExams) y conectarla con BioHuman (`src/lib/biohuman-agent/deterministic-intent.ts` y `runtime.ts`) + soporte de Worker ESM en `astro.config.mjs` + suite completa de tests sin `@types/node`.

## Qué entrega esta Fase 3

1. **`CapabilityRouter` de 4 niveles (ADR-002):**
   - **Tier 3 (`tier3-webgpu-full`):** WebGPU desktop / gama alta (`Qwen2.5-1.5B` o `3B` `q4f16_1`) para generación y tool calling multi-paso.
   - **Tier 2 (`tier2-webgpu-mobile`):** WebGPU móvil ligero (`Qwen2.5-0.5B` o `Llama-3.2-1B` `q4f16_1`) optimizado para *intent routing* y tool calling acotado sin OOM.
   - **Tier 1 (`tier1-builtin-ai` / `tier1-rules`):** Default inmediato al abrir la PWA (0 MB de descarga, < 200 ms, 100% offline). Integra Prompt API del navegador si existe + motor determinista local siempre disponible.
   - **Tier 0 (`tier0-mesh-offload`):** Puerto limpio `MeshOffloadPort` listo para delegar inferencia a tu PC o nodo **Xavier** vía Edge Mesh cifrado (`swal-env/1`).
2. **Aislamiento WebGPU estilo Shelf (`webllm.worker.ts` + `webllm-client.ts`):**
   - Cero descarga silenciosa: el Worker solo se instancia y descarga pesos cuando el usuario pulsa **Activar IA local en GPU** (`enableLocalGpu()`).
   - Liberación automática de VRAM al ocultar la pestaña (`visibilitychange` tras 120 s configurable).
   - Recuperación limpia ante `device-lost` / OOM con degradación automática a Tier 1 sin perder la sesión activa.
   - Progreso en vivo, cancelación de descarga (`cancelDownload()`) y limpieza de caché (`purgeLocalModelCache()`).
   - 1 ronda automática de auto-reparación si el modelo local produce parámetros inválidos contra `ActionRegistry`.
3. **Motor determinista BioHuman Tier 1 (`deterministic-intent.ts`):**
   - Funciona desde el segundo 0 sin GPU y sin red: análisis semanal (`history.summary` + `ruleAdvice`), búsqueda de ejercicios en español/inglés (`espalda`, `calistenia`, `barra`, `cuello`, etc.), ajuste rápido de rutina a N minutos generando propuesta aprobable con diff + `Undo`, parser de dictado de series (*"hice 8 reps con 10 kg rir 2, descansa 90s"*) e importación automática si pegas un JSON `biohuman/agent-plan-v1`.
4. **Cero `@types/node` y frontera `@swal/agent-kit` estricta:**
   - Todos los archivos en `src/` usan exclusivamente Web APIs / ES estándar e `import.meta.glob`, pasando `tsc --noEmit` con 0 errores.
