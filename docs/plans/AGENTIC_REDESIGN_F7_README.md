# BioHuman — Fase 7: Laboratorio de Cámara + MediaPipe Pose 3D (`worldLandmarks`) + Keyframes Automáticos + Blur Facial Local

- **Paquete:** `biohuman-fase7-camera-mediapipe-keyframes.zip`
- **Fecha:** 2026-12-18
- **Base esperada:** `feat/biohuman-agentic-f6 @ 48509d8` (70/70 archivos · 884/884 tests PASS · 15/15 Playwright E2E PASS · `packages/swal-agent-kit/` 35 archivos PASS)
- **Dependencias nuevas obligatorias:** **0** (`@mediapipe/tasks-vision` se carga lazy vía import dinámico estructural dentro de `mediapipe-loader.ts`; puedes instalarlo con `pnpm add @mediapipe/tasks-vision` en local o dejarlo opt-in, ambos escenarios pasan `type-check`, `vitest` y `build` con 0 errores).

## Qué entrega esta Fase 7 (`FEAT-054`)

1. **Núcleo portable `@swal/agent-kit/vision` (`src/lib/agent-kit/vision/` — 0 acoplamiento a BioHuman):**
   - `types.ts`: Contratos portables de 33 landmarks 3D (`worldLandmarks`), 3 niveles de privacidad (`metrics-svg-only`, `face-blurred`, `full-overlay`), presets de movimiento (`pull-up`, `inverted-row`, `squat`, `wall-angels`, `push-up`), keyframes y paquete de sesión.
   - `biomechanics.ts`: Matemática vectorial 3D invariante a distancia de cámara (`angleBetween3D`, `angleFromVertical3D`, `computeBiomechanicsMetrics`) para calcular inclinación cráneo-cervical, asimetría de hombros, inclinación de tronco, inclinación pélvica y ángulos de codo/rodilla/hombro + observaciones motoras estrictamente **no médicas**.
   - `keyframe-machine.ts`:
     - `DynamicKeyframeMachine`: máquina de estados con suavizado EMA e histéresis que captura automáticamente los **4 instantes clave** de una repetición (*Inicio → Excéntrica → Inflexión → Bloqueo*) sin disparar falsos duplicados.
     - `StaticPostureGuide`: secuencia guiada por voz (*Frente → Perfil derecho → Espalda*) con cuenta regresiva `3, 2, 1`.
   - `privacy-canvas.ts`:
     - `computeFaceBlurBox()` sobre landmarks faciales `0..10` de MediaPipe con margen generoso de frente/mentón.
     - `renderPrivacyCanvas()` con pixelación/blur local real en `<canvas>` (incluyendo fallback de mosaico por submuestreo para navegadores sin `ctx.filter`).
     - `renderSkeletonSvg()`: generador puro de esqueleto SVG + tabla de métricas para **Nivel 0** (0 píxeles reales salen del teléfono).
   - `mediapipe-loader.ts`:
     - Cargador lazy de `@mediapipe/tasks-vision` integrado con **`GpuLeaseManager`** (`acquire('mediapipe')` descarga WebLLM automáticamente en móviles antes de abrir la cámara; `release('mediapipe')` libera el turno al cerrar).
     - `SimulatedPoseDetector`: detector determinista offline para probar capturas estáticas y dinámicas sin webcam física y validar E2E.
   - `vision.test.ts`: Suite completa de pruebas unitarias (vectores 3D, invariancia a escala/traslación, máquina de 4 keyframes, guía de postura, blur facial, SVG y coordinación de `GpuLeaseManager`).
2. **Interfaz móvil-first `/postura` (`src/pages/postura.astro` + `src/components/agent/CameraPostureLab.svelte`):**
   - Selector de modo (**Postura Estática guiada por voz** vs. **Movimiento Dinámico 4 keyframes**).
   - Rejilla de alineación en cámara + botón **Modo Demo (sin cámara)** para validar todo el flujo en cualquier navegador o test.
   - Selector interactivo de privacidad de 3 niveles antes de compartir o analizar cualquier imagen.
   - Tarjetas de métricas 3D y tira visual de keyframes lista para conectar con **Fase 8** (Vision LLM → `ProposalDiffCard`, Exportar collage PNG 1-clic y Diario postural cifrado).
3. **E2E Playwright (`tests/e2e/posture-lab.spec.ts`) y sincronización `@swal/agent-kit`:**
   - Verifica `/postura` en móvil (`390x844`, `overflow <= 1px`) y desktop (`1440x900`), captura de keyframes, cambio entre los 3 niveles de privacidad y métricas biomecánicas.
   - Actualiza `scripts/extract-swal-agent-kit.mjs` para exportar `./voice`, `./providers` y `./vision` en `packages/swal-agent-kit/package.json`.
