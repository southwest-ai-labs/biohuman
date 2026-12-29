# Guía de Parches Quirúrgicos — Fase 7 (Cámara + MediaPipe Pose 3D + Keyframes + Blur Facial)

Sigue estos pasos en orden estricto sobre la rama `feat/biohuman-agentic-f7` (creada desde `feat/biohuman-agentic-f6` @ `48509d8`).

---

## Paso A — Configurar `astro.config.mjs` (excluir `.task` del precache inicial)

1. En `astro.config.mjs`, actualiza `workbox.globIgnores` para excluir también los modelos `.task` de MediaPipe:
   ```js
   globIgnores: ['**/exercises/**', '**/webllm*', '**/*.wasm', '**/*.task']
   ```
2. **Opcional (`@mediapipe/tasks-vision`):**
   - Si deseas inferencia MediaPipe real en vivo desde esta misma sesión, instala:
     ```bash
     pnpm add @mediapipe/tasks-vision
     ```
     y añade `'@mediapipe/tasks-vision'` a `vite.optimizeDeps.exclude` en `astro.config.mjs`.
   - Si no lo instalas ahora, el código compila y pasa el 100% de tests y el modo Demo funciona igual gracias a la carga lazy estructural.
3. **NO modifiques `wrangler.toml` raíz ni `src/wrangler.test.ts`** (siguen con 0 bindings).

---

## Paso B — Integrar `@swal/agent-kit/vision` y actualizar `extract-swal-agent-kit.mjs`

1. Copia los archivos de este ZIP en:
   - `src/lib/agent-kit/vision/{types,biomechanics,keyframe-machine,privacy-canvas,mediapipe-loader,index,vision.test}.ts`
   - `src/lib/agent-kit/index.ts` (añade `export * from './vision';`)
   - `src/lib/agent-kit/boundary.test.ts` (verifica frontera portable incluyendo `vision/`, >= 31 archivos no-test)
   - `scripts/extract-swal-agent-kit.mjs` (añade exports `./voice`, `./providers` y `./vision` en `packages/swal-agent-kit/package.json`)
2. Ejecuta `pnpm run agent-kit:extract && pnpm run agent-kit:check` y comprueba que `boundary.test.ts` pasa sin fugas.

---

## Paso C — Integrar `/postura`, `CameraPostureLab.svelte` y enlaces de navegación

1. Copia:
   - `src/pages/postura.astro` (con `export const prerender = true;`)
   - `src/components/agent/CameraPostureLab.svelte`
   - `tests/e2e/posture-lab.spec.ts`
2. En `src/lib/biohuman-agent/ui-helpers.ts`:
   - Añade el destino `{ id: 'posture', label: 'Postura (Cámara)', href: '/postura', page: 'posture', icon: 'camera' }` (o amplía el union type de `icon` con `'camera'`) en `SECONDARY_NAV_LINKS`.
   - **Mantén `PRIMARY_NAV_TABS` exactamente en 4 pestañas** (`Hoy`, `Entrenar`, `Plan`, `Agente`) y **preserva `/creditos` accesible**.
3. En `src/components/TrainingApp.svelte`:
   - Importa `CameraPostureLab` desde `./agent/CameraPostureLab.svelte`.
   - Añade el manejo de `page === 'posture'` renderizando `<CameraPostureLab />`.
4. En `src/components/agent/TodayAgenticView.svelte` y/o `src/components/agent/AgentSettingsPanel.svelte`:
   - Añade un enlace discreto `<a href="/postura">Laboratorio de Postura</a>` para descubrir la pantalla fácilmente desde móvil.

---

## Paso D — Verificación completa (Unit + Type + Build + Playwright E2E)

1. Ejecuta secuencialmente (evidencia cruda):
   - `pnpm run agent:artifacts:check`
   - `pnpm run agent-kit:extract && pnpm run agent-kit:check`
   - `pnpm exec vitest run src/ --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run type-check`
   - `pnpm run build` (verifica que `dist/client/sw.js` sigue sin precachear `webllm`, `.wasm` ni `.task` y que emite `dist/client/postura/index.html`)
   - `pnpm run test:e2e` (incluyendo el nuevo `tests/e2e/posture-lab.spec.ts` -> 17+ PASS)
2. **Solo si TODO pasa en verde:**
   - Aplica `.gitcore/features.delta.f7.json` sobre `.gitcore/features.json` (`FEAT-054` -> `implemented`, `passes: true`, `progress_pct: 100`).
   - Marca las tareas de Fase 7 en `.gitcore/planning/TASK.md`.
