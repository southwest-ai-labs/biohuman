<script lang="ts">
  import type { Snippet } from 'svelte';
  // Empty states are part of the design system: a heading, one honest sentence and, when it
  // helps, a single action. No fake data and no decorative filler.
  let { title, body = '', children }:{ title:string; body?:string; children?:Snippet } = $props();
</script>

<div class="empty">
  <h3>{title}</h3>
  {#if body}<p class="muted">{body}</p>{/if}
  {#if children}<div class="row">{@render children()}</div>{/if}
</div>

<style>
  .empty{display:grid;gap:.5rem;padding:1rem;border:1px dashed var(--swal-border-strong);border-radius:var(--swal-radius-sm,8px)}
  .empty h3,.empty p{margin:0}
</style>
