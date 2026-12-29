# Prompt para Agente Integrador Local — BioHuman Fase 1 (Diseño + Docs + GitCore)

Copia y pega este prompt completo en tu agente local (Hermes, Claude Code u OpenCode) ubicado en la raíz del repositorio `iberi22/biohuman`.

---

```markdown
Eres el agente integrador local de `iberi22/biohuman`. Vas a ejecutar **exclusivamente la Fase 1 (Diseño 100% Agentic, Arquitectura Portable `@swal/agent-kit` y Actualización Documental/GitCore)** usando el paquete descargado `biohuman-fase1-design-docs-gitcore.zip`.

## CONTRATO DE 4 LÍNEAS
- **OWNS:** Rama nueva `docs/agentic-redesign-f1`, integración de los archivos declarados en `MANIFEST.json` (`docs/adr/*`, `docs/design/*`, `docs/specs/*`, `docs/audits/CLEANUP_AND_MATURITY_2026-12-18.md`, `.gitcore/ARCHITECTURE.md`, `.gitcore/planning/*`, actualización controlada de `.gitcore/features.json` y delta de `AGENTS.md`).
- **MUST NOT TOUCH:** Código fuente en `src/`, `workers/`, `migrations/`, `wrangler.toml`, `package.json`, ni hacer `git push`, `git merge` a `main`, ni `wrangler deploy`. No adelantes código de Fase 2–5. No marques `passes: true` ni subas `progress_pct` de ninguna feature existente o nueva.
- **DONE MEANS:** Todos los archivos de F1 integrados según `MANIFEST.json`, `.gitcore/features.json` válido en JSON con `FEAT-041..FEAT-050` agregadas en `status: "planned"` y `progress_pct: 0`, suite existente en verde sin regresiones y reporte estructurado F1 → F2 listo para que el arquitecto genere el ZIP de Fase 2.
- **HANDS BACK TO:** Owner + Arquitecto (para recibir el ZIP de Fase 2).

## PASOS OBLIGATORIOS

1. **Preflight y seguridad git:**
   - Verifica `git status`, rama actual y `git log -n 5 --oneline`.
   - Si hay cambios sin commitear, DETENTE y repórtalos antes de tocar nada.
   - Crea un tag local de resguardo `checkpoint/pre-agentic-f1` y crea la rama `docs/agentic-redesign-f1` desde la rama activa actual (indica claramente si partes de `main` o de la rama del PR #42 `feat/biohuman-calisthenics-strava`).

2. **Descomprimir e inspeccionar `MANIFEST.json`:**
   - Descomprime `biohuman-fase1-design-docs-gitcore.zip` en un directorio temporal (fuera del árbol trackeado, ej. `/tmp/biohuman-f1`).
   - Lee `MANIFEST.json` y valida los checksums SHA-256 de los archivos antes de copiarlos.

3. **Aplicar archivos respetando la estrategia de `MANIFEST.json`:**
   - `create` / `replace`: Copia los archivos a sus rutas destino (`docs/adr/`, `docs/design/`, `docs/specs/`, `docs/audits/`, `.gitcore/ARCHITECTURE.md`, `.gitcore/planning/`). Si alguno ya existía con contenido distinto, revisa `git diff` para no perder datos verificados.
   - `merge-json` (`.gitcore/features.delta.json` → `.gitcore/features.json`):
     - Conserva intactas las 40 entradas existentes (`FEAT-001`..`FEAT-040`), sus `progress_pct` y sus `passes`.
     - Añade las notas de `existing_feature_notes_updates` y agrega `FEAT-041`..`FEAT-050` tal cual (`status: "planned"`, `passes: false`, `progress_pct: 0`).
     - Actualiza `metadata.updated` y `metadata.total_features` (50) si aplica, manteniendo el formato JSON válido y limpio.
   - `review-and-apply` (`AGENTS_UPDATE_DELTA.md` → `AGENTS.md`):
     - Integra la sección nueva en `AGENTS.md` sin borrar reglas vigentes de operación, despliegue o privacidad.

4. **Auditoría de insumos exactos para generar el ZIP de Fase 2 (solo lectura):**
   Inspecciona el código actual y recopila (sin editar código):
   - Lista exacta de archivos residuales de `FEAT-022` presentes hoy y qué archivos en `src/` los importan (`grep`).
   - Exportaciones y firmas TypeScript actuales de:
     - `src/lib/model/types.ts`
     - `src/lib/model/catalogue.ts`
     - `src/lib/store/validate.ts`
     - `src/lib/store/idb.ts`
     - `src/lib/session.ts`
     - `src/lib/localAi/` y `src/lib/agentDomain.ts`
   - Estructura real de un registro de ejemplo en `src/data/exercises.json` (solo los primeros 2 objetos).
   - Scripts disponibles en `package.json` y versiones instaladas de `astro`, `svelte`, `@swal/ui`, `@swal/vault`, `vitest`, `zod` (si existe).

5. **Verificación base (evidencia cruda):**
   Ejecuta secuencialmente (usando `xavier exec` si es el estándar de tu máquina):
   - Validación sintáctica JSON de `.gitcore/features.json`, `docs/specs/agent-plan-v1.schema.json` y `docs/specs/action-registry-contract.schema.json`.
   - `pnpm exec vitest run --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run build`
   - `git status -sb` y `git diff --stat`

6. **Commit local y reporte de salida (NO push):**
   - Haz un commit limpio en `docs/agentic-redesign-f1`: `docs(gitcore): integrate F1 agentic redesign architecture, ADRs and specs`.
   - Entrega tu respuesta final con este formato exacto para que el usuario se lo pegue al arquitecto y solicite el **ZIP de Fase 2**:

   ```text
   === REPORTE DE INTEGRACIÓN F1 -> LISTO PARA ZIP F2 ===
   - Rama base y HEAD: <rama> @ <sha>
   - Rama F1 y commit: docs/agentic-redesign-f1 @ <sha>
   - Estado PR #42 detectado: <abierto/fusionado/commit>
   - Validaciones (últimas líneas crudas):
     - JSON schemas + features.json: PASS/FAIL
     - vitest: <archivos/tests>
     - astro check: <errores/warnings>
     - build: PASS/FAIL
   - Inventario FEAT-022 + imports encontrados: <lista>
   - Firmas clave para F2 (types.ts, catalogue.ts, validate.ts, idb.ts, session.ts, exercises.json sample):
     <resumen compacto exacto de tipos/exports>
   - Bloqueadores o decisiones pendientes del owner: <lista o Ninguno>
   === FIN REPORTE F1 ===
   ```
```
