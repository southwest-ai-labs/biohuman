<script lang="ts">
  import { Card } from '@swal/ui';
  import type { Snippet } from 'svelte';
  // Shared surface for every screen: one @swal/ui Card, one heading order, one action row.
  let { title = '', eyebrow = '', children, actions }:{ title?:string; eyebrow?:string; children?:Snippet; actions?:Snippet } = $props();
</script>

<Card variant="default" padding="lg" class="bh-panel">
  {#if eyebrow}<p class="eyebrow">{eyebrow}</p>{/if}
  {#if title || actions}
    <div class="row between">
      {#if title}<h2>{title}</h2>{/if}
      {#if actions}<div class="row">{@render actions()}</div>{/if}
    </div>
  {/if}
  {@render children?.()}
</Card>

<style>
  .bh-panel{display:grid;gap:1rem}
  h2{margin:0}
</style>
