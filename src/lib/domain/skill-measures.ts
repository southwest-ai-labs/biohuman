/**
 * Off-catalogue skills the exercise database cannot represent.
 *
 * The catalogue has no freestanding handstand balance: it is a held skill, not a rep or a
 * timed set of a catalogue exercise. Recording it as a fake exercise would corrupt the
 * exercise history and the health interchange file, so it lives here as a small on-device
 * measurement series. It is included in the encrypted full backup and in nothing else.
 */

export type OffCatalogueSkillId = 'handstand-free';

export interface OffCatalogueSkill {
  id: OffCatalogueSkillId;
  es: string;
  en: string;
  metric: 'durationS';
  /** Short, non-medical instruction shown next to the input. */
  hintEs: string;
  hintEn: string;
}

export const OFF_CATALOGUE_SKILLS: readonly OffCatalogueSkill[] = [
  {
    id: 'handstand-free',
    es: 'Equilibrio de pino libre',
    en: 'Freestanding handstand balance',
    metric: 'durationS',
    hintEs: 'Mejor tiempo mantenido sin apoyo en una serie.',
    hintEn: 'Best time held without support in one attempt.'
  }
];

export interface SkillMeasure {
  id: string;
  skill: OffCatalogueSkillId;
  metric: 'durationS';
  value: number;
  at: string;
}

const KEYS = 'id skill metric value at';
const isTime = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v));

/** Strict at the storage boundary: seconds between 0.1 and 3600, known skill only. */
export function validateSkillMeasure(x: unknown): SkillMeasure {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw Error('Marca inválida');
  const m = x as Record<string, unknown>;
  if (!Object.keys(m).every((k) => KEYS.split(' ').includes(k))) throw Error('Marca inválida');
  if (typeof m.id !== 'string' || !/^[A-Za-z0-9_:.@/-]{1,200}$/.test(m.id)) throw Error('Marca inválida');
  if (!OFF_CATALOGUE_SKILLS.some((s) => s.id === m.skill)) throw Error('Habilidad no registrable');
  if (m.metric !== 'durationS') throw Error('Métrica inválida');
  if (typeof m.value !== 'number' || !Number.isFinite(m.value) || m.value < 0.1 || m.value > 3600) throw Error('Tiempo: 0,1–3600 s');
  if (!isTime(m.at)) throw Error('Fecha de la marca inválida');
  return { id: m.id, skill: m.skill as OffCatalogueSkillId, metric: 'durationS', value: Math.round(m.value * 10) / 10, at: m.at };
}

/** Newest first, one entry per id, bounded so a corrupt store cannot grow without limit. */
export function addSkillMeasure(list: readonly SkillMeasure[], measure: SkillMeasure, max = 500): SkillMeasure[] {
  const valid = validateSkillMeasure(measure);
  const next = [valid, ...list.filter((m) => m.id !== valid.id)];
  next.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return next.slice(0, max);
}

export interface SkillTrend {
  skill: OffCatalogueSkillId; count: number; bestS: number; lastS: number | null;
  bestAt: string | null; lastAt: string | null; averageS: number; deltaS: number | null;
}

/** Best, latest and change against the previous attempt, so progress is visible without a chart. */
export function skillTrend(list: readonly SkillMeasure[], skill: OffCatalogueSkillId): SkillTrend {
  const rows = list.filter((m) => m.skill === skill).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (!rows.length) return { skill, count: 0, bestS: 0, lastS: null, bestAt: null, lastAt: null, averageS: 0, deltaS: null };
  const best = rows.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    skill, count: rows.length, bestS: best.value, lastS: rows[0].value, bestAt: best.at, lastAt: rows[0].at,
    averageS: Math.round((rows.reduce((n, m) => n + m.value, 0) / rows.length) * 10) / 10,
    deltaS: rows[1] ? Math.round((rows[0].value - rows[1].value) * 10) / 10 : null
  };
}
