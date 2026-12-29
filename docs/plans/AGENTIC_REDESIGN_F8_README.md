# BioHuman — Fase 8 (Cierre de Ola F6–F8): Pipeline Vision LLM → `ProposalDiffCard` + Collage Técnico PNG + Diario Postural Local Cifrado

- **Paquete:** `biohuman-fase8-vision-coach-posture-diary.zip`
- **Fecha:** 2026-12-18
- **Base esperada:** `feat/biohuman-agentic-f7` (tras integrar Fase 7 `biohuman-fase7-camera-mediapipe-keyframes.zip`)
- **Dependencias nuevas obligatorias:** **0** (cero librerías nuevas, cero `@types/node` en `src/`, `wrangler.toml` raíz sigue con 0 bindings).

## Qué entrega esta Fase 8 (`FEAT-055` y `FEAT-056`)

1. **Pipeline Vision LLM portable con 3 niveles de privacidad (`src/lib/agent-kit/vision/vision-coach.ts`):**
   - Construye mensajes multimodales (`ChatMessage[]`) respetando estrictamente el nivel elegido en pantalla:
     - **Nivel 0 (`metrics-svg-only`):** Envía **0 imágenes / 0 píxeles** (solo tabla de ángulos 3D y señales motoras).
     - **Nivel 1 (`face-blurred`):** Envía únicamente `blurredDataUrl` (rostro pixelado localmente en `<canvas>`).
     - **Nivel 2 (`full-overlay`):** Envía `fullOverlayDataUrl` con ángulos superpuestos.
   - Si el usuario tiene conectado **OpenCode Go / BYOK** con modelo Vision, consulta el proveedor; si está offline o sin suscripción, degrada de forma determinista a `buildOfflineVisionCoachReport()` usando las métricas 3D locales (siempre 100% útil sin red).
   - Valida toda salida con `assertSafeJsonTree()` rechazando cualquier campo clínico/médico.
2. **Exportador de Collage Técnico PNG en 1 clic (`src/lib/agent-kit/vision/collage-exporter.ts`):**
   - `renderTechnicalCollagePng()` (en `<canvas>` local) y `renderTechnicalCollageSvg()` (puro/portable): combina los 3–4 keyframes respetando el nivel de privacidad seleccionado + tabla de ángulos 3D + fecha + sello de privacidad en un solo archivo descargable.
   - `buildExternalVisionPrompt()`: genera el prompt técnico no médico + tabla de ángulos lista para pegar junto al collage en Gemini, Claude, ChatGPT o Xavier.
3. **Propuesta accionable directa en `ProposalDiffCard` (`src/lib/biohuman-agent/posture-coach.ts`):**
   - Convierte los hallazgos motores (inclinación cervical, desnivel de hombros, alineación torácica) o la propuesta estructurada del Vision LLM en un plan válido **`biohuman/agent-plan-v1`** y lo encola vía `ActionRegistry.invoke('biohuman.plan.propose', ...)`.
   - El usuario revisa el diff inline en `/postura`, aprueba con **Aplicar cambios** o revierte con **Deshacer** (`Undo`).
4. **Diario Postural Local Cifrado (`FEAT-056` — `posture-diary.ts` + `posture-diary-store.ts` + `PostureDiaryPanel.svelte`):**
   - Guarda snapshots de ángulos 3D (y opcionalmente miniatura con rostro difuminado) en `biohuman-v1` bajo la clave `HEALTH_META` `'posture-diary'` → **incluido automáticamente en tus respaldos cifrados `@swal/vault`** y **bloqueado en `e2ee-boundary.ts`** para que nunca salga a MCP cloud.
   - Calcula comparativa objetiva antes/después (`computePostureTrend`: línea base vs. última toma, deltas en grados y tendencia).
5. **E2E Playwright (`tests/e2e/posture-coach-diary.spec.ts`):**
   - Verifica el ciclo completo en móvil (`390x844`, 0 overflow) y desktop (`1440x900`): captura demo → análisis Vision Coach → aprobar rutina correctiva en `ProposalDiffCard` → persistencia en `/rutinas` → guardar snapshot en Diario Postural → recarga persistente → exportar collage/prompt.
