import { metEnergy, metFor, ulid, type Workout } from './training';
import { exByRef, modeOf } from './model/catalogue';
import type { ActiveSessionV2, LoggedSet, Ref, RoutineV2, TrainingSession } from './model/types';

function resolveExercise(ref: string) {
  const ex = exByRef(ref);
  if (!ex) throw Error(`Ejercicio desconocido: ${ref}`);
  return ex;
}

export function validateRoutine(r: RoutineV2): void {
  if (!r.name.trim() || !r.items.length || r.items.length > 100) throw Error('Añade un nombre y ejercicios.');
  for (const x of r.items) {
    resolveExercise(x.ref);
    const mode=x.mode ?? modeOf(x.ref);
    if (!Number.isInteger(x.sets) || x.sets < 1 || x.sets > 100 ||
      (mode === 'reps' && (!Number.isInteger(x.reps) || x.reps < 1)) ||
      ![x.weightKg, x.durationS, x.distanceM, x.restS].every(Number.isFinite) || x.weightKg < 0 || x.restS < 0 ||
      (mode !== 'reps' && x.durationS <= 0) || (mode === 'cardio' && x.distanceM <= 0))
      throw Error('Revisa los objetivos de la rutina.');
  }
}
export function moveExercise(r: RoutineV2, index: number, direction: number): RoutineV2 {
  const items = r.items.slice(), next = index + direction;
  if (index < 0 || index >= items.length || next < 0 || next >= items.length) return r;
  [items[index], items[next]] = [items[next], items[index]];
  return {...r, items};
}
export const removeExercise = (r: RoutineV2, index: number): RoutineV2 => ({...r, items:r.items.filter((_,i)=>i!==index)});

export function startWorkout(routine: RoutineV2, bodyKg: number): ActiveSessionV2 {
  validateRoutine(routine);
  if (!Number.isFinite(bodyKg) || bodyKg < 20 || bodyKg > 400) throw Error('Masa corporal: 20–400 kg.');
  return {v:2, id:ulid(), routine:structuredClone(routine), startedAt:new Date().toISOString(), index:0,
    blocks:routine.items.map(i=>({ref:i.ref as Ref, mode:i.mode ?? modeOf(i.ref), sets:[], planned:structuredClone(i)})),
    restUntil:0, bodyKg, notes:'', perceivedEffort:7};
}
export function recordSet(active: ActiveSessionV2, input: Partial<LoggedSet>, editIndex?: number): ActiveSessionV2 {
  const b = active.blocks[active.index];
  if (!b) throw Error('Ejercicio desconocido');
  const e = resolveExercise(b.ref);
  const original=editIndex===undefined?undefined:b.sets[editIndex];
  if(original?.sides || original?.drops?.length || original?.clusters?.length) throw Error('Esta serie avanzada requiere su editor específico. No se ha cambiado.');
  const s: LoggedSet = {...original, ...input, phase:original?.phase??'work', done:original?.done??true};
  for (const key of ['weightKg','assistanceKg','durationS','distanceM','rpe','rir','reps'] as const) {
    const n=s[key];
    if (n !== undefined && n !== null && (!Number.isFinite(n) || n < 0)) throw Error('Valores de serie inválidos');
  }
  if (s.rir != null && s.rpe != null || s.rir != null && s.rir > 10 || s.rpe != null && s.rpe > 10) throw Error('Valores de esfuerzo inválidos');
  if (b.mode === 'reps' && (!Number.isInteger(s.reps) || (s.reps ?? 0) < 1)) throw Error('Introduce repeticiones');
  if (b.mode !== 'reps' && !(s.durationS && s.durationS > 0)) throw Error('Introduce duración');
  if (b.mode === 'cardio' && !(s.distanceM && s.distanceM > 0)) throw Error('Introduce distancia');
  if (e.exerciseType === 'weight_reps' && s.weightKg === undefined) throw Error('Introduce peso');
  if (s.assistanceKg !== undefined && e.exerciseType !== 'assisted_bodyweight') throw Error('Asistencia solo para ejercicios asistidos');
  if (e.exerciseType === 'assisted_bodyweight') delete s.weightKg;
  const sets = b.sets.slice();
  if (editIndex === undefined) sets.push(s);
  else { if (!Number.isInteger(editIndex) || !sets[editIndex]) throw Error('Serie desconocida'); sets[editIndex] = s; }
  return {...active, blocks:active.blocks.map((x,i)=>i===active.index ? {...x, sets} : x),
    restUntil:editIndex === undefined ? Date.now()+active.routine.items[active.index].restS*1000 : active.restUntil};
}
export function completeWorkout(active: ActiveSessionV2, subject: string, endedAt = new Date().toISOString()): TrainingSession {
  const blocks = active.blocks.filter(b=>b.sets.some(s=>s.done));
  if (!blocks.length) throw Error('Registra al menos una serie');
  const seconds = (Date.parse(endedAt)-Date.parse(active.startedAt))/1000;
  if (!Number.isFinite(seconds) || seconds < 0) throw Error('Duración inválida');
  if (active.perceivedEffort !== undefined && (!Number.isFinite(active.perceivedEffort) || active.perceivedEffort < 0 || active.perceivedEffort > 10)) throw Error('Esfuerzo: 0–10');
  const met = blocks.reduce((n,b)=>n+metFor(resolveExercise(b.ref) as any),0)/blocks.length;
  return {v:2,id:active.id,subject,startedAt:active.startedAt,endedAt,routineId:active.routine.id,
    blocks:structuredClone(blocks), notes:active.notes ?? '', perceivedEffort:active.perceivedEffort ?? 7,
    energy:{kcal:metEnergy(met,active.bodyKg,seconds),method:'met-estimate'},createdAt:endedAt,updatedAt:endedAt};
}
/** Existing canonical history wins: a portable contract cannot overwrite richer local records. */
export function mergeSessionsByUlid(existing: Workout[], incoming: Workout[]): Workout[] {
  const map=new Map(incoming.map(s=>[s.id,s])); existing.forEach(s=>map.set(s.id,s));
  return [...map.values()].sort((a,b)=>b.data.startedAt.localeCompare(a.data.startedAt));
}
