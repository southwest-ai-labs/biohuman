# ADR-006: Laboratorio de Postura y Movimiento en Cámara (Fases 7–8)

- **Estado:** Propuesto / Diseño congelado para F7–F8 (2026-12-18)
- **Ámbito:** BioHuman (`/postura` o pestaña dentro de `/agente`) + núcleo reutilizable de captura y privacidad en `@swal/agent-kit/vision`

## Principios de diseño

1. **Keyframes inteligentes, no videos gigantes:** En lugar de subir videos pesados, la captura local extrae **3–5 fotogramas clave** (postura estática guiada por voz o fases automáticas de repetición: inicio → excéntrica → inflexión → bloqueo).
2. **Biomecánica local en 3D (Fase 7):**
   - Usa `@mediapipe/tasks-vision` (Pose Landmarker, 33 `worldLandmarks` 3D) adquiriendo primero el lease `'mediapipe'` en `GpuLeaseManager` (descargando WebLLM automáticamente).
   - Calcula vectores invariantes a distancia: ángulo cráneo-cervical (cabeza adelantada), inclinación/simetría de hombros, alineación tronco-cadera y rango articular (codo/rodilla).
3. **Control de privacidad antes de salir del dispositivo (obligatorio):**
   Antes de invocar un Vision LLM (OpenCode Go / BYOK en Fase 8) o exportar, el usuario elige explícitamente entre 3 niveles:
   - **Nivel 0 — Solo métricas + esqueleto SVG:** 0 píxeles reales salen del teléfono.
   - **Nivel 1 — Fotos con blur facial automático:** Usando los landmarks faciales de MediaPipe (`0..10`) sobre `<canvas>` local antes de serializar JPEG/WebP.
   - **Nivel 2 — Fotos completas con overlay de ángulos.**
4. **Salida accionable y frontera no médica (Fase 8):**
   - El Vision LLM solo emite observaciones técnico-motoras (*rango, tempo, simetría, alineación*) y opcionalmente una propuesta `biohuman/agent-plan-v1` que pasa por `ProposalDiffCard` con `Aplicar` y `Deshacer`. Jamás diagnósticos ni prescripciones clínicas.
   - **Modo sin suscripción:** Botón **"Exportar collage técnico (PNG)"** en 1 clic (4 keyframes + tabla de ángulos + prompt técnico listo para pegar en cualquier agente externo).
   - **Diario postural local:** Snapshots de ángulos cada 2–4 semanas en `biohuman-v1` (incluidos en el backup cifrado `@swal/vault`, excluidos de MCP cloud por defecto).
