/**
 * Group activities: the local design for Wave 2, with no transport attached.
 *
 * Everything a person shares about an activity is an explicit allowlist (`sharedFields`), an
 * explicit audience and, for invitations, an expiry and a revocation timestamp. The defaults
 * share the minimum: an invitation-only activity, no description, no exact address, and a
 * coarse location label chosen by the organizer. `invitationProjection` is the only function
 * that turns an activity into something another person may see, and it enforces the audience,
 * the field allowlist, the expiry and the revocation in one place.
 *
 * Nothing here talks to Edge Mesh: Wave 3 adds the adapter behind its own authorization and
 * abuse gate. Until then an activity exists on one device.
 */

export const SHAREABLE_FIELDS = ['title', 'time', 'location', 'capacity', 'organizer', 'description'] as const;
export type ShareableField = (typeof SHAREABLE_FIELDS)[number];

export const FIELD_LABELS: Record<ShareableField, { es: string; en: string }> = {
  title: { es: 'Título', en: 'Title' },
  time: { es: 'Fecha, hora y zona', en: 'Date, time and zone' },
  location: { es: 'Lugar aproximado', en: 'Approximate place' },
  capacity: { es: 'Cupo', en: 'Capacity' },
  organizer: { es: 'Alias de quien organiza', en: 'Organizer alias' },
  description: { es: 'Descripción', en: 'Description' }
};

/** `public` is intentionally absent: it needs the abuse controls that Wave 3 has not built. */
export type Audience = 'invited' | 'group';
export type LocationPrecision = 'city' | 'area' | 'venue';
export type RsvpState = 'going' | 'maybe' | 'declined';
export type ActivityStatus = 'upcoming' | 'past' | 'cancelled';

export const LOCATION_PRECISIONS: readonly { id: LocationPrecision; es: string; en: string }[] = [
  { id: 'city', es: 'Ciudad', en: 'City' },
  { id: 'area', es: 'Zona o barrio', en: 'Area or neighbourhood' },
  { id: 'venue', es: 'Punto de encuentro', en: 'Meeting point' }
];

export const RSVP_LABELS: readonly { id: RsvpState; es: string; en: string }[] = [
  { id: 'going', es: 'Voy', en: 'Going' },
  { id: 'maybe', es: 'Quizá', en: 'Maybe' },
  { id: 'declined', es: 'No puedo', en: 'Cannot' }
];

export const MAX_CAPACITY = 200;
export const MAX_DURATION_MIN = 480;
/** An invitation must stay visible for a working day: shorter windows make the gate decorative. */
export const MIN_INVITATION_DAYS = 1;
export const MAX_INVITATION_DAYS = 90;

export interface CoarseLocation {
  /** Free label at the chosen precision. Never a street address and never coordinates. */
  label: string;
  precision: LocationPrecision;
}

export interface GroupActivity {
  v: 1;
  id: string;
  title: string;
  description?: string;
  /** ISO timestamp with an explicit offset; `timeZone` is what the organizer sees. */
  startsAt: string;
  timeZone: string;
  durationMin: number;
  location: CoarseLocation;
  capacity: number;
  organizerAlias: string;
  audience: Audience;
  sharedFields: ShareableField[];
  createdAt: string;
  updatedAt: string;
  cancelledAt?: string;
  cancelReason?: string;
}

