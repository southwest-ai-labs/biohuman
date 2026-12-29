<script lang="ts">
  import { onMount } from 'svelte';
  import type { RuntimeSnapshot } from '../../lib/agent-kit/runtime/types';
  import type { AgentProposal, AuditEntry, UndoReceipt, ValidationIssue } from '../../lib/agent-kit/types';
  import {
    buildSafeAgentContext,
    formatRepairReport,
    parseAndValidateAgentPlan,
    suggestSlugsFromCatalogue,
  } from '../../lib/biohuman-agent/agent-plan';
  import { createBiohumanAgentRuntime } from '../../lib/biohuman-agent/runtime';
  import { hydrateCustomExercisesIntoCatalogue } from '../../lib/biohuman-agent/store-adapter';
  import { buildExternalAgentPrompt, tierBadgeLabel } from '../../lib/biohuman-agent/ui-helpers';
  import ProposalDiffCard from './ProposalDiffCard.svelte';
  import RoutineExportButton from './RoutineExportButton.svelte';
  import McpConnectionsCard from './McpConnectionsCard.svelte';
  import ProviderVoicePanel from './ProviderVoicePanel.svelte';
  import type { AgentCustomExercise, AgentProgram, AgentRoutineV2 } from '../../lib/biohuman-agent/types';

  interface Props {
    onDataChanged?: () => void | Promise<void>;
  }

  let { onDataChanged }: Props = $props();

  const runtime = createBiohumanAgentRuntime();
  const { registry, router, domainPort } = runtime;

  let runtimeSnap = $state<RuntimeSnapshot>(router.getSnapshot());
  let selectedPresetId = $state<string>('qwen-0.5b-mobile');
  let rawJson = $state('');
  let validationIssues = $state<ValidationIssue[]>([]);
  let statusBanner = $state<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);
  let busyAction = $state(false);
  let lastUndoReceiptId = $state<string | null>(null);

  let pendingProposals = $state<AgentProposal[]>([]);
  let auditEntries = $state<AuditEntry[]>([]);
  let undoReceipts = $state<UndoReceipt[]>([]);
  let routines = $state<AgentRoutineV2[]>([]);
  let customExercises = $state<AgentCustomExercise[]>([]);
  let activeProgram = $state<AgentProgram | undefined>(undefined);

  const presets = router.getPresets();
  const activeTierBadge = $derived(
    tierBadgeLabel(runtimeSnap.activeTier, runtimeSnap.loadedPresetId),
  );

  async function refreshAll() {
    await hydrateCustomExercisesIntoCatalogue();
    const [propsList, auditList, receiptsList, rtList, custList, prog] = await Promise.all([
      registry.listProposals('pending'),
      registry.listAudit(25),
      registry.listUndoReceipts(),
      domainPort.listRoutines(),
      domainPort.listCustomExercises(),
      domainPort.getActiveProgram(),
    ]);
    pendingProposals = propsList;
    auditEntries = auditList;
    undoReceipts = receiptsList;
    routines = rtList;
    customExercises = custList;
    activeProgram = prog;
  }

  onMount(() => {
    const unsub = router.subscribe((snap) => {
      runtimeSnap = snap;
      if (snap.selectedPresetId) {
        selectedPresetId = snap.selectedPresetId;
      }
    });
    void router.probe();
    void refreshAll();
    return () => {
      unsub();
      router.dispose();
    };
  });

  function setBanner(tone: 'ok' | 'error' | 'info', text: string) {
    statusBanner = { tone, text };
  }

  async function copyPromptAndRules() {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://biohuman.swal.network';
    const prompt = buildExternalAgentPrompt(origin);
    try {
      await navigator.clipboard.writeText(prompt);
      setBanner('ok', 'Prompt + reglas copiados. Pégalos en Gemini, Claude, ChatGPT o Xavier.');
    } catch {
      setBanner('info', 'No se pudo acceder al portapapeles; abre /agent-rules.md para copiar las reglas.');
    }
  }

  async function copySafeContext() {
    const [profile, rtList, prog, history] = await Promise.all([
      domainPort.getTrainingProfile(),
      domainPort.listRoutines(),
      domainPort.getActiveProgram(),
      domainPort.getHistorySummary(28),
    ]);
    const ctx = buildSafeAgentContext({
      profile,
      routines: rtList,
      program: prog,
      recentSessions: history.recent,
    });
    const text = JSON.stringify(ctx, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setBanner('ok', 'Contexto seguro (sin PII ni Strava) copiado en JSON.');
    } catch {
      rawJson = text;
      setBanner('info', 'Contexto seguro colocado en el cuadro de texto para copiar manualmente.');
    }
  }

  async function handleFileUpload(ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    rawJson = await file.text();
    await validateAndStagePlan();
    input.value = '';
  }

  async function validateAndStagePlan() {
    validationIssues = [];
    if (!rawJson.trim()) {
      setBanner('error', 'Pega primero un JSON en formato biohuman/agent-plan-v1.');
      return;
    }

    busyAction = true;
    try {
      await hydrateCustomExercisesIntoCatalogue();
      const [existingCustoms, existingRoutines] = await Promise.all([
        domainPort.listCustomExercises(),
        domainPort.listRoutines(),
      ]);
      const catalogue = domainPort.searchCatalogue();

      const parsed = parseAndValidateAgentPlan(rawJson, {
        hasWgSlug: (slug) => domainPort.hasCatalogueRef(`wg:${slug}`),
        suggestWgSlugs: (slug, limit) => suggestSlugsFromCatalogue(slug, catalogue, limit),
        existingCustomSlugs: new Set(existingCustoms.map((c) => c.slug)),
        existingRoutineIds: new Set(existingRoutines.map((r) => r.id)),
      });

      if (!parsed.ok) {
        validationIssues = parsed.issues;
        setBanner(
          'error',
          `El JSON tiene ${parsed.issues.length} error(es). Usa "Copiar reporte de reparación" para que tu agente lo corrija en 1 ronda.`,
        );
        return;
      }

      const res = await registry.invoke(
        'biohuman.plan.propose',
        { plan: parsed.value, collisionStrategy: 'copy' },
        domainPort,
        { origin: 'json-import', actor: parsed.value.generatedBy },
      );

      if (res.status === 'proposed') {
        rawJson = '';
        await refreshAll();
        setBanner('ok', 'Plan validado y añadido a la bandeja de vista previa. Revisa el diff y pulsa "Aplicar cambios".');
      } else if (res.status === 'invalid') {
        validationIssues = res.issues;
        setBanner('error', 'El plan no superó las reglas de seguridad.');
      } else if (res.status === 'error') {
        setBanner('error', res.message);
      }
    } finally {
      busyAction = false;
    }
  }

  async function copyRepairReport() {
    if (validationIssues.length === 0) return;
    const report = formatRepairReport(validationIssues);
    try {
      await navigator.clipboard.writeText(report);
      setBanner('ok', 'Reporte de reparación copiado. Pégalo de vuelta en tu agente.');
    } catch {
      setBanner('info', report);
    }
  }

  async function handleApproveProposal(proposalId: string, strategy: 'copy' | 'replace') {
    busyAction = true;
    try {
      const target = pendingProposals.find((p) => p.id === proposalId);
      if (target && typeof target.input === 'object' && target.input !== null) {
        (target.input as { collisionStrategy?: 'copy' | 'replace' }).collisionStrategy = strategy;
      }
      const res = await registry.approveProposal(proposalId, domainPort, 'user');
      if (res.status === 'ok') {
        lastUndoReceiptId = res.receipt?.id ?? null;
        await refreshAll();
        await onDataChanged?.();
        setBanner('ok', 'Cambios aplicados en tu bóveda local. Puedes revertirlos con Deshacer.');
      } else if (res.status === 'error') {
        setBanner('error', res.message);
      }
    } finally {
      busyAction = false;
    }
  }

  async function handleRejectProposal(proposalId: string) {
    busyAction = true;
    try {
      await registry.rejectProposal(proposalId, 'Descartado desde /agente', 'user');
      await refreshAll();
      setBanner('info', 'Propuesta descartada.');
    } finally {
      busyAction = false;
    }
  }

  async function handleUndo(receiptId: string) {
    busyAction = true;
    try {
      const res = await registry.undoReceipt(receiptId, domainPort, 'user');
      if (res.ok) {
        if (lastUndoReceiptId === receiptId) lastUndoReceiptId = null;
        await refreshAll();
        await onDataChanged?.();
        setBanner('ok', 'Cambio revertido correctamente.');
      } else {
        setBanner('error', res.message);
      }
    } finally {
      busyAction = false;
    }
  }

  async function enableGpu() {
    try {
      await router.enableLocalGpu(selectedPresetId);
      setBanner('ok', 'Modelo local cargado en WebGPU y listo para inferencia offline.');
    } catch (err) {
      setBanner('error', err instanceof Error ? err.message : String(err));
    }
  }

  async function unloadGpu() {
    await router.unloadGpu();
    setBanner('info', 'Memoria GPU (VRAM) liberada. El modelo permanece en caché local.');
  }

  async function purgeGpuCache() {
    const count = await router.purgeLocalModelCache();
    setBanner('info', `Caché local limpiada (${count} almacén(es) eliminados).`);
  }
