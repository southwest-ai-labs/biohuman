// BioHuman — Pure UI helpers for 4-tab navigation, prompt generation, tier badges & JSON export
import type { RuntimeTier } from '../agent-kit/runtime/types';
import type { DiffOperation } from '../agent-kit/types';
import { exportRoutinesAsAgentPlan } from './agent-plan';
import type { AgentCustomExercise, AgentProgram, AgentRoutineV2 } from './types';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  page: string;
  icon: 'today' | 'train' | 'plan' | 'agent' | 'library' | 'history' | 'exchange' | 'settings' | 'credits' | 'community' | 'camera';
}

export const PRIMARY_NAV_TABS: readonly NavItem[] = [
  { id: 'today', label: 'Hoy', href: '/', page: 'today', icon: 'today' },
  { id: 'train', label: 'Entrenar', href: '/entrenar', page: 'train', icon: 'train' },
  { id: 'plan', label: 'Plan', href: '/rutinas', page: 'routines', icon: 'plan' },
  { id: 'agent', label: 'Agente', href: '/agente', page: 'agent', icon: 'agent' },
];

export const SECONDARY_NAV_LINKS: readonly NavItem[] = [
  { id: 'posture', label: 'Postura (Cámara)', href: '/postura', page: 'posture', icon: 'camera' },
  { id: 'library', label: 'Biblioteca (302)', href: '/biblioteca', page: 'library', icon: 'library' },
  { id: 'history', label: 'Historial', href: '/historial', page: 'history', icon: 'history' },
  { id: 'exchange', label: 'Intercambio', href: '/intercambio', page: 'exchange', icon: 'exchange' },
  { id: 'community', label: 'Comunidad', href: '/comunidad', page: 'community', icon: 'community' },
  { id: 'settings', label: 'Ajustes', href: '/ajustes', page: 'settings', icon: 'settings' },
  { id: 'credits', label: 'Créditos CC BY-SA', href: '/creditos', page: 'credits', icon: 'credits' },
];

export const QUICK_AGENT_CHIPS: readonly { id: string; label: string; prompt: string }[] = [
  { id: 'trim-20', label: 'Ajustar a 20 min', prompt: 'Hoy solo tengo 20 min, ajusta la rutina' },
  { id: 'calisthenics-back', label: 'Espalda calistenia', prompt: 'Busca ejercicios de espalda en barra' },
  { id: 'weekly-check', label: 'Analizar semana', prompt: 'Analiza mi semana de entrenamiento' },
];

export const WORKOUT_AGENT_CHIPS: readonly { id: string; label: string; prompt: string }[] = [
  { id: 'log-8', label: '8 reps · RIR 2', prompt: 'Hice 8 reps RIR 2, descansa 90s' },
  { id: 'log-iso', label: '30s isométrico', prompt: 'Hice 30 segundos, descansa 60s' },
  { id: 'rest-90', label: 'Descanso 90s', prompt: 'Descansa 90s' },
];

export function tierBadgeLabel(tier: RuntimeTier, loadedPresetId?: string | null): string {
  switch (tier) {
    case 'tier0-mesh-offload':
      return 'Xavier · Mesh';
    case 'tier05-byok-provider':
      return loadedPresetId ? `BYOK · ${loadedPresetId}` : 'BYOK · Cloud';
    case 'tier3-webgpu-full':
      return loadedPresetId?.includes('3b') ? 'GPU · 3B' : 'GPU · 1.5B';
    case 'tier2-webgpu-mobile':
      return loadedPresetId?.includes('1b') ? 'GPU · 1B' : 'GPU · 0.5B';
    case 'tier1-builtin-ai':
      return 'Nativo · AI';
    case 'tier1-rules':
    default:
      return 'Local · Reglas';
  }
}

export function formatDiffBadge(op: DiffOperation): { symbol: string; label: string; tone: 'ok' | 'warn' | 'danger' | 'info' } {
  switch (op) {
    case 'add':
      return { symbol: '+', label: 'Nuevo', tone: 'ok' };
    case 'update':
      return { symbol: '~', label: 'Ajuste', tone: 'info' };
    case 'remove':
      return { symbol: '-', label: 'Quita', tone: 'danger' };
    case 'collision':
      return { symbol: '!', label: 'ID existente', tone: 'warn' };
  }
}

/**
 * Generates a complete, self-contained prompt that any external LLM (Gemini, Claude, ChatGPT, Xavier)
 * can follow to emit a valid biohuman/agent-plan-v1 JSON plan.
 */
export function buildExternalAgentPrompt(originUrl = 'https://biohuman.swal.network'): string {
  const base = originUrl.replace(/\/+$/, '');
  return [
    'Actúa como entrenador de fuerza, calistenia y movilidad. Genera una rutina o bloque semanal importable en mi app BioHuman siguiendo ESTRICTAMENTE el contrato `biohuman/agent-plan-v1`.',
    '',
    `Reglas completas: ${base}/agent-rules.md`,
    `Índice oficial de 302 ejercicios (slugs exactos wg:*): ${base}/exercises-index.json`,
    '',
    'REGLAS OBLIGATORIAS:',
    '1. Devuelve UN ÚNICO bloque JSON válido (sin comentarios ni claves inventadas) con `"schema": "biohuman/agent-plan-v1"`, `"generatedAt"` (ISO-8601 UTC), `"generatedBy"`, `"summary"`, `"safetyNotes"`, `"routines"` (v: 2) y opcionalmente `"customExercises"` y `"program"`.',
    '2. Prioriza referencias oficiales `"wg:<slug>"` del índice. Si necesitas un ejercicio que no exista en los 302 oficiales, usa `"custom:<slug-kebab-case>"` y decláralo en `"customExercises"` con `slug`, `name`, `name_es`, `muscleGroup`, `equipment`, `exerciseType` (`weight_reps | bodyweight_reps | assisted_bodyweight | duration | distance_duration`) e `instructions`.',
    '3. Cada ítem en `routines[].items[]` requiere: `ref`, `mode` (`reps|time|cardio`), `sets` (1..20), `reps`, `weightKg`, `durationS`, `distanceM`, `restS` (0..600), `prog` (`none|linear|double|greyskull|time`), `goal` (`strength|hypertrophy|endurance|mobility|skill`).',
    '4. Si `mode === "reps"`, `reps >= 1` (y si hay `repsMin`, `repsMin <= reps`). Si `mode === "time"`, `durationS >= 1`.',
    '5. PROHIBIDO incluir campos médicos (`injuries`, `diagnosis`, `medications`, `symptoms`, `medicalNotes`).',
    '',
    'Mi objetivo y contexto para esta rutina:',
    '[ESCRIBE AQUÍ TU OBJETIVO, EQUIPO, DÍAS/SEMANA Y TIEMPO POR SESIÓN — O PEGA TU CONTEXTO SEGURO DE BIOHUMAN]',
  ].join('\n');
}

export function serializeRoutinePlanJson(
  routines: readonly AgentRoutineV2[],
  opts: {
    customExercises?: AgentCustomExercise[];
    program?: AgentProgram;
    summary?: string;
    now?: string;
  } = {},
): string {
  const doc = exportRoutinesAsAgentPlan(routines, opts);
  return JSON.stringify(doc, null, 2) + '\n';
}

export function slugifyFilename(name: string): string {
  const clean = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean || 'biohuman-rutina';
}