export interface Invitation {
  v: 1;
  id: string;
  activityId: string;
  inviteeAlias: string;
  fields: ShareableField[];
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface Rsvp {
  v: 1;
  id: string;
  activityId: string;
  alias: string;
  state: RsvpState;
  at: string;
}

export type InvitationStatus = 'active' | 'expired' | 'revoked';

const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/;
const ALIAS = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{2,31}$/u;
const CONTACT = [
  /@/,
  /:\/\//i,
  /www\./i,
  /\b\d{7,}\b/,
  /* Digits separated only by spaces, dots or dashes are a phone number: "+57 300 123 4567". */
  /(?:\d[\s.-]*){7,}/,
  /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/
];
/** A street name plus a number is an address: more precision than a group invitation needs. */
const STREET_ADDRESS = /\b(calle|carrera|cll|cl|kra|cra|avenida|av\.?|street|st\.?|road|rd\.?|avenue|ave\.?)\b[^\n]*\d/i;

/**
 * Every free-text field in this module passes through here, so class-D precision (contact
 * details, coordinates, an exact street address) is rejected once instead of per field. Only
 * allowlisted fields are ever projected, but a street address that reached `description` would
 * still travel inside a shared projection.
 */
function clean(text: string, field: string, max: number): string {
  const value = text.trim().replace(/\s+/g, ' ');
  if (value.length < 2 || value.length > max) throw new Error(`${field}: entre 2 y ${max} caracteres`);
  if (CONTACT.some((pattern) => pattern.test(value))) {
    throw new Error(`${field} no puede contener datos de contacto (correo, teléfono, enlace ni coordenadas)`);
  }
  if (STREET_ADDRESS.test(value)) {
    throw new Error(`${field} no puede contener una dirección exacta (calle y número)`);
  }
  return value;
}

function alias(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Alias inválido');
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (!ALIAS.test(normalized)) throw new Error('Alias: 3–32 caracteres; letras, números, espacio, punto, guion o guion bajo');
  return clean(normalized, 'El alias', 32);
}

function time(value: unknown, field: string): string {
  if (typeof value !== 'string' || !TIME.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new Error(`${field} no es una fecha ISO con zona válida`);
  }
  return value;
}

export function validateTimeZone(value: unknown): string {
  if (typeof value !== 'string' || value.length > 60) throw new Error('Zona horaria inválida');
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
  } catch {
    throw new Error('Zona horaria desconocida');
  }
  return value;
}

const parts = (ms: number, timeZone: string) => {
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
  }).formatToParts(new Date(ms));
  const at = (type: string) => Number(formatted.find((part) => part.type === type)?.value ?? '0');
  return { year: at('year'), month: at('month'), day: at('day'), hour: at('hour') % 24, minute: at('minute'), second: at('second') };
};

const offsetMinutes = (ms: number, timeZone: string): number => {
  const p = parts(ms, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return (asUtc - Math.floor(ms / 1000) * 1000) / 60000;
};

/**
 * Converts a `<input type="datetime-local">` wall time in `timeZone` to a UTC ISO string.
 * Two passes settle the DST offset; a third check rejects wall times that do not exist.
 */
export function wallTimeToUtc(wall: string, timeZone: string): string {
  validateTimeZone(timeZone);
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(wall);
  if (!match) throw new Error('Fecha y hora inválidas');
  const [, year, month, day, hour, minute] = match;
  const naive = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  if (!Number.isFinite(naive)) throw new Error('Fecha y hora inválidas');
  let ms = naive - offsetMinutes(naive, timeZone) * 60000;
  ms = naive - offsetMinutes(ms, timeZone) * 60000;
  const settled = parts(ms, timeZone);
  if (
    settled.year !== Number(year) || settled.month !== Number(month) || settled.day !== Number(day) ||
    settled.hour !== Number(hour) || settled.minute !== Number(minute)
  ) {
    throw new Error('Esa hora no existe en la zona elegida (cambio de horario)');
  }
  return new Date(ms).toISOString();
}

export function formatActivityStart(activity: Pick<GroupActivity, 'startsAt' | 'timeZone'>, locale = 'es'): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: activity.timeZone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  }).format(new Date(activity.startsAt));
}

function validateLocation(value: unknown): CoarseLocation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Lugar inválido');
  const location = value as Record<string, unknown>;
  if (!Object.keys(location).every((key) => ['label', 'precision'].includes(key))) throw new Error('Lugar con campos desconocidos');
  if (!LOCATION_PRECISIONS.some((option) => option.id === location.precision)) throw new Error('Precisión de lugar inválida');
  // Checked before `clean` so the location-specific message wins over the generic one.
  const raw = String(location.label ?? '').trim().replace(/\s+/g, ' ');
  if (STREET_ADDRESS.test(raw)) throw new Error('El lugar debe ser aproximado (ciudad, zona o punto de encuentro), no una dirección exacta');
  const label = clean(raw, 'El lugar', 80);
  return { label, precision: location.precision as LocationPrecision };
}

function validateFields(value: unknown, field: string): ShareableField[] {
  if (!Array.isArray(value) || !value.length) throw new Error(`${field}: elige al menos un campo`);
  const rows = value.map((item) => {
    if (!SHAREABLE_FIELDS.includes(item as ShareableField)) throw new Error(`${field}: campo desconocido`);
    return item as ShareableField;
  });
  if (new Set(rows).size !== rows.length) throw new Error(`${field}: campo duplicado`);
  if (!rows.includes('title') || !rows.includes('time')) throw new Error(`${field}: título y hora son obligatorios`);
  return rows;
}

