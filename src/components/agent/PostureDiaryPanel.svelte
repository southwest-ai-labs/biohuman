<script lang="ts">
  import {
    computePostureTrend,
    type MetricDelta,
    type PostureDiaryEntry,
  } from '../../lib/agent-kit/vision/posture-diary';

  interface Props {
    entries: readonly PostureDiaryEntry[];
    onDelete?: (entryId: string) => void | Promise<void>;
  }

  let { entries, onDelete }: Props = $props();
  let confirmDeleteId = $state<string | null>(null);

  const trend = $derived(computePostureTrend(entries));

  function formatDelta(d: MetricDelta): string {
    if (d.deltaDeg === null) return 'Sin comparativa aún';
    const sign = d.deltaDeg > 0 ? '+' : '';
    const suffix =
      d.direction === 'improved'
        ? ' (más alineado)'
        : d.direction === 'regressed'
          ? ' (más inclinado)'
          : ' (estable)';
    return `${d.baseline}° → ${d.latest}° (${sign}${d.deltaDeg}°)${suffix}`;
  }
</script>

<section class="bh-diary-card" aria-labelledby="sec-diary-title" data-testid="posture-diary-panel">
  <header class="bh-diary-head">
    <div>
      <h2 id="sec-diary-title">Diario Postural Local ({entries.length})</h2>
      <p class="bh-muted">
        Guarda tomas cada 2–4 semanas para medir tu evolución real. Vive solo en tu dispositivo (incluido en tu backup cifrado <code>@swal/vault</code>, excluido de MCP cloud).
      </p>
    </div>
  </header>

  {#if entries.length >= 2}
    <div class="bh-trend-grid" data-testid="posture-trend-summary">
      <div class="bh-trend-box">
        <span>Evolución cuello ({trend.daysBetween} días)</span>
        <strong class={`bh-dir-${trend.cranioCervical.direction}`}>
          {formatDelta(trend.cranioCervical)}
        </strong>
      </div>
      <div class="bh-trend-box">
        <span>Simetría hombros</span>
        <strong class={`bh-dir-${trend.shoulderSlope.direction}`}>
          {formatDelta(trend.shoulderSlope)}
        </strong>
      </div>
      <div class="bh-trend-box">
        <span>Inclinación tronco</span>
        <strong class={`bh-dir-${trend.trunkLean.direction}`}>
          {formatDelta(trend.trunkLean)}
        </strong>
      </div>
    </div>
  {/if}

  {#if entries.length === 0}
    <p class="bh-muted">
      Aún no has guardado registros en tu diario postural. Completa una captura arriba y pulsa <strong>"Guardar en Diario Postural"</strong>.
    </p>
  {:else}
    <ul class="bh-diary-list" data-testid="posture-diary-list">
      {#each entries as entry (entry.id)}
        <li class="bh-diary-item" data-testid="posture-diary-entry">
          {#if entry.blurredThumbnail}
            <img
              class="bh-diary-thumb"
              src={entry.blurredThumbnail}
              alt={`Miniatura difuminada del ${entry.recordedAt.slice(0, 10)}`}
            />
          {/if}
          <div class="bh-diary-body">
            <div class="bh-diary-meta">
              <strong>{entry.recordedAt.slice(0, 10)}</strong>
              <span class="bh-pill">
                {entry.mode === 'static-posture' ? 'Postura estática' : entry.movementPreset ?? 'Dinámico'}
              </span>
              <span class="bh-pill">{entry.keyframeCount} fotos</span>
            </div>
            <p class="bh-diary-summary">{entry.summary}</p>
            {#if entry.notes}
              <p class="bh-diary-notes">{entry.notes}</p>
            {/if}
          </div>
          {#if onDelete}
            <div class="bh-diary-actions">
              {#if confirmDeleteId === entry.id}
                <button
                  type="button"
                  class="bh-btn bh-btn-danger bh-btn-sm"
                  onclick={() => {
                    confirmDeleteId = null;
                    void onDelete(entry.id);
                  }}
                  data-testid="diary-confirm-delete-btn"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  class="bh-btn bh-btn-ghost bh-btn-sm"
                  onclick={() => (confirmDeleteId = null)}
                >
                  Cancelar
                </button>
              {:else}
                <button
                  type="button"
                  class="bh-btn bh-btn-ghost bh-btn-sm"
                  onclick={() => (confirmDeleteId = entry.id)}
                  data-testid="diary-delete-btn"
                >
                  Eliminar
                </button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .bh-diary-card {
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius, 12px);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    color: var(--swal-text, #1c1917);
  }
  .bh-diary-head h2 {
    margin: 0 0 0.25rem;
    font-size: 1.05rem;
  }
  .bh-muted {
    margin: 0;
    font-size: 0.86rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-trend-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 0.55rem;
  }
  .bh-trend-box {
    padding: 0.65rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.82rem;
  }
  .bh-trend-box span {
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-dir-improved {
    color: #15803d;
  }
  .bh-dir-regressed {
    color: #b45309;
  }
  :global(:root[data-theme='dark']) .bh-dir-improved {
    color: #86efac;
  }
  :global(:root[data-theme='dark']) .bh-dir-regressed {
    color: #fcd34d;
  }
  .bh-diary-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .bh-diary-item {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
    padding: 0.65rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-diary-thumb {
    width: 54px;
    height: 70px;
    object-fit: cover;
    border-radius: 6px;
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-diary-body {
    flex: 1;
    min-width: 180px;
  }
  .bh-diary-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    margin-bottom: 0.2rem;
  }
  .bh-pill {
    font-size: 0.72rem;
    padding: 0.1rem 0.45rem;
    border-radius: 999px;
    border: 1px solid var(--swal-border, #d6d3cd);
    background: var(--swal-surface, #fff);
  }
  .bh-diary-summary {
    margin: 0;
    font-size: 0.85rem;
    font-family: var(--swal-font-mono, monospace);
  }
  .bh-diary-notes {
    margin: 0.2rem 0 0;
    font-size: 0.82rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-diary-actions {
    display: flex;
    gap: 0.4rem;
  }
  .bh-btn {
    min-height: 36px;
    padding: 0.3rem 0.65rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-weight: 600;
    font-size: 0.8rem;
    cursor: pointer;
    border: 1px solid transparent;
  }
  .bh-btn-ghost {
    background: transparent;
    color: var(--swal-text, #1c1917);
    border-color: var(--swal-text-secondary, var(--swal-text-muted, #78716c));
  }
  .bh-btn-danger {
    background: #b91c1c;
    color: #fff;
  }
</style>
