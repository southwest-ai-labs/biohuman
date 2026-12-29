<script lang="ts">
  import { onMount } from 'svelte';
  import {
    DEFAULT_LOCAL_MCP_CONFIG,
    type LocalMcpClientConfig,
    type SyncPrivacyMode,
  } from '../../lib/agent-kit/auth/types';
  import {
    BIOHUMAN_MCP_SCOPES,
    buildMcpClientConfigSnippet,
    loadLocalMcpConfig,
    saveLocalMcpConfig,
  } from '../../lib/biohuman-agent/mcp-client';

  let config = $state<LocalMcpClientConfig>({ ...DEFAULT_LOCAL_MCP_CONFIG, connections: [] });
  let handleDraft = $state('');
  let notice = $state<string | null>(null);
  let showSnippet = $state(false);

  onMount(async () => {
    config = await loadLocalMcpConfig();
    handleDraft = config.userHandle ?? '';
  });

  async function persist(next: LocalMcpClientConfig, msg?: string) {
    config = next;
    await saveLocalMcpConfig(next);
    if (msg) notice = msg;
  }

  async function toggleAccountMode() {
    if (config.accountMode === 'local-only') {
      const cleanHandle = handleDraft.trim() || 'mi-boveda';
      await persist(
        { ...config, accountMode: 'swal-account', userHandle: cleanHandle },
        `Modo Cuenta SWAL opcional activado para @${cleanHandle}. Tus datos locales siguen intactos.`,
      );
    } else {
      await persist(
        { ...config, accountMode: 'local-only', masterEnabled: false },
        'Volviste a modo Local-Only. Acceso MCP remoto pausado; ningún dato local fue borrado.',
      );
    }
  }

  async function setPrivacyMode(mode: SyncPrivacyMode) {
    await persist(
      { ...config, privacyMode: mode },
      mode === 'strict-e2ee'
        ? 'Bóveda Estricta E2EE: solo agentes locales/Xavier con llave criptográfica swal-env/1.'
        : 'Sesión MCP Cloud acotada: sincroniza solo rutinas, programa y resumen (nunca Strava, PII ni datos médicos).',
    );
  }

  async function toggleMasterSwitch() {
    const nextEnabled = !config.masterEnabled;
    await persist(
      { ...config, masterEnabled: nextEnabled },
      nextEnabled
        ? 'Interruptor maestro MCP activado.'
        : 'Interruptor maestro MCP PAUSADO: todas las conexiones externas quedaron detenidas al instante.',
    );
  }

  async function revokeConnection(connId: string) {
    const now = new Date().toISOString();
    const nextConns = config.connections.map((c) =>
      c.id === connId ? { ...c, revokedAt: now } : c,
    );
    await persist({ ...config, connections: nextConns }, 'Conexión MCP revocada individualmente.');
  }

  async function copyMcpConfig() {
    const text = buildMcpClientConfigSnippet(config.mcpEndpointUrl, config.privacyMode);
    try {
      await navigator.clipboard.writeText(text);
      notice = 'Configuración MCP (Streamable HTTP + OAuth 2.1 PKCE) copiada al portapapeles.';
    } catch {
      showSnippet = true;
    }
  }
</script>

