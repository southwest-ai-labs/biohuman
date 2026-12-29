/**
 * Opt-in sharing of a *metric*, for Wave 3 — with no transport attached yet.
 *
 * The personal layer stays local: nothing in this module reads a workout, a body metric, a
 * Strava record or a note. A person may consent to publish a small, closed set of derived
 * numbers (`SHARE_METRICS`) to one audience for a bounded window, and `shareProjection()` is the
 * only function that turns a consent plus local values into something another device may see.
 *
 * Three independent gates must all be open before anything can leave:
 *   1. a consent record that is active, not revoked and not expired, with an audience that is
 *      not `self`;
 *   2. values that are inside a closed allowlist and a plausible range;
 *   3. `PUBLIC_EDGE_MESH_ENABLED` exactly `true`/`1` **and** an explicit signaling URL.
 * `publishableShare()` is the single entry point for a future adapter; it returns `null` while
 * any gate is closed, so an adapter cannot publish by accident.
 *
 * There is no `public` audience here: it needs the abuse controls Wave 3 has not built.
 */

export const SHARE_METRICS = ['handstand-best-seconds', 'sessions-this-week', 'plan-adherence-pct'] as const;
export type ShareMetricId = (typeof SHARE_METRICS)[number];

/** Closed bounds per metric: a corrupted or substituted value cannot inflate a leaderboard. */
export const METRIC_BOUNDS: Record<ShareMetricId, { min: number; max: number; decimals: number }> = {
  'handstand-best-seconds': { min: 0.1, max: 3600, decimals: 1 },
  'sessions-this-week': { min: 0, max: 50, decimals: 0 },
  'plan-adherence-pct': { min: 0, max: 100, decimals: 0 }
};

export const METRIC_LABELS: Record<ShareMetricId, { es: string; en: string }> = {
  'handstand-best-seconds': { es: 'Mejor equilibrio de pino (s)', en: 'Best handstand balance (s)' },
  'sessions-this-week': { es: 'Sesiones esta semana', en: 'Sessions this week' },
  'plan-adherence-pct': { es: 'Cumplimiento del plan (%)', en: 'Plan adherence (%)' }
};

/** `self` means local only; `invited` and `group` are the audiences Wave 3 knows how to bound. */
export type ShareAudience = 'self' | 'invited' | 'group';
export type ConsentStatus = 'active' | 'revoked' | 'expired' | 'not-yet';

export const MIN_SHARE_DAYS = 1;
export const MAX_SHARE_DAYS = 90;
export const MIN_PERIOD_DAYS = 7;
export const MAX_PERIOD_DAYS = 90;
export const MAX_METRICS = SHARE_METRICS.length;

export interface ShareConsent {
  v: 1;
  id: string;
  audience: ShareAudience;
  /** Opaque recipient ID or group ID. Required for every non-local audience. */
  audienceId?: string;
  /** Never empty, never a metric outside `SHARE_METRICS`. */
  metrics: ShareMetricId[];
  /** The window the shared numbers describe, in days. */
  periodDays: number;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
}

export const ENABLED_FLAG = 'PUBLIC_EDGE_MESH_ENABLED';
export const SIGNALING_FLAG = 'PUBLIC_EDGE_MESH_SIGNALING_URL';

const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/;
const CONSENT_ID = /^shr_[A-Za-z0-9]{8,40}$/;
const AUDIENCE_ID = /^aud_[A-Za-z0-9]{8,40}$/;
const CONSENT_KEYS = ['v', 'id', 'audience', 'audienceId', 'metrics', 'periodDays', 'createdAt', 'expiresAt', 'revokedAt'];

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && TIME.test(value) && Number.isFinite(Date.parse(value));

function readFlag(name: string): unknown {
  const fromBuild = (import.meta as unknown as { env?: Record<string, unknown> }).env?.[name];
  if (fromBuild !== undefined) return fromBuild;
  const node = (globalThis as { process?: { env?: Record<string, unknown> } }).process;
  return node?.env?.[name];
}

/** Hard flag: absent means off. Read per call so importing this module opens nothing. */
export function meshEnabled(): boolean {
  const flag = readFlag(ENABLED_FLAG);
  return flag === 'true' || flag === '1';
}

