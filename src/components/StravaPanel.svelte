<script lang="ts">
  import { onMount, untrack } from 'svelte';
  interface Publication { id: string; name: string; startedAt: string; timeZone?:string; elapsedSeconds: number; description?: string }
  interface Activity { id: number; name: string; sportType: string; startedAt: string; elapsedSeconds: number; distanceM?:number }
  let { language = 'es', publication = null, closePublication }: { language?: 'es' | 'en'; publication?: Publication | null; closePublication?: () => void } = $props();
  const t = (es: string, en: string) => language === 'es' ? es : en;
  let configured = $state(false), connected = $state(false), csrf = '', scopes = $state<string[]>([]);
  let loading = $state(false), error = $state(''), message = $state(''), includePrivate = $state(false);
  let activities = $state<Activity[]>([]), page = $state(1), hasMore = $state(false), open = $state(true);
  let sportType = $state<'WeightTraining' | 'Workout'>('WeightTraining'), preview = $state(false);
  let after = $state(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  let before = $state(new Date().toISOString().slice(0, 10));
  let generation = 0, expiry: ReturnType<typeof setTimeout> | undefined, mounted = false;
  function clear() { generation++; activities = []; hasMore = false; page = 1; clearTimeout(expiry); }
  function explain(code: string) {
    const texts: Record<string, [string, string]> = {
      rate_limited: ['Límite de Strava. Espera antes de actualizar.', 'Strava rate limit. Wait before refreshing.'],
      publication_uncertain: ['Resultado pendiente. No se volverá a crear: confirma en Strava y pulsa publicar para reconciliar.', 'Outcome uncertain. Creation will not repeat: check Strava and publish again to reconcile.'],
      scope_required: ['Autoriza los permisos necesarios en Strava.', 'Authorize the required permissions in Strava.'],
      permission_declined: ['Permiso rechazado.', 'Permission declined.'],
    };
    return texts[code] ? t(...texts[code]) : t('No se pudo completar la operación. Comprueba tu conexión o vuelve a conectar Strava.', 'Could not complete the request. Check your connection or reconnect Strava.');
  }
  async function request(action: string, input?: unknown) {
    const response = await fetch(`/api/strava/${action}`, { method: input === undefined ? 'GET' : 'POST', cache: 'no-store', credentials: 'same-origin', headers: input === undefined ? {} : { 'content-type': 'application/json', 'x-strava-csrf': csrf }, body: input === undefined ? undefined : JSON.stringify(input) });
    const data = await response.json();
    if (!response.ok) { if (response.status === 401 || response.status === 403) { clear(); if (response.status === 401) connected = false; } throw new Error(data.error ?? 'request_failed'); }
    return data;
  }
  async function refresh(nextPage = 1) {
    if (loading || !connected) return;
    loading = true; error = ''; const version = generation;
    try {
      const start = Math.floor(Date.parse(`${after}T00:00:00Z`) / 1000), end = Math.min(Math.floor(Date.now() / 1000), Math.floor(Date.parse(`${before}T23:59:59Z`) / 1000));
      const data = await request(`activities?after=${start}&before=${end}&page=${nextPage}`);
      if (version !== generation) return;
      activities = data.activities; page = data.page; hasMore = data.hasMore;
      clearTimeout(expiry); expiry = setTimeout(clear, 24 * 3600000);
    } catch (e) { if (version === generation) error = explain((e as Error).message); }
    finally { loading = false; }
  }
  async function load() {
    loading = true;
    try { const status = await request('status'); configured = status.configured; connected = status.connected; csrf = status.csrf ?? ''; scopes = status.scopes ?? []; includePrivate = scopes.includes('activity:read_all'); }
    catch { error = explain('status'); }
    finally { loading = false; }
    if (connected) await refresh();
  }
  async function authorize(write = false) {
    loading = true; error = '';
    try { const data = await request('connect', { includePrivate, write: write || scopes.includes('activity:write') }); window.location.assign(data.url); }
    catch (e) { error = explain((e as Error).message); loading = false; }
  }
  async function disconnect() {
    clear(); loading = true; error = '';
    try { const result = await request('disconnect', {}); connected = false; csrf = ''; scopes = []; preview = false; message = result.revoked ? t('Strava desconectado.', 'Strava disconnected.') : t('Datos locales eliminados. Revoca BioHuman en Strava → Ajustes → Mis aplicaciones.', 'Local data deleted. Revoke BioHuman in Strava → Settings → My Apps.'); }
    catch (e) { error = explain((e as Error).message); }
    finally { loading = false; }
  }
  async function publish() {
    if (!publication || !preview) return;
    loading = true; error = ''; message = '';
    try { const result = await request('publish', { ...publication, sportType, confirmed: true }); message = t(`Actividad ${result.activityId} publicada o ya existente.`, `Activity ${result.activityId} published or already exists.`); preview = false; closePublication?.(); }
    catch (e) { error = explain((e as Error).message); }
    finally { loading = false; }
  }
  onMount(() => { mounted = true; void load(); return () => { mounted = false; clear(); }; });
  $effect(() => { if (open && mounted && connected) untrack(() => { void refresh(); }); if (!open) untrack(clear); });
  $effect(() => { publication?.id; preview = false; });
</script>

<section class="strava-panel" aria-label="Strava">
  <h2>Strava</h2><p><a href="/privacidad">{t('Privacidad, datos y ayuda','Privacy, data and help')}</a></p>
  <p>{t('Vista independiente. Las actividades se conservan solo en esta pantalla, hasta 24 horas. No entran en estadísticas, copias ni IA.', 'Separate view. Activities stay only in this screen, for up to 24 hours. Excluded from statistics, backups and AI.')}</p>
  {#if error}<p role="alert">{error}</p>{/if}
  {#if message}<p role="status">{message}</p>{/if}
  {#if !configured}
    <p>{t('Integración opcional sin configurar. Tu entrenamiento local sigue disponible.', 'Optional integration is not configured. Your local training remains available.')}</p>
  {:else}
    <label><input type="checkbox" bind:checked={includePrivate} disabled={loading} /> {t('Incluir actividades privadas (solicita permiso adicional)', 'Include private activities (requests extra permission)')}</label>
    {#if !connected}
      <button disabled={loading} onclick={() => authorize()}>{t('Conectar con Strava — solo lectura', 'Connect with Strava — read only')}</button>
    {:else}
      <button disabled={loading} onclick={() => authorize()}>{t('Actualizar permisos de lectura', 'Update read permissions')}</button>
      <button disabled={loading} onclick={disconnect}>{t('Desconectar y eliminar datos de Strava', 'Disconnect and delete Strava data')}</button>
      <details bind:open>
        <summary>{t('Actividades de Strava', 'Strava activities')}</summary>
        <div class="filters">
          <label>{t('Desde (UTC)', 'From (UTC)')} <input type="date" bind:value={after} /></label>
          <label>{t('Hasta (UTC)', 'Until (UTC)')} <input type="date" bind:value={before} /></label>
          <button disabled={loading} onclick={() => refresh()}>{t('Actualizar desde Strava', 'Refresh from Strava')}</button>
        </div>
        {#if loading}<p role="status">{t('Cargando…', 'Loading…')}</p>{/if}
        {#if !loading && activities.length === 0}<p>{t('Sin actividades en este intervalo.', 'No activities in this interval.')}</p>{/if}
        <ul>{#each activities as activity (activity.id)}<li><a href={`https://www.strava.com/activities/${activity.id}`} target="_blank" rel="noopener noreferrer">{activity.name}</a> · {activity.sportType} · {new Date(activity.startedAt).toLocaleString(language)} · {Math.round(activity.elapsedSeconds / 60)} min{#if activity.distanceM!==undefined} · {(activity.distanceM/1000).toFixed(2)} km{/if}</li>{/each}</ul>
        <div class="filters"><button disabled={loading || page <= 1} onclick={() => refresh(page - 1)}>{t('Anterior', 'Previous')}</button><span>{t('Página', 'Page')} {page}</span><button disabled={loading || !hasMore} onclick={() => refresh(page + 1)}>{t('Siguiente', 'Next')}</button></div>
      </details>
      {#if publication}
        <div class="publication">
          <h3>{t('Publicar una sesión', 'Publish one session')}</h3>
          <p>{t('Solo se enviarán nombre, fecha, duración y descripción. La privacidad depende de tus ajustes de Strava. Nunca se publica automáticamente.', 'Only name, date, duration and description are sent. Privacy follows your Strava settings. Publication is never automatic.')}</p>
          {#if !scopes.includes('activity:write')}
            <button disabled={loading} onclick={() => authorize(true)}>{t('Autorizar publicación en Strava', 'Authorize publication in Strava')}</button>
          {:else}
            <label>{t('Tipo', 'Type')} <select bind:value={sportType} disabled={loading}><option value="WeightTraining">WeightTraining</option><option value="Workout">Workout</option></select></label>
            <p>{t('Zona horaria de la sesión (debe coincidir con tu perfil de Strava)','Session timezone (must match your Strava profile)')}: {publication.timeZone??'UTC'}</p><p><strong>{publication.name}</strong> · {new Date(publication.startedAt).toLocaleString(language,{timeZone:publication.timeZone??'UTC'})} · {Math.round(publication.elapsedSeconds / 60)} min</p>
            {#if publication.description}<p>{publication.description}</p>{/if}
            {#if preview}<p>{t('Confirma el envío de esta sesión a tu cuenta conectada de Strava.', 'Confirm sending this session to your connected Strava account.')}</p><button disabled={loading} onclick={publish}>{t('Confirmar y publicar en Strava', 'Confirm and publish to Strava')}</button>{:else}<button disabled={loading} onclick={() => preview = true}>{t('Revisar publicación', 'Preview publication')}</button>{/if}
          {/if}
          <button disabled={loading} onclick={() => { preview = false; closePublication?.(); }}>{t('Cancelar', 'Cancel')}</button>
        </div>
      {/if}
    {/if}
  {/if}
  <p><a href="https://www.strava.com" target="_blank" rel="noopener noreferrer">{t('Ver en Strava', 'View on Strava')}</a> · <a href="https://www.strava.com/settings/apps" target="_blank" rel="noopener noreferrer">{t('Administrar permisos en Strava', 'Manage Strava permissions')}</a></p>
</section>
<style>
  .strava-panel { border: 1px solid var(--color-border, #8888); border-radius: 1rem; padding: 1rem; margin-block: 1rem; }
  .strava-panel h2 { color: #fc4c02; } .strava-panel p { line-height: 1.5; }
  button, input, select { font: inherit; } button { padding: .65rem .85rem; margin: .3rem; border: 1px solid currentColor; border-radius: .5rem; background: transparent; color: inherit; cursor: pointer; }
  button:disabled { opacity: .5; cursor: wait; } label { display: inline-block; margin: .4rem; } input[type=date], select { padding: .5rem; max-width: 100%; }
  .filters { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; } li { margin-block: .7rem; overflow-wrap: anywhere; } .publication { border-top: 1px solid #8888; margin-top: 1rem; } summary { cursor: pointer; padding: 1rem 0; }
</style>
