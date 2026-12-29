<script lang="ts">
  import { displayScale, effortHistogram, effortSummary, effortColor, MIN_RATED, scaleName, toScale } from '../lib/domain/effort';
  import { effortStateFromSessions } from '../lib/domain/session-effort';
  import type { TrainingSession } from '../lib/model/types';

  let { sessions, language = 'es', preferredScale = 'rir' }: { sessions: TrainingSession[]; language?: 'es' | 'en'; preferredScale?: 'rir' | 'rpe' } = $props();
  let days = $state(30);
  const t = (es: string, en: string) => language === 'es' ? es : en;
  const state = $derived(effortStateFromSessions(sessions));
  const summary = $derived(effortSummary(state, days));
  const buckets = $derived(effortHistogram(state, days));
  const scale = $derived(summary.rated > 0 ? preferredScale : displayScale(state));
  const average = $derived(summary.avg === null ? null : toScale(scale, summary.avg));
  const ratedLabel = (rated: number, done: number) => t(`${rated} de ${done} series puntuadas`, `${rated} of ${done} sets rated`);
</script>

<section class="panel effort-progress stack" aria-labelledby="effort-progress-title">
  <header class="row between">
    <div><p class="eyebrow">{t('ESFUERZO POR SERIE','SET EFFORT')}</p><h2 id="effort-progress-title">{t('Esfuerzo de entrenamiento','Training effort')}</h2></div>
    <label>{t('Periodo','Period')}<select bind:value={days} aria-label={t('Periodo del esfuerzo','Effort period')}>
      <option value={7}>{t('7 días','7 days')}</option>
      <option value={30}>{t('30 días','30 days')}</option>
      <option value={90}>{t('90 días','90 days')}</option>
      <option value={0}>{t('Todo','All time')}</option>
    </select></label>
  </header>

  {#if summary.rated === 0}
    <p class="muted">{t('No hay puntuaciones RIR/RPE en este periodo. Regístralas por serie para ver la distribución. Se calcula en este dispositivo.','There are no RIR/RPE ratings in this period. Log them per set to see the distribution. This is calculated on this device.')}</p>
  {:else}
    <dl class="summary">
      <div><dt>{t('Promedio','Average')}</dt><dd>{average === null ? t(`Disponible tras ${MIN_RATED} puntuaciones`, `Available after ${MIN_RATED} ratings`) : `${scaleName(scale)} ${average.toFixed(1)}`}</dd></div>
      <div><dt>{t('Esfuerzo alto (≤3 RIR)','High effort (≤3 RIR)')}</dt><dd>{summary.hardPct === null ? '—' : `${Math.round(summary.hardPct * 100)}%`}</dd></div>
      <div><dt>{t('Cobertura','Coverage')}</dt><dd>{ratedLabel(summary.rated, summary.done)}</dd></div>
    </dl>
    <ul class="distribution" aria-label={t('Distribución de esfuerzo en RIR','Effort distribution in RIR')}>
      {#each buckets as bucket (bucket.rir)}
        {@const label = bucket.tail ? '4+' : String(bucket.rir)}
        <li>
          <div class="row between"><span>{label} RIR</span><span>{bucket.n} · {Math.round(bucket.pct * 100)}%</span></div>
          <div class="track" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(bucket.pct * 100)} aria-label={t(`${bucket.n} series con ${label} RIR`, `${bucket.n} sets at ${label} RIR`)}>
            <span class="bar" style={`--effort-color:${effortColor(bucket.rir)};width:${bucket.pct * 100}%`}></span>
          </div>
        </li>
      {/each}
    </ul>
    <small class="muted">{t('RPE se convierte a RIR para combinar el historial. El promedio aparece desde 5 series puntuadas.','RPE is converted to RIR to combine history. The average appears after 5 rated sets.')}</small>
  {/if}
</section>

<style>
  .stack{display:grid;gap:1rem}.row{display:flex;align-items:center;gap:1rem}.between{justify-content:space-between}h2,p{margin:0}.eyebrow{font-size:.68rem;letter-spacing:.14em;color:var(--swal-text-secondary)}label{display:grid;gap:.3rem;font-size:.78rem;color:var(--swal-text-secondary)}select{min-height:44px;padding:.55rem .75rem;border:1px solid var(--swal-border-strong);border-radius:var(--swal-radius-sm,8px);background:var(--swal-surface);color:var(--swal-text)}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:.75rem}.summary div{padding:.75rem;border:1px solid var(--swal-border);border-radius:var(--swal-radius-sm,8px)}dt,.muted{color:var(--swal-text-secondary);font-size:.8rem}dd{margin:.35rem 0 0;font-weight:650}.distribution{list-style:none;padding:0;margin:0;display:grid;gap:.65rem}.distribution li{display:grid;gap:.25rem;font-size:.82rem}.track{height:.55rem;background:var(--swal-hover);border-radius:999px;overflow:hidden}.bar{display:block;height:100%;border-radius:inherit;background:var(--effort-color)}@media(max-width:480px){header.row{align-items:flex-start;flex-direction:column}.summary{grid-template-columns:1fr}}
</style>