/** An explicit http(s) signaling URL is required; there is no default server to fall back to. */
export function signalingConfigured(): boolean {
  const raw = readFlag(SIGNALING_FLAG);
  if (typeof raw !== 'string') return false;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Transport gate: the adapter may run only when both the flag and the signaling URL exist. */
export function publicationAllowed(): boolean {
  return meshEnabled() && signalingConfigured();
}

const newId = (): string => {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

const time = (value: unknown, field: string): string => {
  if (!isTime(value)) throw new Error(`${field}: fecha inválida`);
  return value;
};

export function validateShareMetrics(value: unknown): ShareMetricId[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error('Elige al menos una métrica para compartir');
  const metrics = value.map((entry) => {
    if (!SHARE_METRICS.includes(entry as ShareMetricId)) throw new Error('Métrica no compartible');
    return entry as ShareMetricId;
  });
  if (new Set(metrics).size !== metrics.length) throw new Error('Métrica repetida');
  return metrics;
}

export function validateShareConsent(value: unknown): ShareConsent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Consentimiento inválido');
  const consent = value as Record<string, unknown>;
  if (!Object.keys(consent).every((key) => CONSENT_KEYS.includes(key))) throw new Error('Consentimiento con campos desconocidos');
  if (consent.v !== 1) throw new Error('Consentimiento de versión desconocida');
  if (typeof consent.id !== 'string' || !CONSENT_ID.test(consent.id)) throw new Error('Identificador de consentimiento inválido');
  if (consent.audience === 'public') throw new Error('La audiencia pública necesita los controles de abuso de la Wave 3');
  if (!['self', 'invited', 'group'].includes(consent.audience as string)) throw new Error('Audiencia inválida');
  const audience = consent.audience as ShareAudience;
  if (audience === 'self' && consent.audienceId !== undefined) throw new Error('La audiencia local no lleva destino');
  if (audience !== 'self' && (typeof consent.audienceId !== 'string' || !AUDIENCE_ID.test(consent.audienceId))) {
    throw new Error('La audiencia invitada o de grupo necesita un id opaco de destino');
  }
  if (typeof consent.periodDays !== 'number' || !Number.isInteger(consent.periodDays) || consent.periodDays < MIN_PERIOD_DAYS || consent.periodDays > MAX_PERIOD_DAYS) {
    throw new Error(`Periodo: entre ${MIN_PERIOD_DAYS} y ${MAX_PERIOD_DAYS} días`);
  }
  const createdAt = time(consent.createdAt, 'La fecha del consentimiento');
  const expiresAt = time(consent.expiresAt, 'La caducidad');
  const lifetimeMs = Date.parse(expiresAt) - Date.parse(createdAt);
  // The window is a property of the record, not only of the form that created it.
  if (lifetimeMs < MIN_SHARE_DAYS * 86_400_000) throw new Error(`Caducidad: al menos ${MIN_SHARE_DAYS} día desde la creación`);
  if (lifetimeMs > MAX_SHARE_DAYS * 86_400_000) throw new Error(`Caducidad: como máximo ${MAX_SHARE_DAYS} días desde la creación`);
  const result: ShareConsent = {
    v: 1,
    id: consent.id,
    audience,
    metrics: validateShareMetrics(consent.metrics),
    periodDays: consent.periodDays,
    createdAt,
    expiresAt
  };
  if (consent.audienceId !== undefined) result.audienceId = consent.audienceId as string;
  if (consent.revokedAt !== undefined) result.revokedAt = time(consent.revokedAt, 'La fecha de revocación');
  return result;
}

export function createShareConsent(input: {
  audience?: unknown;
  audienceId?: unknown;
  metrics: unknown;
  periodDays?: unknown;
  expiresDays?: unknown;
  now?: string;
}): ShareConsent {
  const now = time(input.now ?? new Date().toISOString(), 'La fecha');
  const days = input.expiresDays === undefined ? 30 : Number(input.expiresDays);
  if (!Number.isFinite(days) || days < MIN_SHARE_DAYS || days > MAX_SHARE_DAYS) {
    throw new Error(`Caducidad: entre ${MIN_SHARE_DAYS} y ${MAX_SHARE_DAYS} días`);
  }
  return validateShareConsent({
    v: 1,
    id: `shr_${newId()}`,
    audience: input.audience === undefined ? 'self' : input.audience,
    ...(input.audienceId === undefined ? {} : { audienceId: input.audienceId }),
    metrics: input.metrics,
    periodDays: input.periodDays === undefined ? MIN_PERIOD_DAYS : input.periodDays,
    createdAt: now,
    expiresAt: new Date(Date.parse(now) + days * 86_400_000).toISOString()
  });
}

export function consentStatus(consent: ShareConsent, now = new Date().toISOString()): ConsentStatus {
  if (consent.revokedAt) return 'revoked';
  if (Date.parse(consent.createdAt) > Date.parse(now)) return 'not-yet';
  return Date.parse(consent.expiresAt) <= Date.parse(now) ? 'expired' : 'active';
}

export function revokeShareConsent(consent: ShareConsent, now = new Date().toISOString()): ShareConsent {
  if (consent.revokedAt) return consent;
  return validateShareConsent({ ...consent, revokedAt: now });
}

export const isShareable = (consent: ShareConsent, now?: string): boolean =>
  consentStatus(consent, now) === 'active' && consent.audience !== 'self';

export type ShareValues = Partial<Record<ShareMetricId, number>>;

/**
 * Values are validated against the consent itself: a metric that was not consented is a
 * programming error, not something to silently drop.
 */
export function validateShareValues(consent: ShareConsent, values: ShareValues): ShareValues {
  const keys = Object.keys(values);
  if (keys.length === 0) throw new Error('No hay valores para compartir');
  const result: ShareValues = {};
  for (const key of keys) {
    if (!consent.metrics.includes(key as ShareMetricId)) throw new Error(`La métrica "${key}" no está consentida`);
    const bounds = METRIC_BOUNDS[key as ShareMetricId];
    const value = values[key as ShareMetricId];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < bounds.min || value > bounds.max) {
      throw new Error(`Valor fuera de rango para "${key}"`);
    }
    const factor = 10 ** bounds.decimals;
    result[key as ShareMetricId] = Math.round(value * factor) / factor;
  }
  return result;
}

