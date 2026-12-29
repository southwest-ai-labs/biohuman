<script lang="ts">
  import { onMount } from 'svelte';
  import type { RuntimeSnapshot } from '../../lib/agent-kit/runtime/types';
  import type { AgentProposal } from '../../lib/agent-kit/types';
  import { createBiohumanAgentRuntime } from '../../lib/biohuman-agent/runtime';
  import { hydrateCustomExercisesIntoCatalogue } from '../../lib/biohuman-agent/store-adapter';
  import type { AgentProgram, AgentRoutineV2 } from '../../lib/biohuman-agent/types';
  import { ruleAdvice, type Advice } from '../../lib/localAi/rules';
  import AgentBar from './AgentBar.svelte';
  import ProposalDiffCard from './ProposalDiffCard.svelte';

  interface Props {
    onDataChanged?: () => void | Promise<void>;
  }

  let { onDataChanged }: Props = $props();

  const runtime = createBiohumanAgentRuntime();
  const { registry, router, domainPort } = runtime;

  let runtimeSnap = $state<RuntimeSnapshot>(router.getSnapshot());
  let routines = $state<AgentRoutineV2[]>([]);
  let activeProgram = $state<AgentProgram | undefined>(undefined);
  let pendingProposals = $state<AgentProposal[]>([]);
  let sessions7d = $state(0);
  let totalSets7d = $state(0);
  let advice = $state<Advice[]>([]);
  let busy = $state(false);
  let banner = $state<string | null>(null);

  const featuredRoutine = $derived(routines[0] ?? null);

  async function refresh() {
    await hydrateCustomExercisesIntoCatalogue();
    const [rtList, prog, propsList, hist] = await Promise.all([
      domainPort.listRoutines(),
      domainPort.getActiveProgram(),
      registry.listProposals('pending'),
      domainPort.getHistorySummary(7),
    ]);
    routines = rtList;
    activeProgram = prog;
    pendingProposals = propsList;
    sessions7d = hist.totalSessions;
    totalSets7d = hist.totalSets;
    advice = ruleAdvice({ sessionsLast7d: hist.totalSessions, setsByMuscleGroup: {} });
  }

  onMount(() => {
    const unsub = router.subscribe((s) => {
      runtimeSnap = s;
    });
    void router.probe();
    void refresh();
    return () => {
      unsub();
      router.dispose();
    };
  });

  async function handleApprove(proposalId: string, strategy: 'copy' | 'replace') {
    busy = true;
    try {
      const target = pendingProposals.find((p) => p.id === proposalId);
      if (target && typeof target.input === 'object' && target.input !== null) {
        (target.input as { collisionStrategy?: 'copy' | 'replace' }).collisionStrategy = strategy;
      }
      const res = await registry.approveProposal(proposalId, domainPort, 'user');
      if (res.status === 'ok') {
        banner = 'Propuesta aplicada a tu plan local.';
        await refresh();
        await onDataChanged?.();
      }
    } finally {
      busy = false;
    }
  }

  async function handleReject(proposalId: string) {
    busy = true;
    try {
      await registry.rejectProposal(proposalId, 'Descartado desde Hoy', 'user');
      await refresh();
    } finally {
      busy = false;
    }
  }
</script>

<section class="bh-today" data-testid="today-agentic-view">
  <div class="bh-hero-card">
    <div class="bh-hero-top">
      <div>
        <p class="bh-eyebrow">Hoy · BioHuman</p>
        <h1 class="bh-hero-title">
          {featuredRoutine ? featuredRoutine.name : 'Listo para entrenar'}
        </h1>
        <p class="bh-hero-sub">
          {#if featuredRoutine}
            {featuredRoutine.items.length} ejercicios · {activeProgram ? activeProgram.name : featuredRoutine.kind}
          {:else}
            Importa una rutina desde un agente en /agente o crea una en Plan.
          {/if}
        </p>
      </div>
      <div class="bh-stat-box">
        <span class="bh-stat-num">{sessions7d}</span>
        <span class="bh-stat-label">sesiones / 7d · {totalSets7d} series</span>
      </div>
    </div>

    {#if advice.length > 0}
      <p class="bh-advice">{advice[0].text}</p>
    {/if}

    <div class="bh-hero-actions">
      <a class="bh-cta bh-cta-primary" href="/entrenar">Iniciar entrenamiento</a>
      <a class="bh-cta bh-cta-ghost" href="/agente">Importar plan con Agente</a>
      <a class="bh-cta bh-cta-ghost" href="/postura">Laboratorio de Postura</a>
      <a class="bh-cta bh-cta-ghost" href="/biblioteca">Biblioteca (302)</a>
    </div>
  </div>

  {#if banner}
    <p class="bh-today-banner" role="status">{banner}</p>
  {/if}

  {#if pendingProposals.length > 0}
    <div class="bh-proposals-stack">
      <h2 class="bh-h2">Propuestas por aprobar ({pendingProposals.length})</h2>
      {#each pendingProposals as proposal (proposal.id)}
        <ProposalDiffCard
          {proposal}
          {busy}
          onApprove={handleApprove}
          onReject={handleReject}
        />
      {/each}
    </div>
  {/if}

  <AgentBar
    mode="home"
    activeTier={runtimeSnap.activeTier}
    loadedPresetId={runtimeSnap.loadedPresetId}
    onSubmitIntent={(text) => runtime.runIntent(text)}
    onProposalCreated={() => void refresh()}
  />
</section>

<style>
  .bh-today {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    max-width: 820px;
    margin: 0 auto 1.25rem;
    color: var(--swal-text, #1c1917);
  }
  .bh-hero-card {
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius, 12px);
    padding: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }
  .bh-hero-top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.75rem;
    align-items: flex-start;
  }
  .bh-eyebrow {
    margin: 0;
    font-size: 0.76rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-hero-title {
    margin: 0.2rem 0 0.2rem;
    font-size: 1.45rem;
    line-height: 1.2;
  }
  .bh-hero-sub {
    margin: 0;
    font-size: 0.9rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-stat-box {
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius-sm, 8px);
    padding: 0.5rem 0.75rem;
    text-align: right;
  }
  .bh-stat-num {
    display: block;
    font-size: 1.3rem;
    font-weight: 700;
    font-family: var(--swal-font-mono, monospace);
  }
  .bh-stat-label {
    font-size: 0.75rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-advice {
    margin: 0;
    font-size: 0.88rem;
    padding: 0.55rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-hero-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
  }
  .bh-cta {
    min-height: 44px;
    padding: 0.55rem 0.95rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-weight: 600;
    font-size: 0.9rem;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid transparent;
  }
  .bh-cta-primary {
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
  }
  .bh-cta-ghost {
    background: transparent;
    color: var(--swal-text, #1c1917);
    border-color: var(--swal-border-strong, var(--swal-text-muted, #78716c));
  }
  .bh-today-banner {
    margin: 0;
    padding: 0.65rem 0.85rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: rgba(22, 163, 74, 0.12);
    border: 1px solid #16a34a;
    font-size: 0.88rem;
  }
  .bh-proposals-stack {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }
  .bh-h2 {
    margin: 0;
    font-size: 1.05rem;
  }
</style>
