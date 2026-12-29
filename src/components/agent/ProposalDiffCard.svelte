<script lang="ts">
  import type { AgentProposal } from '../../lib/agent-kit/types';
  import { formatDiffBadge } from '../../lib/biohuman-agent/ui-helpers';

  interface Props {
    proposal: AgentProposal;
    busy?: boolean;
    collisionStrategy?: 'copy' | 'replace';
    onCollisionStrategyChange?: (strategy: 'copy' | 'replace') => void;
    onApprove?: (proposalId: string, strategy: 'copy' | 'replace') => void | Promise<void>;
    onReject?: (proposalId: string) => void | Promise<void>;
  }

  let {
    proposal,
    busy = false,
    collisionStrategy = 'copy',
    onCollisionStrategyChange,
    onApprove,
    onReject,
  }: Props = $props();

  let localStrategy = $state<'copy' | 'replace'>('copy');

  $effect(() => {
    localStrategy = collisionStrategy;
  });

  function selectStrategy(next: 'copy' | 'replace') {
    localStrategy = next;
    onCollisionStrategyChange?.(next);
  }

  function originLabel(origin: AgentProposal['origin']): string {
    switch (origin) {
      case 'json-import':
        return 'JSON externo';
      case 'local-ai':
        return 'IA Local';
      case 'mcp':
        return 'MCP';
      case 'ui':
        return 'Manual';
      default:
        return 'Sistema';
    }
  }
</script>

