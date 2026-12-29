<script lang="ts">
  import type { AgentCustomExercise, AgentProgram, AgentRoutineV2 } from '../../lib/biohuman-agent/types';
  import { serializeRoutinePlanJson, slugifyFilename } from '../../lib/biohuman-agent/ui-helpers';

  interface Props {
    routines: readonly AgentRoutineV2[];
    customExercises?: AgentCustomExercise[];
    program?: AgentProgram;
    label?: string;
    compact?: boolean;
  }

  let {
    routines,
    customExercises = [],
    program,
    label = 'Exportar JSON',
    compact = false,
  }: Props = $props();

  let feedback = $state<string | null>(null);

  function buildJson(): string {
    const summary =
      routines.length === 1
        ? `Rutina "${routines[0].name}" exportada desde BioHuman.`
        : `Exportación de ${routines.length} rutinas desde BioHuman.`;
    return serializeRoutinePlanJson(routines, { customExercises, program, summary });
  }

  async function copyJson() {
    if (routines.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildJson());
      feedback = 'JSON copiado';
      setTimeout(() => {
        feedback = null;
      }, 2200);
    } catch {
      downloadJson();
    }
  }

  function downloadJson() {
    if (routines.length === 0) return;
    const content = buildJson();
    const baseName =
      routines.length === 1 ? slugifyFilename(routines[0].name) : 'biohuman-rutinas';
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}.agent-plan.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    feedback = 'Descargado';
    setTimeout(() => {
      feedback = null;
    }, 2200);
  }
</script>

<span class="bh-export-wrap">
  <button
    type="button"
    class="bh-export-btn"
    class:bh-export-compact={compact}
    disabled={routines.length === 0}
    onclick={() => void copyJson()}
    data-testid="routine-export-copy"
  >
    {feedback ?? label}
  </button>
  <button
    type="button"
    class="bh-export-btn bh-export-dl"
    class:bh-export-compact={compact}
    disabled={routines.length === 0}
    onclick={downloadJson}
    title="Descargar archivo .json"
    aria-label="Descargar JSON"
    data-testid="routine-export-download"
  >
    ↓ .json
  </button>
</span>

<style>
  .bh-export-wrap {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
  }
  .bh-export-btn {
    min-height: 40px;
    padding: 0.35rem 0.7rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-border-strong, var(--swal-text-muted, #78716c));
    background: transparent;
    color: var(--swal-text, #1c1917);
    font-size: 0.84rem;
    font-weight: 600;
    cursor: pointer;
  }
  .bh-export-compact {
    min-height: 36px;
    padding: 0.25rem 0.55rem;
    font-size: 0.8rem;
  }
  .bh-export-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>
