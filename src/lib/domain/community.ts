/**
 * Community identity, deliberately independent from the health profile.
 *
 * BioHuman keeps workouts, body metrics and Strava data on the device. This module owns the
 * other identity a person may want for optional group activity: a pseudonym, a discoverability
 * switch and the moderation records (blocks and reports) that must exist before any social
 * surface opens. It never reads a health record, never asks for a legal name, and nothing here
 * is shown to anybody by default — `publicProjection` returns null unless discoverability was
 * explicitly turned on.
 *
 * Wave 2 stores this locally only. Transport is Wave 3 and stays behind its own gate.
 */

export type BlockReason = 'unwanted-contact' | 'harassment' | 'other';
export type ReportCategory = 'spam' | 'harassment' | 'impersonation' | 'other';
export type AllowInvitations = 'nobody' | 'known';

export interface CommunityProfile {
  v: 1;
  id: string;
  /** Pseudonym shown to other people. Never a legal-name field. */
  alias: string;
  /** Default false: nobody can find the profile until the person opts in. */
  discoverable: boolean;
  /** Default 'nobody': invitations are refused unless the person opts in. */
  allowInvitations: AllowInvitations;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityBlock {
  id: string;
  alias: string;
  reason: BlockReason;
  at: string;
}

export interface CommunityReport {
  id: string;
  alias: string;
  category: ReportCategory;
  note?: string;
  at: string;
  /** Local queue only: nothing is transmitted, so nothing can be marked resolved remotely. */
  status: 'queued';
}

export interface CommunityState {
  profile: CommunityProfile | null;
  blocks: CommunityBlock[];
  reports: CommunityReport[];
}

export const MAX_BLOCKS = 500;
export const MAX_REPORTS = 500;

const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/;
const ALIAS = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{2,31}$/u;
/** Contact details and coordinates never belong in a pseudonym, a note or a block reason. */
const CONTACT = [
  /@/,
  /:\/\//i,
  /www\./i,
  /\b\d{7,}\b/,
  /* Digits separated only by spaces, dots or dashes are a phone number: "+57 300 123 4567". */
  /(?:\d[\s.-]*){7,}/,
  /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/
];

export const emptyCommunity = (): CommunityState => ({ profile: null, blocks: [], reports: [] });

export const normalizeAlias = (raw: string): string => raw.trim().replace(/\s+/g, ' ');

function clean(text: string, field: string): string {
  if (CONTACT.some((pattern) => pattern.test(text))) {
    throw new Error(`${field} no puede contener datos de contacto (correo, teléfono, enlace ni coordenadas)`);
  }
  return text;
}

function time(value: unknown, field: string): string {
  if (typeof value !== 'string' || !TIME.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new Error(`${field} no es una fecha ISO válida`);
  }
  return value;
}

export function validateAlias(raw: unknown): string {
  if (typeof raw !== 'string') throw new Error('Alias inválido');
  const alias = normalizeAlias(raw);
  if (!ALIAS.test(alias)) {
    throw new Error('Alias: 3–32 caracteres; letras, números, espacio, punto, guion o guion bajo; debe empezar por letra o número');
  }
  return clean(alias, 'El alias');
}

export function createCommunityProfile(input: { alias: unknown; now?: string }): CommunityProfile {
  const now = time(input.now ?? new Date().toISOString(), 'La fecha');
  return {
    v: 1,
    id: `com_${newId()}`,
    alias: validateAlias(input.alias),
    discoverable: false,
    allowInvitations: 'nobody',
    createdAt: now,
    updatedAt: now
  };
}

export function updateCommunityProfile(
  profile: CommunityProfile,
  patch: { alias?: unknown; discoverable?: unknown; allowInvitations?: unknown },
  now = new Date().toISOString()
): CommunityProfile {
  const next: CommunityProfile = {
    ...profile,
    alias: patch.alias === undefined ? profile.alias : validateAlias(patch.alias),
    discoverable: patch.discoverable === undefined ? profile.discoverable : patch.discoverable === true,
    allowInvitations:
      patch.allowInvitations === undefined
        ? profile.allowInvitations
        : patch.allowInvitations === 'known'
          ? 'known'
          : 'nobody',
    updatedAt: time(now, 'La fecha')
  };
  return validateCommunityProfile(next);
}

export function validateCommunityProfile(value: unknown): CommunityProfile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Perfil comunitario inválido');
  const profile = value as Record<string, unknown>;
  const allowed = ['v', 'id', 'alias', 'discoverable', 'allowInvitations', 'createdAt', 'updatedAt'];
  if (!Object.keys(profile).every((key) => allowed.includes(key))) throw new Error('Perfil comunitario con campos desconocidos');
  if (profile.v !== 1) throw new Error('Perfil comunitario de versión desconocida');
  if (typeof profile.id !== 'string' || !/^com_[A-Za-z0-9]{8,40}$/.test(profile.id)) throw new Error('Identificador comunitario inválido');
  if (typeof profile.discoverable !== 'boolean') throw new Error('Visibilidad comunitaria inválida');
  if (profile.allowInvitations !== 'nobody' && profile.allowInvitations !== 'known') throw new Error('Política de invitaciones inválida');
  return {
    v: 1,
    id: profile.id,
    alias: validateAlias(profile.alias),
    discoverable: profile.discoverable,
    allowInvitations: profile.allowInvitations,
    createdAt: time(profile.createdAt, 'La fecha de creación'),
    updatedAt: time(profile.updatedAt, 'La fecha de actualización')
  };
}