<article class="bh-diff-card" data-testid="proposal-diff-card" data-proposal-id={proposal.id}>
  <header class="bh-diff-header">
    <div>
      <div class="bh-diff-badges">
        <span class="bh-pill bh-pill-origin">{originLabel(proposal.origin)}</span>
        <span class="bh-pill bh-pill-actor">{proposal.actor}</span>
        {#if proposal.diff.hasCollisions}
          <span class="bh-pill bh-pill-warn">ID existente</span>
        {/if}
      </div>
      <h3 class="bh-diff-title">{proposal.diff.title}</h3>
      <p class="bh-diff-summary">{proposal.diff.summary}</p>
    </div>
  </header>

  {#if proposal.diff.warnings.length > 0}
    <div class="bh-diff-warnings" role="status">
      {#each proposal.diff.warnings as warn}
        <p class="bh-diff-warning-line">{warn}</p>
      {/each}
    </div>
  {/if}

  {#if proposal.diff.hasCollisions}
    <fieldset class="bh-collision-box">
      <legend>Si ya existe una rutina con el mismo ID:</legend>
      <label class="bh-radio">
        <input
          type="radio"
          name={`col-${proposal.id}`}
          value="copy"
          checked={localStrategy === 'copy'}
          onchange={() => selectStrategy('copy')}
          disabled={busy}
        />
        <span>Crear copia nueva (no sobrescribe)</span>
      </label>
      <label class="bh-radio">
        <input
          type="radio"
          name={`col-${proposal.id}`}
          value="replace"
          checked={localStrategy === 'replace'}
          onchange={() => selectStrategy('replace')}
          disabled={busy}
        />
        <span>Reemplazar rutina existente (con Deshacer)</span>
      </label>
    </fieldset>
  {/if}

  <ul class="bh-diff-list">
    {#each proposal.diff.items as item}
      {@const badge = formatDiffBadge(item.op)}
      <li class="bh-diff-item">
        <span class={`bh-op bh-op-${badge.tone}`} aria-label={badge.label}>{badge.symbol}</span>
        <div class="bh-diff-item-body">
          <div class="bh-diff-item-head">
            <strong>{item.label}</strong>
            <code class="bh-code-id">{item.entityId}</code>
          </div>
          <p class="bh-diff-item-summary">{item.summary}</p>
          {#if item.details && item.details.length > 0}
            <ul class="bh-diff-sublist">
              {#each item.details.slice(0, 8) as line}
                <li>{line}</li>
              {/each}
              {#if item.details.length > 8}
                <li class="bh-more">+{item.details.length - 8} ejercicios más</li>
              {/if}
            </ul>
          {/if}
        </div>
      </li>
    {/each}
  </ul>

  {#if proposal.status === 'pending'}
    <footer class="bh-diff-actions">
      <button
        type="button"
        class="bh-btn bh-btn-primary"
        data-testid="proposal-approve-btn"
        disabled={busy}
        onclick={() => onApprove?.(proposal.id, localStrategy)}
      >
        {busy ? 'Aplicando...' : 'Aplicar cambios'}
      </button>
      <button
        type="button"
        class="bh-btn bh-btn-ghost"
        data-testid="proposal-reject-btn"
        disabled={busy}
        onclick={() => onReject?.(proposal.id)}
      >
        Descartar
      </button>
    </footer>
  {:else}
    <p class="bh-resolved-note">Estado: <strong>{proposal.status}</strong></p>
  {/if}
</article>

<style>
  .bh-diff-card {
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border-strong, var(--swal-border, #d6d3cd));
    border-radius: var(--swal-radius, 12px);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    color: var(--swal-text, #1c1917);
  }
  .bh-diff-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-bottom: 0.4rem;
  }
  .bh-pill {
    font-size: 0.75rem;
    font-weight: 600;
    padding: 0.15rem 0.55rem;
    border-radius: 999px;
    border: 1px solid var(--swal-border, #d6d3cd);
    background: var(--swal-bg, #f7f5f0);
    color: var(--swal-text, #1c1917);
  }
  .bh-pill-warn {
    border-color: #b45309;
    color: #92400e;
    background: rgba(245, 158, 11, 0.14);
  }
  :global(:root[data-theme='dark']) .bh-pill-warn {
    color: #fcd34d;
    border-color: #f59e0b;
  }
  .bh-diff-title {
    margin: 0;
    font-size: 1.05rem;
    line-height: 1.3;
  }
  .bh-diff-summary {
    margin: 0.25rem 0 0;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
    font-size: 0.9rem;
  }
  .bh-diff-warnings {
    padding: 0.65rem 0.8rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid #d97706;
    background: rgba(245, 158, 11, 0.1);
    font-size: 0.85rem;
  }
  .bh-diff-warning-line {
    margin: 0;
  }
  .bh-collision-box {
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius-sm, 8px);
    padding: 0.65rem 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    margin: 0;
    font-size: 0.88rem;
  }
  .bh-collision-box legend {
    font-weight: 600;
    padding: 0 0.25rem;
  }
  .bh-radio {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 36px;
    cursor: pointer;
  }
  .bh-diff-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .bh-diff-item {
    display: flex;
    gap: 0.65rem;
    align-items: flex-start;
    padding: 0.6rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-op {
    flex: 0 0 1.65rem;
    height: 1.65rem;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-family: var(--swal-font-mono, monospace);
    font-size: 0.9rem;
  }
  .bh-op-ok {
    background: rgba(22, 163, 74, 0.16);
    color: #15803d;
  }
  .bh-op-info {
    background: rgba(37, 99, 235, 0.15);
    color: #1d4ed8;
  }
  .bh-op-warn {
    background: rgba(217, 119, 6, 0.18);
    color: #b45309;
  }
  .bh-op-danger {
    background: rgba(220, 38, 38, 0.16);
    color: #b91c1c;
  }
  :global(:root[data-theme='dark']) .bh-op-ok { color: #86efac; }
  :global(:root[data-theme='dark']) .bh-op-info { color: #93c5fd; }
  :global(:root[data-theme='dark']) .bh-op-warn { color: #fcd34d; }
  :global(:root[data-theme='dark']) .bh-op-danger { color: #fca5a5; }
  .bh-diff-item-body {
    min-width: 0;
    flex: 1;
  }
  .bh-diff-item-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.45rem;
  }
  .bh-code-id {
    font-family: var(--swal-font-mono, monospace);
    font-size: 0.78rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
    word-break: break-all;
  }
  .bh-diff-item-summary {
    margin: 0.2rem 0 0;
    font-size: 0.85rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-diff-sublist {
    margin: 0.35rem 0 0;
    padding-left: 1.1rem;
    font-size: 0.8rem;
    font-family: var(--swal-font-mono, monospace);
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-more {
    font-family: var(--swal-font, sans-serif);
    font-style: italic;
  }
  .bh-diff-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    padding-top: 0.25rem;
  }
  .bh-btn {
    min-height: 44px;
    padding: 0.55rem 1rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-weight: 600;
    font-size: 0.92rem;
    cursor: pointer;
    border: 1px solid transparent;
    transition: opacity 0.15s ease;
  }
  .bh-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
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
  .bh-resolved-note {
    margin: 0;
    font-size: 0.85rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
</style>
