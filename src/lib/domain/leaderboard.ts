/**
 * Leaderboard for Wave 3 — local model only, no transport.
 *
 * A ranking is the most exposing social surface in the product, so it is the narrowest one:
 * an entry exists only for a **group** consent (an `invited` audience is for one person, not a
 * ranking), it carries a single allowlisted metric and the pseudonym the person typed, and it
 * disappears when the consent that produced it is revoked or expires. `visibleEntries()` is the
 * only reader, and it re-checks the consent of every row, so revoking a consent retires the
 * entries instead of leaving them on screen.
 *
 * Nothing here reads a workout, a body metric or an identifier from the health layer.
 */
import { normalizeAlias, validateAlias } from './community';
import {
  consentStatus,
  createShareConsent,
  METRIC_BOUNDS,
  SHARE_METRICS,
  shareProjection,
  type ShareConsent,
  type ShareMetricId,
  type ShareValues
} from './sharing';

export interface LeaderboardEntry {
  v: 1;
  id: string;
  /** The consent that authorized this row; revoking it retires the row. */
  consentId: string;
  /** Opaque group destination; entries cannot bleed across invited groups. */
  audienceId: string;
  alias: string;
  metric: ShareMetricId;
  value: number;
  at: string;
  /** Local hide: the person keeps the consent but stops appearing here. */
  hidden?: boolean;
}

export const MAX_LEADERBOARD = 200;

const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/;
const ENTRY_KEYS = ['v', 'id', 'consentId', 'audienceId', 'alias', 'metric', 'value', 'at', 'hidden'];
const isTime = (value: unknown): value is string =>
  typeof value === 'string' && TIME.test(value) && Number.isFinite(Date.parse(value));

const newId = (): string => {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

export function validateLeaderboardEntry(value: unknown): LeaderboardEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Entrada de clasificación inválida');
  const entry = value as Record<string, unknown>;
  if (!Object.keys(entry).every((key) => ENTRY_KEYS.includes(key))) throw new Error('Entrada con campos desconocidos');
  if (entry.v !== 1) throw new Error('Entrada de versión desconocida');
  if (typeof entry.id !== 'string' || !/^lb_[A-Za-z0-9]{8,40}$/.test(entry.id)) throw new Error('Identificador de entrada inválido');
  if (typeof entry.consentId !== 'string' || !/^shr_[A-Za-z0-9]{8,40}$/.test(entry.consentId)) throw new Error('Consentimiento de la entrada inválido');
  if (typeof entry.audienceId !== 'string' || !/^aud_[A-Za-z0-9]{8,40}$/.test(entry.audienceId)) throw new Error('Destino de la entrada inválido');
  if (!SHARE_METRICS.includes(entry.metric as ShareMetricId)) throw new Error('Métrica no clasificable');
  const bounds = METRIC_BOUNDS[entry.metric as ShareMetricId];
  if (typeof entry.value !== 'number' || !Number.isFinite(entry.value) || entry.value < bounds.min || entry.value > bounds.max) {
    throw new Error('Valor fuera de rango');
  }
  if (!isTime(entry.at)) throw new Error('Fecha de la entrada inválida');
  const result: LeaderboardEntry = {
    v: 1,
    id: entry.id,
    consentId: entry.consentId,
    audienceId: entry.audienceId,
    alias: validateAlias(entry.alias),
    metric: entry.metric as ShareMetricId,
    value: Math.round(entry.value * 10 ** bounds.decimals) / 10 ** bounds.decimals,
    at: entry.at
  };
  if (entry.hidden !== undefined) {
    if (typeof entry.hidden !== 'boolean') throw new Error('Ocultamiento inválido');
    result.hidden = entry.hidden;
  }
  return result;
}

/**
 * A ranking row requires a `group` consent: an `invited` consent is a message to one person and
 * must never be turned into a public comparison. The value comes from `shareProjection`, so an
 * entry can never carry a number the consent did not allow.
 */
export function createLeaderboardEntry(input: {
  consent: ShareConsent;
  values: ShareValues;
  alias: unknown;
  now?: string;
  id?: string;
  hidden?: boolean;
}): LeaderboardEntry {
  const consent = input.consent;
  if (consent.audience !== 'group') throw new Error('Una clasificación solo admite consentimientos de grupo');
  const now = input.now ?? new Date().toISOString();
  const projection = shareProjection(consent, input.values, now);
  if (!projection) throw new Error('Ese consentimiento no permite compartir nada ahora mismo');
  if (!projection.audienceId) throw new Error('La clasificación necesita un destino de grupo');
  const [first] = projection.metrics;
  return validateLeaderboardEntry({
    v: 1,
    id: input.id ?? `lb_${newId()}`,
    consentId: consent.id,
    audienceId: projection.audienceId,
    alias: normalizeAlias(String(input.alias ?? '')),
    metric: first.id,
    value: first.value,
    at: now,
    ...(input.hidden === undefined ? {} : { hidden: input.hidden })
  });
}

/** Hiding is local and reversible; it does not revoke the consent. */
export function hideEntry(entry: LeaderboardEntry): LeaderboardEntry {
  return validateLeaderboardEntry({ ...entry, hidden: true });
}

export function showEntry(entry: LeaderboardEntry): LeaderboardEntry {
  const { hidden: _hidden, ...rest } = entry;
  return validateLeaderboardEntry(rest);
}

export interface VisibleOptions {
  metric: ShareMetricId;
  /** Required group destination; never combine private rankings from separate groups. */
  audienceId: string;
  /** The consents this device knows about; a row whose consent is missing, revoked or expired is dropped. */
  consents: readonly ShareConsent[];
  now?: string;
  limit?: number;
}

/**
 * The only reader. A row is visible when it matches the metric, is not hidden, and its consent is
 * still active — which is what makes revocation and expiry propagate to a surface that was already
 * rendered somewhere else.
 */
export function visibleEntries(entries: readonly LeaderboardEntry[], options: VisibleOptions): LeaderboardEntry[] {
  if (!/^aud_[A-Za-z0-9]{8,40}$/.test(options.audienceId)) throw new Error('Destino de grupo inválido');
  const now = options.now ?? new Date().toISOString();
  const limit = Math.min(options.limit ?? 50, MAX_LEADERBOARD);
  const live = new Set(
    options.consents.filter((consent) => consentStatus(consent, now) === 'active').map((consent) => consent.id)
  );
  return entries
    .map(validateLeaderboardEntry)
    .filter((entry) => entry.metric === options.metric && entry.audienceId === options.audienceId && !entry.hidden && live.has(entry.consentId))
    .sort((a, b) => b.value - a.value || Date.parse(a.at) - Date.parse(b.at))
    .slice(0, limit);
}

/** Convenience for the future adapter: a group consent plus the values produce a ranking row. */
export function groupConsent(
  input: { audienceId: unknown; metrics: unknown; periodDays?: unknown; expiresDays?: unknown; now?: string }
): ShareConsent {
  return createShareConsent({ ...input, audience: 'group' });
}
