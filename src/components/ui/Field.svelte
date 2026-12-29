<script lang="ts">
  import type { Snippet } from 'svelte';
  // A form field with the label, hint and error wired to the control through aria-describedby.
  // The control arrives as a named snippet so every caller gets the same a11y contract,
  // including native <select> and <textarea>, which the @swal/ui Input primitive does not cover.
  type Control = { id:string; 'aria-describedby'?:string; 'aria-invalid'?:true };
  let { label, id, hint = '', error = '', optional = false, control }:
    { label:string; id:string; hint?:string; error?:string; optional?:boolean; control:Snippet<[Control]> } = $props();
  const describedBy = $derived([hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined);
</script>

<div class="field">
  <label for={id}>{label}{#if optional}<span class="muted"> · opcional / optional</span>{/if}</label>
  {@render control({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
  {#if hint}<small id="{id}-hint" class="muted">{hint}</small>{/if}
  {#if error}<small id="{id}-error" class="field-error" role="alert">{error}</small>{/if}
</div>

<style>
  .field{display:grid;gap:.4rem}
  .field label{display:block;font-size:.8rem;color:var(--swal-text-secondary)}
  .field-error{color:var(--swal-text);text-decoration:underline;text-decoration-style:dotted}
</style>