export function validateBlock(value: unknown): CommunityBlock {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Bloqueo inválido');
  const block = value as Record<string, unknown>;
  if (!Object.keys(block).every((key) => ['id', 'alias', 'reason', 'at'].includes(key))) throw new Error('Bloqueo con campos desconocidos');
  if (typeof block.id !== 'string' || !/^blk_[A-Za-z0-9]{8,40}$/.test(block.id)) throw new Error('Identificador de bloqueo inválido');
  if (!['unwanted-contact', 'harassment', 'other'].includes(block.reason as string)) throw new Error('Motivo de bloqueo inválido');
  return {
    id: block.id,
    alias: validateAlias(block.alias),
    reason: block.reason as BlockReason,
    at: time(block.at, 'La fecha del bloqueo')
  };
}

export function validateReport(value: unknown): CommunityReport {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Reporte inválido');
  const report = value as Record<string, unknown>;
  if (!Object.keys(report).every((key) => ['id', 'alias', 'category', 'note', 'at', 'status'].includes(key))) {
    throw new Error('Reporte con campos desconocidos');
  }
  if (typeof report.id !== 'string' || !/^rpt_[A-Za-z0-9]{8,40}$/.test(report.id)) throw new Error('Identificador de reporte inválido');
  if (!['spam', 'harassment', 'impersonation', 'other'].includes(report.category as string)) throw new Error('Categoría de reporte inválida');
  if (report.status !== 'queued') throw new Error('Estado de reporte inválido');
  let note: string | undefined;
  if (report.note !== undefined) {
    if (typeof report.note !== 'string' || report.note.length > 200) throw new Error('Nota de reporte inválida');
    note = clean(report.note.trim(), 'La nota del reporte') || undefined;
  }
  return {
    id: report.id,
    alias: validateAlias(report.alias),
    category: report.category as ReportCategory,
    note,
    at: time(report.at, 'La fecha del reporte'),
    status: 'queued'
  };
}

export function validateCommunityState(value: unknown): CommunityState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Estado comunitario inválido');
  const state = value as Record<string, unknown>;
  if (!Object.keys(state).every((key) => ['profile', 'blocks', 'reports'].includes(key))) throw new Error('Estado comunitario con campos desconocidos');
  const blocks = Array.isArray(state.blocks) ? state.blocks.map(validateBlock) : null;
  const reports = Array.isArray(state.reports) ? state.reports.map(validateReport) : null;
  if (!blocks || !reports) throw new Error('Estado comunitario inválido');
  if (blocks.length > MAX_BLOCKS || reports.length > MAX_REPORTS) throw new Error('Demasiados registros de moderación');
  return {
    profile: state.profile === null || state.profile === undefined ? null : validateCommunityProfile(state.profile),
    blocks,
    reports
  };
}

export function blockAlias(
  state: CommunityState,
  input: { alias: unknown; reason: BlockReason; now?: string }
): CommunityState {
  const alias = validateAlias(input.alias);
  if (!state.profile) throw new Error('Crea primero tu perfil comunitario');
  if (alias.toLowerCase() === state.profile.alias.toLowerCase()) throw new Error('No puedes bloquearte a ti mismo');
  if (state.blocks.some((block) => block.alias.toLowerCase() === alias.toLowerCase())) return state;
  if (state.blocks.length >= MAX_BLOCKS) throw new Error('Límite de bloqueos alcanzado');
  const block = validateBlock({ id: `blk_${newId()}`, alias, reason: input.reason, at: input.now ?? new Date().toISOString() });
  return { ...state, blocks: [...state.blocks, block] };
}

export function unblockAlias(state: CommunityState, alias: string): CommunityState {
  const normalized = validateAlias(alias).toLowerCase();
  return { ...state, blocks: state.blocks.filter((block) => block.alias.toLowerCase() !== normalized) };
}

export function reportAlias(
  state: CommunityState,
  input: { alias: unknown; category: ReportCategory; note?: string; now?: string }
): CommunityState {
  const alias = validateAlias(input.alias);
  if (!state.profile) throw new Error('Crea primero tu perfil comunitario');
  if (alias.toLowerCase() === state.profile.alias.toLowerCase()) throw new Error('No puedes reportarte a ti mismo');
  if (state.reports.length >= MAX_REPORTS) throw new Error('Límite de reportes alcanzado');
  const report = validateReport({
    id: `rpt_${newId()}`,
    alias,
    category: input.category,
    note: input.note?.trim() || undefined,
    at: input.now ?? new Date().toISOString(),
    status: 'queued'
  });
  return { ...state, reports: [...state.reports, report] };
}

export const isBlocked = (state: CommunityState, alias: string): boolean => {
  const normalized = normalizeAlias(alias).toLowerCase();
  return state.blocks.some((block) => block.alias.toLowerCase() === normalized);
};

/**
 * What another person may see. Independent of the health profile and null unless the person
 * explicitly enabled discoverability: the default answer to "what do I share?" is nothing.
 */
export function publicProjection(state: CommunityState): { alias: string } | null {
  return state.profile && state.profile.discoverable ? { alias: state.profile.alias } : null;
}

/** Total local deletion: profile, blocks and reports, with no tombstone left behind. */
export const eraseCommunity = (): CommunityState => emptyCommunity();

export const moderationSummary = (state: CommunityState) => ({
  blocks: state.blocks.length,
  reports: state.reports.length,
  queued: state.reports.filter((report) => report.status === 'queued').length
});

function newId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const raw = cryptoApi?.randomUUID ? cryptoApi.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return raw.slice(0, 32);
}
