# BioHuman — Consolidación de Madurez y Checklist de Higiene (2026-12-18)

Base de evidencia: `docs/audits/reality-audit-2026-11-04.md` (commit `5a560704338d454c2fe3e55433e23d38bc412e4f`, 59 archivos / 855 tests Vitest, 11 E2E Chromium), `docs/DEPLOYMENT.md` y revisión de código actual.

## 1. Resumen ejecutivo de madurez

- **Core local-first de entrenamiento (Wave 0–1):** Alto (~90–100%). 302 ejercicios CC BY-SA 4.0 (906 SVG), rutinas, sesión activa con RIR/RPE y temporizador persistente, calistenia con lastre/asistencia/isométricos, programas semanales, copia cifrada `@swal/vault` y producción en vivo en `https://biohuman.swal.network`.
- **Capa agéntica:** Baja en UI (25–50%). Existen guardrails (`FEAT-017`) y `AuiRenderer` (`FEAT-021`) aislados, sin punto de entrada funcional para generar/importar rutinas ni motor WebGPU.
- **Social / Edge Mesh (Wave 2–3):** Modelos locales aislados en `biohuman-community-v1` y `biohuman-sharing-v1`; transporte apagado por defecto y pendiente de aprobación humana de threat models.
- **CI / Integración:** PR #42 (`feat/biohuman-calisthenics-strava`) sigue `DRAFT` y bloquea el despacho automático de Hermes; GitHub Actions en repo privado detenido por presupuesto (`FEAT-025`).

## 2. Lista de higiene obligatoria al arranque de Fase 2

| Ítem | Acción exacta | Riesgo si se omite |
| :--- | :--- | :--- |
| **1. PR #42** | Definir con el owner si PR #42 se fusiona a `main` antes de F2 o si F2 se ramifica encima de PR #42. | Conflictos masivos y bloqueo continuo de automatización. |
| **2. Retiro de `FEAT-022`** | Eliminar `src/lib/billing.ts`, `src/lib/billing.test.ts`, `src/lib/llmBilling.test.ts`, `src/lib/worker-ai.example.ts`, `workers/ai.ts`, `migrations/001_billing.sql`, `src/components/CreditMeter.svelte` y planes `PLAN_AUI_BILLING_20PCT.md` (verificando primero referencias vivas en `src/lib/llm.ts`). | Código muerto contradictorio con cero monetización y ruido para agentes. |
| **3. Fix `custom:` en `session.ts`** | Unificar validación de rutinas y `startWorkout()` con `exByRef()` de `src/lib/model/catalogue.ts` cargando `customExercises`. | Cualquier ejercicio propuesto por un agente fuera de los 302 `wg:*` fallará al entrenar. |
| **4. Unificación UI (`FEAT-038`)** | Retirar ~46 `.panel` manuales y `window.confirm` de `TrainingApp.svelte` en Fase 4 + corregir contraste de botones *ghost* en modo oscuro (`>= 4.5:1`). | Experiencia móvil inconsistente y deuda visual. |
| **5. Semántica del ledger** | Tras verificación en F2, alinear con el owner el paso `implemented` → `stable` en features ya verificadas en producción para eliminar la brecha artificial de +10 pp del scanner. | Lectura distorsionada de madurez en `xavier verify features`. |
| **6. Repositorio viejo `apps/swal-training`** | Confirmar que no queden worktrees apuntando a la copia de octubre en Drive/local y archivarla. | Agentes leyendo documentos obsoletos de octubre. |
