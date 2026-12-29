<script lang="ts">
  import { Button, Modal } from '@swal/ui';
  // Shared confirmation dialog: irreversible actions get a real dialog with a named
  // consequence instead of a browser `confirm()` that cannot explain what will be lost.
  let { open = $bindable(false), title, body, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false, onconfirm }:
    { open?:boolean; title:string; body:string; confirmLabel?:string; cancelLabel?:string; danger?:boolean; onconfirm?:() => void } = $props();
</script>

<Modal bind:open {title} size="sm">
  <div class="stack">
    <p>{body}</p>
    <div class="row">
      <Button variant={danger ? 'danger' : 'primary'} onclick={() => { open = false; onconfirm?.(); }}>{confirmLabel}</Button>
      <Button variant="ghost" onclick={() => (open = false)}>{cancelLabel}</Button>
    </div>
  </div>
</Modal>
