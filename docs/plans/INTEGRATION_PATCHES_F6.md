# Guía de Parches Quirúrgicos — Fase 6 (OpenCode Go / BYOK + GPU Lease + Voz Bidireccional)

Sigue estos pasos en orden estricto sobre la rama `feat/biohuman-agentic-f6` (creada desde `v0.2.0-agentic-stable` @ `48b96d6`).

---

## Paso A — Documentación F6–F8 y fronteras intactas

1. Copia `docs/adr/ADR-005-byok-voice-and-gpu-lease.md` y `docs/adr/ADR-006-camera-biomechanics-and-vision-privacy.md`.
2. **NO modifiques `wrangler.toml` raíz ni `src/wrangler.test.ts`** (siguen con 0 bindings).

---

## Paso B — Integrar GPU Lease, BYOK Provider y Voice Engine en `src/lib/agent-kit/`

1. Copia los archivos de este ZIP en `src/lib/agent-kit/`:
   - `runtime/gpu-lease.ts`
   - `runtime/providers/types.ts`
   - `runtime/providers/openai-compatible.ts`
   - `runtime/providers/index.ts`
   - `runtime/types.ts` (añade `tier05-byok-provider` y `TaskKind`)
   - `runtime/capability-router.ts` (añade Tier 0.5 BYOK + fast-path Tier 1 para comandos de 0 tokens + integración `GpuLeaseManager`)
   - `runtime/index.ts`
   - `voice/types.ts`, `voice/stt.ts`, `voice/tts.ts`, `voice/whisper.worker.ts`, `voice/kokoro.worker.ts`, `voice/index.ts`
   - `auth/e2ee-boundary.ts` (añade `apiKey`, `byokConfig`, `providerConfig`, `bearerToken` a `ALWAYS_EXCLUDED_SYNC_KEYS`)
   - `index.ts`
   - `boundary.test.ts` (actualizado al nuevo mínimo de archivos en `agent-kit`)
   - `voice/voice-byok-lease.test.ts`
2. Verifica que `src/lib/agent-kit/boundary.test.ts` pasa al 100% (cero imports externos, cero referencias a la app, cero `node:*`).

---

## Paso C — Conectar BioHuman (`provider-config.ts`, `runtime.ts`, `validate.ts`, `AgentBar.svelte`, `AgentSettingsPanel.svelte`)

1. Copia:
   - `src/lib/biohuman-agent/provider-config.ts`
   - `src/lib/biohuman-agent/provider-config.test.ts`
   - `src/components/agent/ProviderVoicePanel.svelte`
   - `src/components/agent/AgentBar.svelte` (actualizado con botón Push-to-Talk / Nota de Voz + toggle 🔊 Respuesta hablada, 100% compatible con props y `data-testid` existentes de Playwright).
2. En `src/lib/store/validate.ts`:
   - Añade `'agent-provider-config'` y `'agent-voice-config'` a `HEALTH_META`.
3. En `src/lib/biohuman-agent/runtime.ts`:
   - Reemplaza o actualiza `createBiohumanAgentRuntime()` con el archivo `src/lib/biohuman-agent/runtime.ts` de este ZIP (conecta `GpuLeaseManager`, cargador opcional de `OpenAiCompatibleProvider` y `shouldUseFastDeterministicPath` para que comandos de `/entrenar` como `"8 reps RIR 2, descansa 90s"` gasten **0 tokens** incluso con OpenCode Go conectado).
4. En `src/lib/biohuman-agent/ui-helpers.ts`:
   - Añade el caso `'tier05-byok-provider'` en `tierBadgeLabel()` retornando `'BYOK · Cloud'` (o el label del proveedor si se pasa como segundo parámetro).
5. En `src/components/agent/AgentSettingsPanel.svelte`:
   - Importa `ProviderVoicePanel` desde `./ProviderVoicePanel.svelte`.
   - Monta `<ProviderVoicePanel onConfigChanged={reloadProviderAndVoice} />` entre el Bloque 1 (JSON) y el Bloque 2 (WebGPU) — o justo debajo del Bloque 2 — manteniendo intactos todos los `data-testid` usados por `tests/e2e/agentic-flow.spec.ts`.
6. En `src/components/agent/TodayAgenticView.svelte` y `src/components/TrainingApp.svelte` (`page === 'train'`):
   - `<AgentBar />` ya soporta opcionalmente `voiceConfig` y `onTranscribeAudio` sin romper las llamadas actuales; si quieres habilitar voz hablada inmediata en Hoy y Entrenar, carga `loadVoicePreferences()` en `onMount` y pásalo como prop `voiceConfig` al `<AgentBar />`.

---

## Paso D — Micro-proxy CORS stateless opcional en `workers/mcp/`

1. Copia `workers/mcp/byok-proxy.ts`.
2. En `workers/mcp/index.ts`:
   - Opcionalmente enruta `POST /proxy/openai` hacia `handleByokCorsProxy(request, authStore)` (solo para usuarios autenticados por Bearer MCP, validando allowlist de hosts sin guardar claves ni cuerpos). Si no lo cableas todavía, `workers/mcp/byok-proxy.ts` queda listo y tipado para activación opt-in.

---

## Paso E — Sincronizar paquete portable `@swal/agent-kit` y verificar toda la suite

1. Ejecuta secuencialmente:
   - `pnpm run agent-kit:extract`
   - `pnpm run agent-kit:check`
   - `pnpm run agent:artifacts:check`
   - `pnpm exec vitest run src/ --maxWorkers=2`
   - `pnpm run check`
   - `pnpm run type-check`
   - `pnpm run build`
   - `pnpm run test:e2e`
2. **Solo si TODO pasa en verde:**
   - Aplica `.gitcore/features.delta.f6.json` sobre `.gitcore/features.json` (total 56 features; `FEAT-051..053` en `implemented/passes:true`, `FEAT-054..056` en `planned/0%`).
   - Actualiza `.gitcore/planning/TASK.md` añadiendo los bloques F6 (completado), F7 y F8.
