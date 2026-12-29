# Changelog

All notable changes to BioHuman are documented in this file.

## [0.3.1-federated-mcp] - 2026-12-20

### Changed
- **MCP Federado (ADR-007 & ADR-008):** `workers/mcp/` migrado a `FederatedMcpResourceServer` sobre `@swal/agent-kit@0.3.1` apuntando al Authorization Server único SWAL (`https://id.swal.network`), eliminando `workers/mcp/d1-store.ts` duplicado y las tablas de usuario por app.
- **Audiencia determinista e Introspección fail-closed:** Fijados `SWAL_IDP_URL` y `MCP_RESOURCE_URL = "https://mcp.biohuman.swal.network/mcp"` en `[vars]` de `workers/mcp/wrangler.toml`, con `isRevoked = createRemoteIntrospectionChecker()` (devuelve `503` si falta `SWAL_INTROSPECT_KEY` o `MCP_DB`).
- **Migración aditiva:** Añadida `migrations/mcp-0002-federated.sql` (3 tablas ligeras: `mcp_rate_limits`, `mcp_audit_log`, `mcp_scoped_snapshots`).
- **Invariantes preservados:** `wrangler.toml` raíz intacto con 0 bindings (`src/wrangler.test.ts` 4/4 PASS), `901/901` tests Vitest PASS, `agent-kit:check` PASS.

## [0.3.0-agentic-multimodal] - 2026-12-18

Release consolidating the 100% agentic, multimodal F1–F8 redesign. BioHuman remains fully functional offline in Tier 1 (no GPU, no downloads, no account, no backend).

### Added

- **F1 — Architecture & specifications:** portable `@swal/agent-kit` architecture, ADRs 001–004, strict JSON Schemas, `REDESIGN_AGENTIC_UX.md`, `AGENT_PLAN_CONTRACT.md`, and `MCP_TOOLS_CATALOG.md`.
- **F2 — ActionRegistry & contracts:** canonical `src/lib/agent-kit/registry/` with proposals and BioHuman adapters, `biohuman/agent-plan-v1` validation + hostile test suite + self-repair, unified exercise lookup (`custom:<slug>`), and static build artifacts (`public/agent-rules.md`, `public/llms.txt`, `public/exercises-index.json`).
- **F3 — Local WebGPU runtime:** 4-tier `CapabilityRouter`, isolated `webllm.worker.ts` following the Shelf/ADR-005 pattern, Cache API model management (opt-in download, progress, cancel, delete), `device-lost` handling, unload on `visibilitychange`, and a deterministic Tier 1 parser requiring no network or GPU.
- **F4 — Mobile-first agentic UX:** 4-view navigation (`Hoy`, `Entrenar`, `Plan`, `Agente`), `/agente` center, `<AgentBar/>`, `<ProposalDiffCard/>`, `<AgentSettingsPanel/>`, JSON export on `/rutinas`, and `FEAT-038` @swal/ui Bone migration with dark-mode contrast ≥ 4.5:1 and no `window.confirm`.
- **F5 — Optional registration & MCP:** opt-in passkey registration without degrading local-only mode, isolated MCP Worker (`/mcp`, Streamable HTTP, OAuth 2.1 PKCE, revocable multi-device connections, granular scopes, audit log, fail-closed rate limiting), and portable Apache-2.0 `@swal/agent-kit@0.2.0` extraction (`packages/swal-agent-kit`).
- **F6 — BYOK Tier 0.5 & voice:** OpenCode Go / BYOK OpenAI-compatible connector (Tier 0.5) with zero-token Tier 1 fast path, ADR-005 `GpuLeaseManager` arbitrating VRAM across WebLLM, Whisper, Kokoro, and MediaPipe, `workers/mcp/byok-proxy.ts`, and bidirectional voice notes (STT Web Speech / MediaRecorder / Whisper + TTS SpeechSynthesis / Kokoro with cooldown) with `<ProviderVoicePanel/>`.
- **F7 — 3D Camera Lab:** MediaPipe Pose 3D (`worldLandmarks`) capture, automatic 4-keyframe machine, local face blur, and `/postura` lab (FEAT-054).
- **F8 — Vision Coach & encrypted posture diary:** Vision LLM technical pipeline wired to `ProposalDiffCard`, 1-click PNG technical collage export, SVG collage support, and local encrypted posture diary snapshots in `@swal/vault` excluded from MCP cloud (FEAT-055, FEAT-056).

### Fixed

- **Windows e2e-ta:** suite-contract test now resolves `.cmd` binaries correctly on Windows.

### Documentation & Operations

- Added `workers/mcp/DEPLOY_CHECKLIST.md` with isolation guardrails and owner-only steps for optional, separate deployment of the `biohuman-mcp` Worker and dedicated D1 database.
- Extracted standalone `@swal/agent-kit@0.2.0` package with contract portability test coverage.

### Verification

- FEAT-041 through FEAT-056 recorded with `passes: true` in `.gitcore/features.json` (56 features total).
- Consolidated branch `feat/biohuman-calisthenics-strava` re-verified with `vitest run --maxWorkers=2` and `pnpm run build`.