export function createActivity(input: {
  title: unknown;
  description?: unknown;
  startsAt: unknown;
  timeZone: unknown;
  durationMin: unknown;
  location: unknown;
  capacity: unknown;
  organizerAlias: unknown;
  audience?: unknown;
  sharedFields?: unknown;
  now?: string;
}): GroupActivity {
  const now = time(input.now ?? new Date().toISOString(), 'La fecha');
  const startsAt = time(input.startsAt, 'El inicio');
  if (Date.parse(startsAt) <= Date.parse(now) - 60_000) throw new Error('La actividad debe empezar en el futuro');
  const duration = Number(input.durationMin);
  if (!Number.isInteger(duration) || duration < 15 || duration > MAX_DURATION_MIN) {
    throw new Error(`Duración: entre 15 y ${MAX_DURATION_MIN} minutos`);
  }
  const capacity = Number(input.capacity);
  if (!Number.isInteger(capacity) || capacity < 2 || capacity > MAX_CAPACITY) throw new Error(`Cupo: entre 2 y ${MAX_CAPACITY} personas`);
  if (input.audience === 'public') {
    throw new Error('Las actividades públicas necesitan controles antiabuso que llegan en la Wave 3; por ahora son por invitación');
  }
  if (input.audience !== undefined && input.audience !== 'invited' && input.audience !== 'group') throw new Error('Audiencia inválida');
  const description = input.description === undefined || input.description === null || input.description === ''
    ? undefined
    : clean(String(input.description), 'La descripción', 500);
  return {
    v: 1,
    id: `act_${newId()}`,
    title: clean(String(input.title ?? ''), 'El título', 80),
    description,
    startsAt,
    timeZone: validateTimeZone(input.timeZone),
    durationMin: duration,
    location: validateLocation(input.location),
    capacity,
    organizerAlias: alias(input.organizerAlias),
    audience: (input.audience as Audience | undefined) ?? 'invited',
    sharedFields: input.sharedFields === undefined
      ? ['title', 'time', 'location', 'capacity', 'organizer']
      : validateFields(input.sharedFields, 'Campos compartidos'),
    createdAt: now,
    updatedAt: now
  };
}

export function validateGroupActivity(value: unknown): GroupActivity {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Actividad inválida');
  const activity = value as Record<string, unknown>;
  const allowed = [
    'v', 'id', 'title', 'description', 'startsAt', 'timeZone', 'durationMin', 'location', 'capacity',
    'organizerAlias', 'audience', 'sharedFields', 'createdAt', 'updatedAt', 'cancelledAt', 'cancelReason'
  ];
  if (!Object.keys(activity).every((key) => allowed.includes(key))) throw new Error('Actividad con campos desconocidos');
  if (activity.v !== 1) throw new Error('Actividad de versión desconocida');
  if (typeof activity.id !== 'string' || !/^act_[A-Za-z0-9]{8,40}$/.test(activity.id)) throw new Error('Identificador de actividad inválido');
  if (activity.audience !== 'invited' && activity.audience !== 'group') throw new Error('Audiencia inválida');
  const duration = Number(activity.durationMin);
  const capacity = Number(activity.capacity);
  if (!Number.isInteger(duration) || duration < 15 || duration > MAX_DURATION_MIN) throw new Error('Duración inválida');
  if (!Number.isInteger(capacity) || capacity < 2 || capacity > MAX_CAPACITY) throw new Error('Cupo inválido');
  const result: GroupActivity = {
    v: 1,
    id: activity.id,
    title: clean(String(activity.title ?? ''), 'El título', 80),
    startsAt: time(activity.startsAt, 'El inicio'),
    timeZone: validateTimeZone(activity.timeZone),
    durationMin: duration,
    location: validateLocation(activity.location),
    capacity,
    organizerAlias: alias(activity.organizerAlias),
    audience: activity.audience,
    sharedFields: validateFields(activity.sharedFields, 'Campos compartidos'),
    createdAt: time(activity.createdAt, 'La fecha de creación'),
    updatedAt: time(activity.updatedAt, 'La fecha de actualización')
  };
  if (activity.description !== undefined) result.description = clean(String(activity.description), 'La descripción', 500);
  if (activity.cancelledAt !== undefined) {
    result.cancelledAt = time(activity.cancelledAt, 'La fecha de cancelación');
    if (activity.cancelReason !== undefined) result.cancelReason = clean(String(activity.cancelReason), 'El motivo', 200);
  }
  return result;
}