<div class="bh-mcp-panel" data-testid="mcp-connections-card">
  <div class="bh-mcp-row">
    <div>
      <span class="bh-mcp-eyebrow">Registro Opcional · OAuth 2.1 PKCE</span>
      <p class="bh-mcp-mode">
        Estado:
        <strong>
          {config.accountMode === 'local-only'
            ? 'Anónimo Local-Only (sin cuenta)'
            : `Cuenta SWAL opcional (@${config.userHandle ?? 'usuario'})`}
        </strong>
      </p>
    </div>
    <button
      type="button"
      class="bh-btn bh-btn-ghost bh-btn-sm"
      onclick={() => void toggleAccountMode()}
      data-testid="mcp-toggle-account-btn"
    >
      {config.accountMode === 'local-only' ? 'Activar registro opcional' : 'Volver a Local-Only'}
    </button>
  </div>

  {#if config.accountMode === 'local-only'}
    <div class="bh-mcp-local-note">
      <label class="bh-mcp-label" for="bh-swal-handle">Alias opcional para tu bóveda SWAL (Passkeys en F5):</label>
      <input
        id="bh-swal-handle"
        class="bh-mcp-input"
        type="text"
        bind:value={handleDraft}
        placeholder="ej. samuel"
      />
      <p class="bh-muted">
        BioHuman nunca te obliga a registrarte. Activa el registro solo si deseas que agentes externos (Gemini, Claude, ChatGPT, Xavier) entren por MCP a tu sesión con permisos granulares.
      </p>
    </div>
  {:else}
    <fieldset class="bh-privacy-group">
      <legend>Frontera de privacidad (ADR-003)</legend>
      <label class="bh-radio">
        <input
          type="radio"
          name="mcp-privacy-mode"
          value="strict-e2ee"
          checked={config.privacyMode === 'strict-e2ee'}
          onchange={() => void setPrivacyMode('strict-e2ee')}
        />
        <span><strong>Bóveda Estricta E2EE</strong> — Solo ciphertext <code>swal-env/1</code> (Xavier / agentes locales)</span>
      </label>
      <label class="bh-radio">
        <input
          type="radio"
          name="mcp-privacy-mode"
          value="scoped-mcp-cloud"
          checked={config.privacyMode === 'scoped-mcp-cloud'}
          onchange={() => void setPrivacyMode('scoped-mcp-cloud')}
        />
        <span><strong>Sesión MCP Cloud acotada</strong> — Rutinas y resumen de sesiones (excluye Strava, PII, notas privadas y salud médica)</span>
      </label>
    </fieldset>

    <div class="bh-mcp-row bh-mcp-kill-box">
      <div>
        <strong>Interruptor maestro MCP</strong>
        <p class="bh-muted">Detiene toda invocación externa al instante sin borrar tu historial ni auditoría.</p>
      </div>
      <button
        type="button"
        class="bh-btn"
        class:bh-btn-primary={!config.masterEnabled}
        class:bh-btn-ghost={config.masterEnabled}
        onclick={() => void toggleMasterSwitch()}
        data-testid="mcp-master-switch-btn"
      >
        {config.masterEnabled ? 'Pausar acceso MCP' : 'Habilitar acceso MCP'}
      </button>
    </div>

    <div class="bh-mcp-actions">
      <button type="button" class="bh-btn bh-btn-ghost bh-btn-sm" onclick={() => void copyMcpConfig()}>
        Copiar config MCP (JSON)
      </button>
      <button type="button" class="bh-btn bh-btn-ghost bh-btn-sm" onclick={() => (showSnippet = !showSnippet)}>
        {showSnippet ? 'Ocultar detalle' : 'Ver endpoint y scopes'}
      </button>
    </div>

    {#if showSnippet}
      <div class="bh-snippet-box">
        <pre class="bh-pre">{buildMcpClientConfigSnippet(config.mcpEndpointUrl, config.privacyMode)}</pre>
        <ul class="bh-scope-list">
          {#each BIOHUMAN_MCP_SCOPES as scope}
            <li><code>{scope.id}</code> — {scope.label}</li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if config.connections.length > 0}
      <ul class="bh-conn-list">
        {#each config.connections as conn (conn.id)}
          <li class="bh-conn-item">
            <div>
              <strong>{conn.clientName}</strong> · {conn.deviceLabel}
              <span class="bh-conn-meta">{conn.scopes.join(', ')}</span>
            </div>
            {#if !conn.revokedAt}
              <button
                type="button"
                class="bh-btn bh-btn-ghost bh-btn-sm"
                onclick={() => void revokeConnection(conn.id)}
              >
                Revocar
              </button>
            {:else}
              <span class="bh-conn-meta">Revocada</span>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="bh-muted">Sin agentes externos emparejados todavía.</p>
    {/if}
  {/if}

  {#if notice}
    <p class="bh-mcp-notice" role="status">{notice}</p>
  {/if}
</div>

<style>
  .bh-mcp-panel {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 0.85rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-bg, #f7f5f0);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-mcp-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.55rem;
  }
  .bh-mcp-eyebrow {
    font-size: 0.74rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-mcp-mode {
    margin: 0.15rem 0 0;
    font-size: 0.92rem;
  }
  .bh-mcp-local-note {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .bh-mcp-label {
    font-size: 0.84rem;
    font-weight: 600;
  }
  .bh-mcp-input {
    min-height: 42px;
    padding: 0.45rem 0.7rem;
    border-radius: var(--swal-radius-sm, 8px);
    border: 1px solid var(--swal-border-strong, var(--swal-border, #d6d3cd));
    background: var(--swal-surface, #fff);
    color: var(--swal-text, #1c1917);
    font-size: 0.9rem;
    max-width: 280px;
  }
  .bh-privacy-group {
    border: 1px solid var(--swal-border, #d6d3cd);
    border-radius: var(--swal-radius-sm, 8px);
    padding: 0.65rem 0.75rem;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    font-size: 0.86rem;
  }
  .bh-privacy-group legend {
    font-weight: 600;
    padding: 0 0.25rem;
  }
  .bh-radio {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    cursor: pointer;
  }
  .bh-mcp-kill-box {
    padding: 0.65rem 0.75rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-mcp-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .bh-snippet-box {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .bh-pre {
    margin: 0;
    padding: 0.65rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border, #d6d3cd);
    font-size: 0.78rem;
    overflow-x: auto;
  }
  .bh-scope-list,
  .bh-conn-list {
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.82rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .bh-conn-list {
    list-style: none;
    padding-left: 0;
  }
  .bh-conn-item {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.55rem 0.7rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: var(--swal-surface, #fff);
    border: 1px solid var(--swal-border, #d6d3cd);
  }
  .bh-conn-meta,
  .bh-muted {
    margin: 0;
    font-size: 0.82rem;
    color: var(--swal-text-secondary, var(--swal-text-muted, #57534e));
  }
  .bh-conn-meta {
    display: block;
  }
  .bh-mcp-notice {
    margin: 0;
    font-size: 0.84rem;
    padding: 0.5rem 0.65rem;
    border-radius: var(--swal-radius-sm, 8px);
    background: rgba(37, 99, 235, 0.1);
    border: 1px solid #2563eb;
  }
  .bh-btn {
    min-height: 44px;
    padding: 0.45rem 0.85rem;
    border-radius: var(--swal-radius-sm, 8px);
    font-weight: 600;
    font-size: 0.86rem;
    cursor: pointer;
    border: 1px solid transparent;
  }
  .bh-btn-sm {
    min-height: 36px;
    padding: 0.3rem 0.65rem;
    font-size: 0.8rem;
  }
  .bh-btn-primary {
    background: var(--swal-text, #1c1917);
    color: var(--swal-bg, #faf8f5);
  }
  .bh-btn-ghost {
    background: transparent;
    color: var(--swal-text, #1c1917);
    border-color: var(--swal-text-secondary, var(--swal-text-muted, #78716c));
  }
</style>
