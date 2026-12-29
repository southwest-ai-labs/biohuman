<script lang="ts">
  import type { Snippet } from 'svelte';
  // One notice component for every screen: errors announce themselves, everything else is a
  // polite status. Screen readers get the same information sighted users get.
  let { tone = 'info', message = '', children }:{ tone?:'info'|'error'|'success'; message?:string; children?:Snippet } = $props();
</script>

{#if message || children}
  <div class="notice {tone}" role={tone === 'error' ? 'alert' : 'status'}>
    {#if message}<p>{message}</p>{/if}
    {@render children?.()}
  </div>
{/if}

<style>
  .notice{border:1px solid var(--swal-border-strong);border-radius:var(--swal-radius-sm,8px);padding:.75rem 1rem;background:var(--swal-surface)}
  .notice p{margin:0}
  .notice.error{border-color:var(--swal-text);border-style:dashed}
  .notice.success{border-color:var(--swal-accent)}
</style>