export function validateInvitation(value: unknown): Invitation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invitación inválida');
  const invitation = value as Record<string, unknown>;
  if (!Object.keys(invitation).every((key) => ['v', 'id', 'activityId', 'inviteeAlias', 'fields', 'createdAt', 'expiresAt', 'revokedAt'].includes(key))) {
    throw new Error('Invitación con campos desconocidos');
  }
  if (invitation.v !== 1) throw new Error('Invitación de versión desconocida');
  if (typeof invitation.id !== 'string' || !/^inv_[A-Za-z0-9]{8,40}$/.test(invitation.id)) throw new Error('Identificador de invitación inválido');
  if (typeof invitation.activityId !== 'string' || !/^act_[A-Za-z0-9]{8,40}$/.test(invitation.activityId)) throw new Error('Actividad de la invitación inválida');
  const createdAt = time(invitation.createdAt, 'La fecha de la invitación');
  const expiresAt = time(invitation.expiresAt, 'La caducidad');
  const lifetimeMs = Date.parse(expiresAt) - Date.parse(createdAt);
  // The 1–90 day bound is a property of the record, not only of the creation form: a stored
  // invitation with a decade-long expiry, or one that expires within the hour, must not survive
  // a re-read and keep projecting.
  if (lifetimeMs < MIN_INVITATION_DAYS * 86_400_000) {
    throw new Error(`Caducidad: al menos ${MIN_INVITATION_DAYS} día(s) desde la creación`);
  }
  if (lifetimeMs > MAX_INVITATION_DAYS * 86_400_000) {
    throw new Error(`Caducidad: como máximo ${MAX_INVITATION_DAYS} días desde la creación`);
  }
  const result: Invitation = {
    v: 1,
    id: invitation.id,
    activityId: invitation.activityId,
    inviteeAlias: alias(invitation.inviteeAlias),
    fields: validateFields(invitation.fields, 'Campos de la invitación'),
    createdAt,
    expiresAt
  };
  if (invitation.revokedAt !== undefined) result.revokedAt = time(invitation.revokedAt, 'La fecha de revocación');
  return result;
}

export function validateRsvp(value: unknown): Rsvp {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Respuesta inválida');
  const rsvp = value as Record<string, unknown>;
  if (!Object.keys(rsvp).every((key) => ['v', 'id', 'activityId', 'alias', 'state', 'at'].includes(key))) throw new Error('Respuesta con campos desconocidos');
  if (rsvp.v !== 1) throw new Error('Respuesta de versión desconocida');
  if (typeof rsvp.id !== 'string' || !/^rsv_[A-Za-z0-9]{8,40}$/.test(rsvp.id)) throw new Error('Identificador de respuesta inválido');
  if (typeof rsvp.activityId !== 'string' || !/^act_[A-Za-z0-9]{8,40}$/.test(rsvp.activityId)) throw new Error('Actividad de la respuesta inválida');
  if (!RSVP_LABELS.some((option) => option.id === rsvp.state)) throw new Error('Estado de respuesta inválido');
  return {
    v: 1,
    id: rsvp.id,
    activityId: rsvp.activityId,
    alias: alias(rsvp.alias),
    state: rsvp.state as RsvpState,
    at: time(rsvp.at, 'La fecha de la respuesta')
  };
}

const isBlocked = (who: string, blocked: readonly string[] | undefined): boolean =>
  Boolean(blocked?.some((entry) => entry.trim().toLowerCase() === who.toLowerCase()));

export function createInvitation(
  activity: GroupActivity,
  input: { inviteeAlias: unknown; fields?: unknown; expiresDays?: unknown; now?: string; blockedAliases?: readonly string[] }
): Invitation {
  const valid = validateGroupActivity(activity);
  if (valid.cancelledAt) throw new Error('La actividad está cancelada');
  const now = time(input.now ?? new Date().toISOString(), 'La fecha');
  const invitee = alias(input.inviteeAlias);
  // A local block is a local decision: it must gate this device's own invitations and
  // responses, not only the visibility of the blocked alias.
  if (isBlocked(invitee, input.blockedAliases)) throw new Error('Ese alias está bloqueado en este dispositivo');
  const days = input.expiresDays === undefined ? 7 : Number(input.expiresDays);
  if (!Number.isFinite(days) || days < MIN_INVITATION_DAYS || days > MAX_INVITATION_DAYS) throw new Error(`Caducidad: entre ${MIN_INVITATION_DAYS} y ${MAX_INVITATION_DAYS} días`);
  const fields = input.fields === undefined ? valid.sharedFields : validateFields(input.fields, 'Campos de la invitación');
  if (!fields.every((field) => valid.sharedFields.includes(field))) {
    throw new Error('La invitación no puede compartir campos que la actividad no comparte');
  }
  return validateInvitation({
    v: 1,
    id: `inv_${newId()}`,
    activityId: valid.id,
    inviteeAlias: invitee,
    fields,
    createdAt: now,
    expiresAt: new Date(Date.parse(now) + days * 86_400_000).toISOString()
  });
}