</script>

<div class="bh-agent-page" data-testid="agent-settings-panel">
  <header class="bh-page-head">
    <div>
      <p class="bh-eyebrow">Centro 100% Agentic · Local-First</p>
      <h1 class="bh-h1">Agente y Datos</h1>
      <p class="bh-lead">
        Genera rutinas con cualquier agente externo, valida e importa planes JSON con vista previa o activa inferencia local en tu GPU.
      </p>
    </div>
    <span class="bh-status-pill" data-testid="agent-active-tier">{activeTierBadge}</span>
  </header>

  {#if statusBanner}
    <div
      class={`bh-banner bh-banner-${statusBanner.tone}`}
      role={statusBanner.tone === 'error' ? 'alert' : 'status'}
      data-testid="agent-status-banner"
    >
      <span>{statusBanner.text}</span>
      {#if lastUndoReceiptId && statusBanner.tone === 'ok'}
        <button
          type="button"
          class="bh-btn bh-btn-ghost bh-btn-sm"
          data-testid="agent-banner-undo"
          disabled={busyAction}
          onclick={() => lastUndoReceiptId && void handleUndo(lastUndoReceiptId)}
        >
          Deshacer
        </button>
      {/if}
    </div>
  {/if}

  <!-- BLOQUE 1: INTERCAMBIO UNIVERSAL JSON -->
  <section class="bh-card" aria-labelledby="sec-json-title">
    <div class="bh-card-head">
      <h2 id="sec-json-title">1. Intercambio con cualquier agente (JSON)</h2>
      <div class="bh-links-inline">
        <a href="/agent-rules.md" target="_blank" rel="noopener">Ver /agent-rules.md</a>
        <a href="/exercises-index.json" target="_blank" rel="noopener">Índice 302 ejercicios</a>
      </div>
    </div>

    <div class="bh-action-row">
      <button type="button" class="bh-btn bh-btn-primary" onclick={() => void copyPromptAndRules()} data-testid="copy-prompt-rules-btn">
        Copiar Prompt + Reglas
      </button>
      <button type="button" class="bh-btn bh-btn-ghost" onclick={() => void copySafeContext()} data-testid="copy-safe-context-btn">
        Copiar contexto seguro (JSON)
      </button>
      <RoutineExportButton {routines} {customExercises} program={activeProgram} label="Exportar rutinas" />
    </div>

    <div class="bh-import-box">
      <label class="bh-label" for="bh-plan-json-input">
        Pegar JSON `biohuman/agent-plan-v1` (o subir archivo `.json`)
      </label>
      <textarea
        id="bh-plan-json-input"
        class="bh-textarea"
        rows="7"
        bind:value={rawJson}
        placeholder={'{\n  "schema": "biohuman/agent-plan-v1",\n  ...\n}'}
        data-testid="agent-json-textarea"
      ></textarea>
      <div class="bh-action-row">
        <button
          type="button"
          class="bh-btn bh-btn-primary"
          disabled={busyAction}
          onclick={() => void validateAndStagePlan()}
          data-testid="agent-validate-btn"
        >
          {busyAction ? 'Validando...' : 'Validar y previsualizar diff'}
        </button>
        <label class="bh-btn bh-btn-ghost bh-file-btn">
          Subir .json
          <input type="file" accept=".json,application/json" onchange={handleFileUpload} hidden />
        </label>
      </div>
    </div>

    {#if validationIssues.length > 0}
      <div class="bh-issues-box" role="alert" data-testid="agent-validation-errors">
        <div class="bh-card-head">
          <strong>Errores detectados ({validationIssues.length})</strong>
          <button
            type="button"
            class="bh-btn bh-btn-ghost bh-btn-sm"
            onclick={() => void copyRepairReport()}
            data-testid="copy-repair-report-btn"
          >
            Copiar reporte de reparación
          </button>
        </div>
        <ul class="bh-issues-list">
          {#each validationIssues as issue}
            <li>
              <code>{issue.path}</code> [{issue.code}]: {issue.message}
              {#if issue.suggestions && issue.suggestions.length > 0}
                <span class="bh-suggestions"> · Sugerencias: {issue.suggestions.join(', ')}</span>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </section>

  <!-- BANDEJA DE PROPUESTAS PENDIENTES -->
  {#if pendingProposals.length > 0}
    <section class="bh-stack" aria-labelledby="sec-proposals-title" data-testid="pending-proposals-section">
      <h2 id="sec-proposals-title" class="bh-section-title">
        Propuestas pendientes ({pendingProposals.length})
      </h2>
      {#each pendingProposals as proposal (proposal.id)}
        <ProposalDiffCard
          {proposal}
          busy={busyAction}
          onApprove={handleApproveProposal}
          onReject={handleRejectProposal}
        />
      {/each}
    </section>
  {/if}

  <!-- BLOQUE 2: IA LOCAL EN GPU (WEBGPU / SHELF PATTERN) -->
  <section class="bh-card" aria-labelledby="sec-gpu-title">
    <div class="bh-card-head">
      <h2 id="sec-gpu-title">2. IA Local en tu GPU (WebGPU)</h2>
      <button type="button" class="bh-btn bh-btn-ghost bh-btn-sm" onclick={() => void router.probe()}>
        Re-analizar hardware
      </button>
    </div>

    {#if runtimeSnap.capabilities}
      <div class="bh-hw-grid">
        <div>
          <span class="bh-meta-label">WebGPU</span>
          <strong>{runtimeSnap.capabilities.hasWebGpu ? runtimeSnap.capabilities.adapterName ?? 'Disponible' : 'No detectado'}</strong>
        </div>
        <div>
          <span class="bh-meta-label">Tier recomendado</span>
          <strong>{tierBadgeLabel(runtimeSnap.capabilities.recommendedTier, runtimeSnap.capabilities.recommendedPresetId)}</strong>
        </div>
        <div>
          <span class="bh-meta-label">Estado motor</span>
          <strong>{runtimeSnap.state}</strong>
        </div>
      </div>
    {/if}

    <p class="bh-muted">
      BioHuman nunca descarga pesos automáticamente. La app funciona 100% offline en <strong>Tier 1 (Local · Reglas)</strong>; activa un modelo en tu GPU solo si deseas conversación y ajuste libre offline.
    </p>

    <div class="bh-preset-row">
      <label class="bh-label" for="bh-gpu-preset">Perfil de modelo local</label>
      <select id="bh-gpu-preset" class="bh-select" bind:value={selectedPresetId} disabled={runtimeSnap.state === 'downloading'}>
        {#each presets as p}
          <option value={p.id}>{p.label} (~{p.approxDownloadMb} MB)</option>
        {/each}
      </select>
    </div>

    {#if runtimeSnap.downloadProgress && runtimeSnap.state === 'downloading'}
      <div class="bh-progress-wrap" role="progressbar" aria-valuenow={Math.round(runtimeSnap.downloadProgress.progress * 100)} aria-valuemin="0" aria-valuemax="100">
        <div class="bh-progress-bar" style={`width: ${Math.round(runtimeSnap.downloadProgress.progress * 100)}%`}></div>
        <span class="bh-progress-text">{runtimeSnap.downloadProgress.text} ({Math.round(runtimeSnap.downloadProgress.progress * 100)}%)</span>
      </div>
    {/if}

    <div class="bh-action-row">
      {#if runtimeSnap.state === 'downloading'}
        <button type="button" class="bh-btn bh-btn-ghost" onclick={() => router.cancelDownload()}>
          Cancelar descarga
        </button>
      {:else}
        <button
          type="button"
          class="bh-btn bh-btn-primary"
          disabled={!runtimeSnap.capabilities?.hasWebGpu}
          onclick={() => void enableGpu()}
        >
          {runtimeSnap.loadedPresetId ? 'Recargar en GPU' : 'Activar IA local en GPU'}
        </button>
      {/if}
      {#if runtimeSnap.loadedPresetId}
        <button type="button" class="bh-btn bh-btn-ghost" onclick={() => void unloadGpu()}>
          Liberar VRAM
        </button>
      {/if}
      <button type="button" class="bh-btn bh-btn-ghost" onclick={() => void purgeGpuCache()}>
        Borrar caché de modelos
      </button>
    </div>
  </section>

  <!-- BLOQUE 2.5: OPENCODE GO / BYOK Y VOZ BIDIRECCIONAL (FASE 6) -->
  <ProviderVoicePanel onConfigChanged={(cfg) => { runtime.applyByokConfig(cfg); runtimeSnap = router.getSnapshot(); }} />

  <!-- BLOQUE 3: AUDITORÍA, UNDO Y MCP OPCIONAL (FASE 5) -->
  <section class="bh-card" aria-labelledby="sec-mcp-title">
    <h2 id="sec-mcp-title">3. Auditoría local y acceso MCP</h2>
    <McpConnectionsCard />

    {#if undoReceipts.length > 0}
      <h3 class="bh-subhead">Acciones reversibles recientes</h3>
      <ul class="bh-audit-list">
        {#each undoReceipts.slice(0, 8) as rec (rec.id)}
          <li class="bh-audit-row">
            <div>
              <strong>{rec.summary}</strong>
              <span class="bh-audit-meta">{rec.actor} · {rec.executedAt.slice(0, 16).replace('T', ' ')}</span>
            </div>
            {#if !rec.revertedAt}
              <button
                type="button"
                class="bh-btn bh-btn-ghost bh-btn-sm"
                disabled={busyAction}
                onclick={() => void handleUndo(rec.id)}
                data-testid="audit-undo-btn"
              >
                Revertir
              </button>
            {:else}
              <span class="bh-reverted-tag">Revertido</span>
            {/if}
          </li>
        {/each}
      </ul>
    {:else if auditEntries.length === 0}
      <p class="bh-muted">Aún no hay operaciones registradas por agentes en este dispositivo.</p>
    {/if}
  </section>
</div>

<style>
  .bh-agent-page {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    max-width: 820px;
    margin: 0 auto;
    color: var(--swal-text, #1c1917);
  }
  .bh-page-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.75rem;
  }
  .bh-eyebrow {
    margin: 0;
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-h1 {
    margin: 0.2rem 0 0.35rem;
    font-size: 1.6rem;
    line-height: 1.2;
  }
  .bh-lead {
    margin: 0;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
    max-width: 60ch;
    font-size: 0.94rem;
  }
  .bh-status-pill {
    padding: 0.3rem 0.75rem;
    border-radius: 999px;
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
    font-weight: 700;
    font-size: 0.8rem;
  }
  .bh-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    padding: 0.75rem 0.95rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-size: 0.9rem;
    border: 1px solid var(--swal-border-strong, #d6d3cd);
  }
  .bh-banner-ok {
    background: rgba(22, 163, 74, 0.12);
    border-color: #16a34a;
  }
  .bh-banner-error {
    background: rgba(220, 38, 38, 0.12);
    border-color: #dc2626;
  }
  .bh-banner-info {
    background: var(--swal-surface, #fff);
  }
  .bh-card {
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius, 12px);
    padding: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }
  .bh-card h2,
  .bh-section-title {
    margin: 0;
    font-size: 1.1rem;
  }
  .bh-subhead {
    margin: 0.25rem 0 0;
    font-size: 0.95rem;
  }
  .bh-card-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }
  .bh-links-inline {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    font-size: 0.85rem;
  }
  .bh-links-inline a {
    color: var(--swal-text, #1c1917);
    text-decoration: underline;
  }
  .bh-action-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    align-items: center;
  }
  .bh-import-box,
  .bh-preset-row,
  .bh-stack {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .bh-label {
    font-size: 0.88rem;
    font-weight: 600;
  }
  .bh-textarea,
  .bh-select {
    width: 100%;
    box-sizing: border-box;
    padding: 0.65rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-border-strong, var(--swal-border, #d6d3cd));
    background: var(--swal-bg, #faf8f5);
    color: var(--swal-text, #1c1917);
    font-family: var(--swal-font-mono, monospace);
    font-size: 0.85rem;
  }
  .bh-select {
    font-family: inherit;
    min-height: 44px;
  }
  .bh-btn {
    min-height: 44px;
    padding: 0.5rem 0.95rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-weight: 600;
    font-size: 0.9rem;
    cursor: pointer;
    border: 1px solid transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .bh-btn-sm {
    min-height: 36px;
    padding: 0.3rem 0.7rem;
    font-size: 0.82rem;
  }
  .bh-btn-primary {
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
  }
  .bh-btn-ghost {
    background: transparent;
    color: var(--swal-text, #1c1917);
    border-color: var(--swal-border-strong, var(--swal-text-muted, #78716c));
  }
  .bh-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .bh-file-btn {
    position: relative;
  }
  .bh-issues-box {
    padding: 0.8rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid #dc2626;
    background: rgba(220, 38, 38, 0.08);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .bh-issues-list {
    margin: 0;
    padding-left: 1.15rem;
    font-size: 0.84rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .bh-suggestions {
    font-weight: 600;
  }
  .bh-hw-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 0.65rem;
    padding: 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-meta-label {
    display: block;
    font-size: 0.76rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-muted {
    margin: 0;
    font-size: 0.88rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-progress-wrap {
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius-sm, 8px);
    overflow: hidden;
    background: var(--swal-bg, #f7f5f0);
    padding: 0.45rem 0.65rem;
  }
  .bh-progress-bar {
    height: 6px;
    border-radius: 999px;
    background: var(--swal-text, #1c1917);
    margin-bottom: 0.35rem;
  }
  .bh-progress-text {
    font-size: 0.8rem;
  }
  .bh-audit-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .bh-audit-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.6rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-audit-meta {
    display: block;
    font-size: 0.78rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-reverted-tag {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
</style>