export interface ShareProjection {
  audience: ShareAudience;
  audienceId?: string;
  metrics: { id: ShareMetricId; value: number }[];
  periodDays: number;
  at: string;
}

/**
 * The only way a consent becomes something another device could read. `null` means "nothing to
 * share": local audience, revoked, expired, not yet valid, or a metric without a value.
 */
export function shareProjection(consent: ShareConsent, values: ShareValues, now = new Date().toISOString()): ShareProjection | null {
  const valid = validateShareConsent(consent);
  if (!isShareable(valid, now)) return null;
  let checked: ShareValues;
  try {
    checked = validateShareValues(valid, { ...values });
  } catch {
    return null;
  }
  const metrics = valid.metrics
    .filter((id) => typeof checked[id] === 'number')
    .map((id) => ({ id, value: checked[id] as number }));
  if (metrics.length === 0) return null;
  return {
    audience: valid.audience,
    ...(valid.audienceId === undefined ? {} : { audienceId: valid.audienceId }),
    metrics,
    periodDays: valid.periodDays,
    at: time(now, 'La fecha')
  };
}

/**
 * The single call a future Edge Mesh adapter may use. It is `null` unless the transport gate is
 * open *and* the consent projects something, so "no consent" and "no transport" both mean silent.
 */
export function publishableShare(consent: ShareConsent, values: ShareValues, now = new Date().toISOString()): ShareProjection | null {
  if (!publicationAllowed()) return null;
  return shareProjection(consent, values, now);
}

/** Structural refusal of a raw record: only the closed metric allowlist survives. */
export function metricFromRawRecord(record: Record<string, unknown>): ShareMetricId | null {
  const candidate = record.metric ?? record.id;
  return SHARE_METRICS.includes(candidate as ShareMetricId) ? (candidate as ShareMetricId) : null;
}