export function invitationStatus(invitation: Invitation, now = new Date().toISOString()): InvitationStatus {
  if (invitation.revokedAt) return 'revoked';
  return Date.parse(invitation.expiresAt) <= Date.parse(now) ? 'expired' : 'active';
}

export function revokeInvitation(invitation: Invitation, now = new Date().toISOString()): Invitation {
  if (invitation.revokedAt) return invitation;
  return validateInvitation({ ...invitation, revokedAt: now });
}

export function cancelActivity(activity: GroupActivity, input: { reason?: string; now?: string } = {}): GroupActivity {
  const valid = validateGroupActivity(activity);
  if (valid.cancelledAt) throw new Error('La actividad ya está cancelada');
  const now = time(input.now ?? new Date().toISOString(), 'La fecha');
  const reason = input.reason?.trim() ? clean(input.reason, 'El motivo', 200) : undefined;
  return validateGroupActivity({
    ...valid,
    updatedAt: now,
    cancelledAt: now,
    ...(reason ? { cancelReason: reason } : {})
  });
}

export function activityStatus(activity: GroupActivity, now = new Date().toISOString()): ActivityStatus {
  if (activity.cancelledAt) return 'cancelled';
  return Date.parse(activity.startsAt) < Date.parse(now) ? 'past' : 'upcoming';
}

export const goingAliases = (activityId: string, rsvps: readonly Rsvp[]): string[] => {
  const rows = rsvps.filter((rsvp) => rsvp.activityId === activityId && rsvp.state === 'going');
  return [...new Set(rows.map((rsvp) => rsvp.alias.toLowerCase()))];
};

export function rsvpActivity(
  activity: GroupActivity,
  rsvps: readonly Rsvp[],
  input: { alias: unknown; state: RsvpState; now?: string; blockedAliases?: readonly string[] }
): Rsvp[] {
  const valid = validateGroupActivity(activity);
  const now = time(input.now ?? new Date().toISOString(), 'La fecha');
  if (valid.cancelledAt) throw new Error('La actividad está cancelada');
  if (activityStatus(valid, now) === 'past') throw new Error('La actividad ya ocurrió');
  const who = alias(input.alias);
  if (isBlocked(who, input.blockedAliases)) throw new Error('Ese alias está bloqueado en este dispositivo');
  if (!RSVP_LABELS.some((option) => option.id === input.state)) throw new Error('Estado de respuesta inválido');
  const going = goingAliases(valid.id, rsvps).filter((row) => row !== who.toLowerCase());
  if (input.state === 'going' && going.length >= valid.capacity) throw new Error('Cupo completo');
  const record = validateRsvp({ v: 1, id: `rsv_${newId()}`, activityId: valid.id, alias: who, state: input.state, at: now });
  return [...rsvps.filter((row) => !(row.activityId === valid.id && row.alias.toLowerCase() === who.toLowerCase())), record];
}

/**
 * The only projection another person may receive. Null means "share nothing", which is the
 * answer for an inactive invitation, an invitation whose fields no longer overlap the activity,
 * a cancelled activity, or an activity that already happened.
 */
export function invitationProjection(
  activity: GroupActivity,
  invitation: Invitation,
  now = new Date().toISOString()
): Record<string, unknown> | null {
  if (invitation.activityId !== activity.id) return null;
  if (invitationStatus(invitation, now) !== 'active') return null;
  if (activityStatus(activity, now) !== 'upcoming') return null;
  const shared = invitation.fields.filter((field) => activity.sharedFields.includes(field));
  if (!shared.length) return null;
  const projection: Record<string, unknown> = {};
  for (const field of shared) {
    if (field === 'time') projection.time = { startsAt: activity.startsAt, timeZone: activity.timeZone, durationMin: activity.durationMin };
    else if (field === 'location') projection.location = activity.location;
    else if (field === 'capacity') projection.capacity = activity.capacity;
    else if (field === 'organizer') projection.organizer = activity.organizerAlias;
    else if (field === 'title') projection.title = activity.title;
    else if (field === 'description' && activity.description) projection.description = activity.description;
  }
  return projection;
}

function newId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const raw = cryptoApi?.randomUUID ? cryptoApi.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return raw.slice(0, 32);
}
