# BioHuman — Tablero Operativo de Tareas (F1–F8)

> **Estado de release (2026-12-18):** Fases 1–8 completadas. Release `v0.3.0-agentic-multimodal` consolidado en la rama `feat/biohuman-calisthenics-strava`; `FEAT-041`–`FEAT-056` registrados con `passes: true` en `.gitcore/features.json` (56 features en total). Verificación local: `vitest run --maxWorkers=2` y `pnpm run build` en verde. Sin despliegue a producción ni push remoto en esta etapa.
>
> **Convención:** `[x]` verificado con comando · `[~]` en progreso · `[ ]` pendiente · `[!]` requiere decisión del owner.

---

## Fase 1 — Diseño, Documentación y GitCore *(Completada)*

- [x] Diseñar arquitectura portable `@swal/agent-kit` (ActionRegistry + CapabilityRouter + MCP OAuth 2.1).
- [x] Redactar ADRs 001–004 y especificaciones `REDESIGN_AGENTIC_UX.md`, `AGENT_PLAN_CONTRACT.md`, `MCP_TOOLS_CATALOG.md`.
- [x] Preparar plantillas `agent-rules.template.md`, `llms.template.txt` y JSON Schemas estrictos.
- [x] **Local Agent (F1):** Integrar este ZIP en rama dedicada (`docs/agentic-redesign-f1`), fusionar `.gitcore/features.delta.json` en `.gitcore/features.json` y actualizar `AGENTS.md`.
- [x] **Local Agent (F1):** Auditar estado real del árbol local (commit HEAD, estado de PR #42, lista exacta de archivos `FEAT-022` presentes, firma actual de `src/lib/session.ts` y `src/lib/model/catalogue.ts`).
- [x] **Local Agent (F1):** Correr verificación base (`vitest`, `astro check`, `type-check`, `build`) y emitir reporte de handoff F1 → F2.

## Fase 2 — Higiene + Núcleo `ActionRegistry` + Contrato JSON *(Completada)*

- [ ] `[!]` Owner: Confirmar merge/cierre de PR #42 y visibilidad del repo (`privado` vs `público` para reactivar GitHub Actions).
- [x] Eliminar residuos de facturación `FEAT-022` y verificar 0 referencias rotas.
- [x] `FEAT-041`: Unificar `session.ts` con `exByRef()` de `model/catalogue.ts` + tests `custom:<slug>`.
- [x] `FEAT-042`: Implementar `src/lib/agent-kit/registry/` + `proposals/` + adaptador BioHuman.
- [x] `FEAT-043`: Implementar `src/lib/biohuman-agent/agent-plan.ts` + suite hostil + auto-reparación.
- [x] `FEAT-044`: Generar en build `public/agent-rules.md`, `public/llms.txt` y `public/exercises-index.json`.

## Fase 3 — Motor WebGPU Local (`CapabilityRouter`) *(Completada)*

- [x] `FEAT-045`: Implementar `CapabilityRouter` (Tiers 0–3) + `webllm.worker.ts` (patrón Shelf + ADR-005).
- [x] Añadir gestión de Cache API (descarga opt-in, progreso, cancelación, borrado), `device-lost` y unload en `visibilitychange`.
- [x] Implementar parser determinista Tier 1 (sin red, sin GPU) y pruebas unitarias/simulación de fallback.

## Fase 4 — Rediseño UX 100% Agentic + `/agente` *(Completada — pendiente prueba física 1 semana)*

- [x] `FEAT-046`: Implementar `/agente` + exportar JSON en `/rutinas`.
- [x] `FEAT-047`: Implementar navegación 4 vistas (`Hoy`, `Entrenar`, `Plan`, `Agente`), `<AgentBar/>`, `<ProposalDiffCard/>`, `<AgentSettingsPanel/>`.
- [x] `FEAT-038`: Migrar `TrainingApp.svelte` a `@swal/ui` Bone, eliminar `window.confirm`, arreglar contraste dark mode (`>= 4.5:1`).
- [x] E2E Playwright desktop (`1440x900`) y móvil (`390x844`) (15/15 PASS); pendiente prueba real 1 semana en teléfono físico.

## Fase 5 — Registro Opcional + MCP OAuth 2.1 + Extracción `@swal/agent-kit` *(Completada)*

- [x] `FEAT-048`: Registro opcional con Passkeys sin degradar modo local-only.
- [x] `FEAT-049`: Servidor MCP (`/mcp`, Streamable HTTP, OAuth 2.1 PKCE, multi-conexión, scopes, auditoría, rate limit fail-closed).
- [x] `FEAT-050`: Extraer `packages/swal-agent-kit` (Apache-2.0) y probar integración de contrato en Shelf (`portability-shelf.test.ts`).

## Fase 6 — OpenCode Go / BYOK (Tier 0.5) + GPU Lease (ADR-005) + Voz Bidireccional *(Completada)*

- [x] `FEAT-051`: Implementar `GpuLeaseManager` (ADR-005) para arbitrar VRAM entre WebLLM, Whisper, Kokoro y MediaPipe.
- [x] `FEAT-052`: Conector OpenCode Go / BYOK OpenAI-compatible (Tier 0.5) + fast-path Tier 1 de 0 tokens + `workers/mcp/byok-proxy.ts`.
- [x] `FEAT-053`: Notas de voz bidireccionales (STT Web Speech / MediaRecorder / Whisper + TTS SpeechSynthesis / Kokoro con cooldown) y `<ProviderVoicePanel />`.

## Fase 7 — Cámara + MediaPipe Pose 3D + Keyframes + Blur facial *(Completada)*

- [x] `FEAT-054`: Captura en cámara + MediaPipe Pose 3D (`worldLandmarks`) + keyframes automáticos + blur facial local (`/postura`).

## Fase 8 — Vision LLM Técnico + Diario Postural Local *(Completada)*

- [x] `FEAT-055`: Pipeline Vision LLM (análisis técnico motor → `ProposalDiffCard`) + exportar collage técnico PNG 1-clic.
- [x] `FEAT-056`: Diario postural local cifrado (snapshots de ángulos 3D cada 2–4 semanas en `@swal/vault`, excluido de MCP cloud).

## Fases F6–F8 y Olas D–E2 — Multimodal + Federación SWAL (Completadas en Local)
- [x] `FEAT-051`..`FEAT-056`: GPU Lease (ADR-005), OpenCode Go/BYOK Tier 0.5, Voz bidireccional STT/TTS, Laboratorio `/postura` MediaPipe 3D + blur facial, Vision Coach -> `ProposalDiffCard`, Collage PNG 1-clic y Diario Postural en `@swal/vault` (`v0.3.0-agentic-multimodal`).
- [x] Ola D + E2 (`v0.3.1-federated-mcp`): `workers/mcp/` migrado a `FederatedMcpResourceServer` + `D1RateLimiter` + `createRemoteIntrospectionChecker()` (fail-closed) con `MCP_RESOURCE_URL` fijo; `wrangler.toml` raíz intacto (0 bindings).
- [ ] **Ola F (Release):** Deploy manual a `https://biohuman.swal.network`, smoke HTTP 200 y provisión opt-in de D1 `biohuman-mcp` + secretos (`SWAL_IDP_PUBLIC_JWK`, `SWAL_INTROSPECT_KEY`).
