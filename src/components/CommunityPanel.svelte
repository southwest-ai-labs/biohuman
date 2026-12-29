<script lang="ts">
  /**
   * Local-only community layer (Wave 2): a pseudonym independent from the health profile,
   * blocks and reports, and group activities with an explicit share allowlist, invitation
   * expiry and revocation. No transport is wired: nothing leaves this device, which is why the
   * screen says so plainly instead of showing a fake "shared" state.
   */
  import { onMount } from 'svelte';
  import { Badge, Button } from '@swal/ui';
  import Panel from './ui/Panel.svelte';
  import Status from './ui/Status.svelte';
  import EmptyState from './ui/EmptyState.svelte';
  import Field from './ui/Field.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import {
    blockAlias, createCommunityProfile, emptyCommunity, moderationSummary, publicProjection,
    reportAlias, unblockAlias, updateCommunityProfile,
    type AllowInvitations, type BlockReason, type CommunityState, type ReportCategory
  } from '../lib/domain/community';
  import {
    FIELD_LABELS, LOCATION_PRECISIONS, RSVP_LABELS, SHAREABLE_FIELDS, activityStatus, cancelActivity,
    createActivity, createInvitation, formatActivityStart, goingAliases, invitationStatus,
    revokeInvitation, rsvpActivity, wallTimeToUtc,
    type GroupActivity, type Invitation, type LocationPrecision, type Rsvp, type RsvpState, type ShareableField
  } from '../lib/domain/group-activities';
  import {
    deleteActivity, forgetCommunity, listActivities, listInvitations, listRsvps, loadCommunityState,
    saveActivity, saveCommunityState, saveInvitation, saveRsvps
  } from '../lib/store/community';

  let { language = 'es', timeZone = 'America/Bogota' }:{ language?:string; timeZone?:string } = $props();
  const t = (es: string, en: string) => (language === 'es' ? es : en);

  let ready = $state(false), busy = $state(false), error = $state(''), message = $state('');
  let community = $state<CommunityState>(emptyCommunity());
  let activities = $state<GroupActivity[]>([]);
  let invitations = $state<Invitation[]>([]);
  let rsvps = $state<Rsvp[]>([]);

  let profileDraft = $state(''), discoverable = $state(false), allow = $state<AllowInvitations>('nobody');
  let confirmErase = $state(false);
  let blockDraft = $state(''), blockReason = $state<BlockReason>('unwanted-contact');
  let reportDraft = $state(''), reportCategory = $state<ReportCategory>('spam'), reportNote = $state('');

  let title = $state(''), wall = $state(defaultWall()), minutes = $state(60), place = $state(''), precision = $state<LocationPrecision>('area');
  let capacity = $state(6), description = $state('');
  let fieldsSel = $state<ShareableField[]>(['title', 'time', 'location', 'capacity', 'organizer']);

  let inviteFor = $state<string | null>(null), inviteAlias = $state(''), inviteDays = $state(7), inviteFields = $state<ShareableField[]>([]);
  let cancelFor = $state<string | null>(null), cancelReason = $state('');

  const moderation = $derived(moderationSummary(community));
  const projection = $derived(publicProjection(community));
  const myAlias = $derived(community.profile?.alias ?? '');
  const goingCount = (id: string) => goingAliases(id, rsvps).length;
  const myRsvp = (id: string) => rsvps.find((row) => row.activityId === id && row.alias.toLowerCase() === myAlias.toLowerCase())?.state ?? null;
  const rowsFor = (id: string) => invitations.filter((row) => row.activityId === id);
  const statusWord = (activity: GroupActivity) => {
    const status = activityStatus(activity);
    return status === 'cancelled' ? t('Cancelada', 'Cancelled') : status === 'past' ? t('Pasada', 'Past') : t('Próxima', 'Upcoming');
  };

  function defaultWall(): string {
    const date = new Date(Date.now() + 86_400_000);
    date.setHours(18, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  async function run(fn: () => Promise<void> | void) {
    if (busy) return;
    busy = true; error = ''; message = '';
    try { await fn(); } catch (e) { error = e instanceof Error ? e.message : String(e); } finally { busy = false; }
  }

  async function refresh() {
    const [state, acts, invs, rows] = await Promise.all([loadCommunityState(), listActivities(), listInvitations(), listRsvps()]);
    community = state; activities = acts; invitations = invs; rsvps = rows;
    profileDraft = state.profile?.alias ?? '';
    discoverable = state.profile?.discoverable ?? false;
    allow = state.profile?.allowInvitations ?? 'nobody';
    ready = true;
  }

  onMount(() => { void run(refresh); });

  const createProfile = () => run(async () => {
    community = await saveCommunityState({ ...community, profile: createCommunityProfile({ alias: profileDraft }) });
    await refresh();
    message = t('Perfil comunitario creado en este dispositivo.', 'Community profile created on this device.');
  });

  const saveProfile = () => run(async () => {
    if (!community.profile) return;
    const profile = updateCommunityProfile(community.profile, { alias: profileDraft, discoverable, allowInvitations: allow });
    community = await saveCommunityState({ ...community, profile });
    await refresh();
    message = t('Perfil comunitario actualizado.', 'Community profile updated.');
  });

  const eraseEverything = () => run(async () => {
    await forgetCommunity();
    community = emptyCommunity(); activities = []; invitations = []; rsvps = [];
    profileDraft = ''; discoverable = false; allow = 'nobody';
    message = t('Capa comunitaria borrada de este dispositivo. Tus entrenamientos no se tocaron.', 'Community layer erased from this device. Your workouts were not touched.');
  });

  const addBlock = () => run(async () => {
    community = await saveCommunityState(blockAlias(community, { alias: blockDraft, reason: blockReason }));
    blockDraft = '';
    message = t('Alias bloqueado en este dispositivo.', 'Alias blocked on this device.');
  });

  const removeBlock = (alias: string) => run(async () => {
    community = await saveCommunityState(unblockAlias(community, alias));
  });

  const addReport = () => run(async () => {
    community = await saveCommunityState(reportAlias(community, { alias: reportDraft, category: reportCategory, note: reportNote || undefined }));
    reportDraft = ''; reportNote = '';
    message = t('Reporte en cola local. Todavía no hay a quién enviarlo.', 'Report queued locally. There is nobody to send it to yet.');
  });

  const addActivity = () => run(async () => {
    if (!community.profile) throw new Error(t('Crea primero tu perfil comunitario.', 'Create your community profile first.'));
    const created = createActivity({
      title, description, startsAt: wallTimeToUtc(wall, timeZone), timeZone, durationMin: minutes,
      location: { label: place, precision }, capacity, organizerAlias: community.profile.alias, sharedFields: fieldsSel
    });
    await saveActivity(created);
    activities = await listActivities();
    title = ''; place = ''; description = '';
    message = t('Actividad guardada en este dispositivo. Aún no se comparte con nadie.', 'Activity saved on this device. Not shared with anyone yet.');
  });

  const toggleField = (field: ShareableField) => {
    if (field === 'title' || field === 'time') return;
    fieldsSel = fieldsSel.includes(field) ? fieldsSel.filter((row) => row !== field) : [...fieldsSel, field];
  };

  const toggleInviteField = (field: ShareableField) => {
    if (field === 'title' || field === 'time') return;
    inviteFields = inviteFields.includes(field) ? inviteFields.filter((row) => row !== field) : [...inviteFields, field];
  };

  const startInvite = (activity: GroupActivity) => {
    inviteFor = activity.id; inviteAlias = ''; inviteDays = 7; inviteFields = [...activity.sharedFields];
  };

  const blockedAliases = () => community.blocks.map((block) => block.alias);

  const sendInvite = (activity: GroupActivity) => run(async () => {
    const invitation = createInvitation(activity, { inviteeAlias: inviteAlias, fields: inviteFields, expiresDays: inviteDays, blockedAliases: blockedAliases() });
    await saveInvitation(invitation);
    invitations = await listInvitations();
    inviteFor = null;
    message = t('Invitación creada. Caduca sola y puedes revocarla cuando quieras.', 'Invitation created. It expires on its own and you can revoke it at any time.');
  });

  const revoke = (invitation: Invitation) => run(async () => {
    await saveInvitation(revokeInvitation(invitation));
    invitations = await listInvitations();
    message = t('Invitación revocada.', 'Invitation revoked.');
  });

  const answer = (activity: GroupActivity, state: RsvpState) => run(async () => {
    if (!community.profile) throw new Error(t('Crea primero tu perfil comunitario.', 'Create your community profile first.'));
    const rows = rsvpActivity(activity, rsvps, { alias: community.profile.alias, state, blockedAliases: blockedAliases() });
    await saveRsvps(rows);
    rsvps = await listRsvps();
    message = t('Respuesta guardada.', 'Response saved.');
  });

  const cancel = (activity: GroupActivity) => run(async () => {
    await saveActivity(cancelActivity(activity, { reason: cancelReason }));
    activities = await listActivities();
    cancelFor = null; cancelReason = '';
    message = t('Actividad cancelada. Las respuestas quedan como registro.', 'Activity cancelled. Responses stay as a record.');
  });

  const remove = (activity: GroupActivity) => run(async () => {
    await deleteActivity(activity.id);
    activities = await listActivities(); invitations = await listInvitations(); rsvps = await listRsvps();
    message = t('Actividad eliminada con sus invitaciones y respuestas.', 'Activity deleted with its invitations and responses.');
  });
</script>

{#if !ready}
  <div class="panel" aria-busy="true">{t('Abriendo la capa comunitaria…', 'Opening the community layer…')}</div>
{:else}
  <header class="intro">
    <p class="eyebrow">{t('OPCIONAL · LOCAL', 'OPTIONAL · LOCAL')}</p>
    <h1>{t('Comunidad','Community')}</h1>
    <p class="muted">{t('Un alias y actividades de grupo, separados de tu perfil de salud. Nada de esto se publica todavía: el transporte social llega en la Wave 3 con su propio control de autorización.','A pseudonym and group activities, separate from your health profile. None of this is published yet: social transport arrives in Wave 3 with its own authorization gate.')}</p>
  </header>

  <Status tone="error" message={error} />
  <Status tone="success" message={message} />

  <div class="stack">
    <Panel eyebrow={t('IDENTIDAD','IDENTITY')} title={t('Perfil comunitario','Community profile')}>
      <p class="muted">{t('Es un perfil aparte: no usa tu nombre real, tu peso ni tus entrenamientos. Nunca pedimos datos médicos aquí.','This is a separate profile: it does not use your real name, your weight or your workouts. We never ask for medical data here.')}</p>
      {#if !community.profile}
        <Field label={t('Alias visible','Visible alias')} id="cm-alias" hint={t('3–32 caracteres. Sin correo, teléfono, enlaces ni tu nombre real.','3–32 characters. No email, phone, links or your real name.')}>
          {#snippet control(c)}
            <input {...c} bind:value={profileDraft} maxlength="32" autocomplete="off" />
          {/snippet}
        </Field>
        <div class="row"><Button disabled={busy || !profileDraft.trim()} onclick={createProfile}>{t('Crear perfil comunitario','Create community profile')}</Button></div>
      {:else}
        <Field label={t('Alias visible','Visible alias')} id="cm-alias" hint={t('Solo este alias puede ver otra persona, y únicamente si activas la visibilidad.','This alias is the only thing another person can see, and only if you turn visibility on.')}>
          {#snippet control(c)}
            <input {...c} bind:value={profileDraft} maxlength="32" autocomplete="off" />
          {/snippet}
        </Field>
        <div class="stack">
          <label class="switch"><input type="checkbox" bind:checked={discoverable} /> {t('Permitir que me encuentren por este alias','Let people find me by this alias')}</label>
          <Field label={t('Invitaciones de otras personas','Invitations from other people')} id="cm-allow">
            {#snippet control(c)}
              <select {...c} bind:value={allow}>
                <option value="nobody">{t('Nadie','Nobody')}</option>
                <option value="known">{t('Solo alias que conozco','Only aliases I know')}</option>
              </select>
            {/snippet}
          </Field>
        </div>
        <div class="row between">
          <p class="muted">{projection ? t(`Lo que otros ven: «${projection.alias}». Nada más.`, `What others see: “${projection.alias}”. Nothing else.`) : t('Nadie puede verte: la visibilidad está desactivada.','Nobody can see you: visibility is off.')}</p>
          <Button disabled={busy} onclick={saveProfile}>{t('Guardar cambios','Save changes')}</Button>
        </div>
        <div class="row between">
          <small class="muted">{t('Bloqueos','Blocks')}: {moderation.blocks} · {t('Reportes en cola','Queued reports')}: {moderation.queued}</small>
          <Button variant="ghost" onclick={() => (confirmErase = true)}>{t('Borrar mi capa comunitaria','Erase my community layer')}</Button>
        </div>
      {/if}
    </Panel>

    {#if community.profile}
      <Panel eyebrow={t('MODERACIÓN','MODERATION')} title={t('Bloqueos y reportes','Blocks and reports')}>
        <p class="muted">{t('Se guardan solo aquí. Bloquear impide que ese alias te encuentre; reportar deja una cola local hasta que exista un canal de moderación (Wave 4).','Stored only here. Blocking keeps that alias from finding you; reporting leaves a local queue until a moderation channel exists (Wave 4).')}</p>
        <div class="grid">
          <div class="stack">
            <Field label={t('Alias a bloquear','Alias to block')} id="cm-block">
              {#snippet control(c)}<input {...c} bind:value={blockDraft} maxlength="32" autocomplete="off" />{/snippet}
            </Field>
            <Field label={t('Motivo','Reason')} id="cm-block-reason">
              {#snippet control(c)}
                <select {...c} bind:value={blockReason}>
                  <option value="unwanted-contact">{t('Contacto no deseado','Unwanted contact')}</option>
                  <option value="harassment">{t('Acoso','Harassment')}</option>
                  <option value="other">{t('Otro','Other')}</option>
                </select>
              {/snippet}
            </Field>
            <Button variant="secondary" disabled={busy || !blockDraft.trim()} onclick={addBlock}>{t('Bloquear alias','Block alias')}</Button>
          </div>
          <div class="stack">
            <Field label={t('Alias a reportar','Alias to report')} id="cm-report">
              {#snippet control(c)}<input {...c} bind:value={reportDraft} maxlength="32" autocomplete="off" />{/snippet}
            </Field>
            <Field label={t('Categoría','Category')} id="cm-report-category">
              {#snippet control(c)}
                <select {...c} bind:value={reportCategory}>
                  <option value="spam">{t('Spam','Spam')}</option>
                  <option value="harassment">{t('Acoso','Harassment')}</option>
                  <option value="impersonation">{t('Suplantación','Impersonation')}</option>
                  <option value="other">{t('Otro','Other')}</option>
                </select>
              {/snippet}
            </Field>
            <Field label={t('Nota','Note')} id="cm-report-note" optional hint={t('Sin datos de contacto: correo, teléfono o enlaces se rechazan.','No contact details: email, phone or links are rejected.')}>
              {#snippet control(c)}<input {...c} bind:value={reportNote} maxlength="200" />{/snippet}
            </Field>
            <Button variant="secondary" disabled={busy || !reportDraft.trim()} onclick={addReport}>{t('Reportar alias','Report alias')}</Button>
          </div>
        </div>
        {#if community.blocks.length}
          <ul class="rows">{#each community.blocks as block}<li><span>{block.alias}</span><small class="muted">{block.reason}</small><Button variant="ghost" onclick={() => removeBlock(block.alias)}>{t('Quitar bloqueo','Remove block')}</Button></li>{/each}</ul>
        {/if}
        {#if community.reports.length}
          <ul class="rows">{#each community.reports as row}<li><span>{row.alias}</span><small class="muted">{row.category} · {t('en cola','queued')}</small></li>{/each}</ul>
        {/if}
      </Panel>

      <Panel eyebrow={t('ACTIVIDADES','ACTIVITIES')} title={t('Crear una actividad de grupo','Create a group activity')}>
        <p class="muted">{t('La actividad es por invitación. Elige qué campos se comparten y con quién: por defecto, título, hora, lugar aproximado, cupo y tu alias.','The activity is invitation-only. Choose which fields are shared and with whom: by default title, time, approximate place, capacity and your alias.')}</p>
        <div class="grid">
          <Field label={t('Título','Title')} id="act-title">
            {#snippet control(c)}<input {...c} bind:value={title} maxlength="80" />{/snippet}
          </Field>
          <Field label={`${t('Inicio','Start')} (${timeZone})`} id="act-wall" hint={t('Se guarda con la zona elegida en Ajustes.','Saved with the zone chosen in Settings.')}>
            {#snippet control(c)}<input {...c} type="datetime-local" bind:value={wall} />{/snippet}
          </Field>
          <Field label={t('Duración (min)','Duration (min)')} id="act-minutes">
            {#snippet control(c)}<input {...c} type="number" min="15" max="480" step="5" bind:value={minutes} />{/snippet}
          </Field>
          <Field label={t('Cupo','Capacity')} id="act-capacity">
            {#snippet control(c)}<input {...c} type="number" min="2" max="200" step="1" bind:value={capacity} />{/snippet}
          </Field>
          <Field label={t('Lugar aproximado','Approximate place')} id="act-place" hint={t('Ciudad, zona o punto de encuentro. Sin direcciones exactas ni coordenadas.','City, area or meeting point. No exact addresses or coordinates.')}>
            {#snippet control(c)}<input {...c} bind:value={place} maxlength="80" />{/snippet}
          </Field>
          <Field label={t('Precisión del lugar','Place precision')} id="act-precision">
            {#snippet control(c)}
              <select {...c} bind:value={precision}>
                {#each LOCATION_PRECISIONS as option}<option value={option.id}>{t(option.es, option.en)}</option>{/each}
              </select>
            {/snippet}
          </Field>
        </div>
        <Field label={t('Descripción','Description')} id="act-description" optional hint={t('Opcional y no compartida salvo que la marques abajo.','Optional and not shared unless you tick it below.')}>
          {#snippet control(c)}<textarea {...c} bind:value={description} maxlength="500" rows="3"></textarea>{/snippet}
        </Field>
        <fieldset class="fields">
          <legend>{t('Campos que se comparten','Fields that are shared')}</legend>
          <div class="chips">{#each SHAREABLE_FIELDS as field}<label class="chip"><input type="checkbox" checked={fieldsSel.includes(field)} disabled={field === 'title' || field === 'time'} onchange={() => toggleField(field)} />{t(FIELD_LABELS[field].es, FIELD_LABELS[field].en)}</label>{/each}</div>
          <small class="muted">{t('Título y hora siempre viajan; todo lo demás lo decides tú.','Title and time always travel; everything else is your call.')}</small>
        </fieldset>
        <div class="row"><Button disabled={busy || !title.trim() || !place.trim()} onclick={addActivity}>{t('Guardar actividad','Save activity')}</Button></div>
      </Panel>

      <Panel eyebrow={t('TU LISTA','YOUR LIST')} title={t('Actividades guardadas','Saved activities')}>
        {#if !activities.length}
          <EmptyState title={t('Todavía no hay actividades','No activities yet')} body={t('Crea una arriba. Vivirá solo en este dispositivo hasta que el transporte social esté habilitado.','Create one above. It will live only on this device until social transport is enabled.')} />
        {:else}
          <div class="stack">
            {#each activities as activity (activity.id)}
              <article class="activity">
                <div class="row between">
                  <div><strong>{activity.title}</strong><div class="muted small">{formatActivityStart(activity, language)} · {activity.durationMin} min · {activity.location.label} ({t(LOCATION_PRECISIONS.find((row) => row.id === activity.location.precision)?.es ?? '', LOCATION_PRECISIONS.find((row) => row.id === activity.location.precision)?.en ?? '')})</div></div>
                  <Badge variant="neutral">{statusWord(activity)}</Badge>
                </div>
                {#if activity.description}<p>{activity.description}</p>{/if}
                <div class="chips">{#each activity.sharedFields as field}<span class="chip">{t(FIELD_LABELS[field].es, FIELD_LABELS[field].en)}</span>{/each}</div>
                <div class="row between">
                  <small class="muted">{goingCount(activity.id)} / {activity.capacity} {t('confirmadas','going')}{#if myRsvp(activity.id)} · {t('tu respuesta','your answer')}: {myRsvp(activity.id)}{/if}</small>
                  <div class="row">
                    {#each RSVP_LABELS as option}<Button variant={myRsvp(activity.id) === option.id ? 'primary' : 'secondary'} size="sm" disabled={busy || activityStatus(activity) !== 'upcoming'} onclick={() => answer(activity, option.id)}>{t(option.es, option.en)}</Button>{/each}
                  </div>
                </div>
                <div class="row">
                  <Button variant="secondary" size="sm" disabled={busy || !!activity.cancelledAt} onclick={() => startInvite(activity)}>{t('Invitar','Invite')}</Button>
                  <Button variant="ghost" size="sm" disabled={busy || !!activity.cancelledAt} onclick={() => (cancelFor = activity.id)}>{t('Cancelar actividad','Cancel activity')}</Button>
                  <Button variant="ghost" size="sm" disabled={busy} onclick={() => remove(activity)}>{t('Eliminar','Delete')}</Button>
                </div>
                {#if cancelFor === activity.id}
                  <div class="row">
                    <Field label={t('Motivo de la cancelación','Cancellation reason')} id={`act-cancel-${activity.id}`} optional>
                      {#snippet control(c)}<input {...c} bind:value={cancelReason} maxlength="200" />{/snippet}
                    </Field>
                    <Button variant="danger" size="sm" disabled={busy} onclick={() => cancel(activity)}>{t('Confirmar cancelación','Confirm cancellation')}</Button>
                    <Button variant="ghost" size="sm" onclick={() => (cancelFor = null)}>{t('Volver','Back')}</Button>
                  </div>
                {/if}
                {#if inviteFor === activity.id}
                  <div class="invite stack">
                    <Field label={t('Alias de la persona invitada','Invitee alias')} id={`inv-alias-${activity.id}`}>
                      {#snippet control(c)}<input {...c} bind:value={inviteAlias} maxlength="32" autocomplete="off" />{/snippet}
                    </Field>
                    <Field label={t('Caduca en días','Expires in days')} id={`inv-days-${activity.id}`} hint={t('Máximo 90 días. Después deja de ser válida sin que tengas que hacer nada.','90 days maximum. After that it stops being valid without you doing anything.')}>
                      {#snippet control(c)}<input {...c} type="number" min="1" max="90" bind:value={inviteDays} />{/snippet}
                    </Field>
                    <fieldset class="fields">
                      <legend>{t('Campos de esta invitación','Fields in this invitation')}</legend>
                      <div class="chips">{#each activity.sharedFields as field}<label class="chip"><input type="checkbox" checked={inviteFields.includes(field)} disabled={field === 'title' || field === 'time'} onchange={() => toggleInviteField(field)} />{t(FIELD_LABELS[field].es, FIELD_LABELS[field].en)}</label>{/each}</div>
                      <small class="muted">{t('No puedes compartir más de lo que la actividad comparte.','You cannot share more than the activity shares.')}</small>
                    </fieldset>
                    <div class="row">
                      <Button size="sm" disabled={busy || !inviteAlias.trim()} onclick={() => sendInvite(activity)}>{t('Crear invitación','Create invitation')}</Button>
                      <Button variant="ghost" size="sm" onclick={() => (inviteFor = null)}>{t('Cerrar','Close')}</Button>
                    </div>
                  </div>
                {/if}
                {#if rowsFor(activity.id).length}
                  <ul class="rows">
                    {#each rowsFor(activity.id) as invitation (invitation.id)}
                      <li>
                        <span>{invitation.inviteeAlias}</span>
                        <small class="muted">{invitationStatus(invitation)} · {t('caduca','expires')} {new Date(invitation.expiresAt).toLocaleDateString(language)} · {invitation.fields.length} {t('campos','fields')}</small>
                        {#if !invitation.revokedAt}<Button variant="ghost" size="sm" onclick={() => revoke(invitation)}>{t('Revocar','Revoke')}</Button>{/if}
                      </li>
                    {/each}
                  </ul>
                {/if}
              </article>
            {/each}
          </div>
        {/if}
      </Panel>
    {/if}
  </div>

  <ConfirmDialog
    bind:open={confirmErase}
    title={t('Borrar la capa comunitaria','Erase the community layer')}
    body={t('Se borran tu alias comunitario, bloqueos, reportes, actividades, invitaciones y respuestas de este dispositivo. Tus entrenamientos, medidas y copias cifradas no se tocan.','This deletes your community alias, blocks, reports, activities, invitations and responses from this device. Your workouts, metrics and encrypted backups are not touched.')}
    confirmLabel={t('Borrar todo','Erase everything')}
    cancelLabel={t('Cancelar','Cancel')}
    danger
    onconfirm={eraseEverything}
  />
{/if}

<style>
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem}
  .stack{display:grid;gap:1rem}
  .row{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
  .between{justify-content:space-between}
  .small{font-size:.75rem}
  .switch{display:flex;align-items:center;gap:.5rem}
  .switch input{width:auto;min-height:0}
  .fields{border:1px solid var(--swal-border);border-radius:8px;padding:.75rem;margin:0}
  .fields legend{font-size:.8rem;color:var(--swal-text-secondary);padding:0 .35rem}
  .chips{display:flex;flex-wrap:wrap;gap:.4rem}
  .chip{display:inline-flex;align-items:center;gap:.35rem;font-size:.75rem;border:1px solid var(--swal-border-strong);border-radius:999px;padding:.25rem .6rem}
  .chip input{width:auto;min-height:0;margin:0}
  .activity{display:grid;gap:.75rem;border:1px solid var(--swal-border);border-radius:var(--swal-radius,12px);padding:1rem}
  .activity p{margin:0}
  .rows{list-style:none;margin:0;padding:0;display:grid;gap:.5rem}
  .rows li{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap;border-top:1px solid var(--swal-border);padding-top:.5rem}
  .invite{border-top:1px dashed var(--swal-border-strong);padding-top:.75rem}
  .intro{margin-bottom:1.5rem}
  @media(max-width:650px){.grid{grid-template-columns:1fr}}
</style>
