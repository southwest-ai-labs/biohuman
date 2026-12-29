import { type Preferences, type Routine, type Workout, type DietaryProfile, validateWorkout, ulid } from '../training';
import { liftRoutine, liftWorkout } from '../model/lift';
import { registerCustom } from '../model/catalogue';
import { openBio } from './db';
import { getActive, notifyChange, listRoutines, listSessions, listBodyMetrics, getMeta } from './repo';

/** Defaults seed once; deliberately empty collections remain empty. */
export async function loadApp(defaultPrefs: Preferences, starterRoutines: Routine[]) {
  const db = await openBio();
  const tx = db.transaction(['meta', 'routines', 'bodyMetrics'], 'readwrite');
  const meta = tx.objectStore('meta');
  let preferences = (await meta.get('preferences'))?.value as Preferences | undefined;
  if (!preferences) {
    preferences = { ...defaultPrefs, effortScale: defaultPrefs.effortScale === 'rpe' ? 'rpe' : 'rir' };
    await meta.put({ key: 'preferences', value: preferences });
    await tx.objectStore('bodyMetrics').put({ id: ulid(), at: new Date().toISOString(), kind: 'weight', value: preferences.bodyKg });
  } else {
    preferences = { ...defaultPrefs, ...preferences, effortScale: preferences.effortScale === 'rpe' ? 'rpe' : 'rir' };
    await meta.put({ key: 'preferences', value: preferences });
  }
  if (!(await meta.get('routines-initialized'))) {
    if (!(await tx.objectStore('routines').count())) for (const r of starterRoutines) await tx.objectStore('routines').put(liftRoutine(r));
    await meta.put({ key: 'routines-initialized', value: true });
  }
  await tx.done;
  const customList = (await getMeta<any[]>('custom-exercises')) ?? [];
  if (Array.isArray(customList) && customList.length > 0) {
    registerCustom(customList.map((ex: any) => ({
      id: ex.id ?? `custom:${ex.slug}`,
      slug: ex.slug,
      name: ex.name,
      name_es: ex.name_es,
      muscleGroup: ex.muscleGroup,
      equipment: ex.equipment,
      exerciseType: ex.exerciseType,
      instructions: ex.instructions,
    })) as any);
  }
  return { preferences, routines: await listRoutines(), sessions: await listSessions(), active: await getActive(),
    profile: (await getMeta<DietaryProfile>('dietary-profile')) ?? null, bodyMetrics: await listBodyMetrics(), lastBackupAt: (await getMeta<string>('lastBackupAt')) ?? null };
}

export async function saveAppPreferences(preferences: Preferences): Promise<void> {
  const normalized = { ...preferences, effortScale: preferences.effortScale === 'rpe' ? 'rpe' as const : 'rir' as const };
  const tx = (await openBio()).transaction(['meta', 'bodyMetrics'], 'readwrite');
  const prev = (await tx.objectStore('meta').get('preferences'))?.value as Preferences | undefined;
  await tx.objectStore('meta').put({ key: 'preferences', value: normalized });
  if (!prev || prev.bodyKg !== normalized.bodyKg) await tx.objectStore('bodyMetrics').put({ id: ulid(), at: new Date().toISOString(), kind: 'weight', value: normalized.bodyKg });
  await tx.done;
  notifyChange('meta', 'preferences');
  notifyChange('bodyMetrics', '*');
}

/** Existing IDs win, preserving richer v2 logs and subject ownership; whole batch validates before writing. */
export async function mergeImportedSessions(workouts: Workout[]): Promise<{ added: number; skipped: number }> {
  workouts.forEach(validateWorkout);
  const sessions = workouts.map(liftWorkout);
  if (new Set(sessions.map(s => s.subject)).size > 1) throw new Error('El archivo contiene varios sujetos');
  const tx = (await openBio()).transaction(['sessions', 'meta'], 'readwrite');
  let added = 0, skipped = 0;
  try {
    const preferences = (await tx.objectStore('meta').get('preferences'))?.value as Preferences | undefined;
    if (preferences && sessions.some(s => s.subject !== preferences.subject)) throw new Error('El sujeto difiere');
    for (const s of sessions) {
      if (await tx.objectStore('sessions').get(s.id)) skipped++;
      else { await tx.objectStore('sessions').put(s); added++; }
    }
    await tx.done;
  } catch (e) { try { tx.abort(); } catch {} await tx.done.catch(() => {}); throw e; }
  notifyChange('sessions', '*');
  return { added, skipped };
}

export async function saveRoutine(routine: import('../model/types').RoutineV2, expectedUpdatedAt?: string): Promise<void> {
  const tx = (await openBio()).transaction('routines','readwrite');
  try {
    const cur = await tx.store.get(routine.id);
    if (expectedUpdatedAt !== undefined && cur?.updatedAt !== expectedUpdatedAt) throw new Error('Rutina cambiada en otra pestaña');
    await tx.store.put(routine);await tx.done;
  } catch(e){try{tx.abort();}catch{}await tx.done.catch(()=>{});throw e;}
  notifyChange('routines',routine.id);
}
export async function removeRoutine(id: string, expectedUpdatedAt?: string): Promise<void> {
  const tx = (await openBio()).transaction('routines','readwrite');
  try {
    const cur = await tx.store.get(id);
    if(expectedUpdatedAt!==undefined&&cur?.updatedAt!==expectedUpdatedAt)throw new Error('Rutina cambiada en otra pestaña');
    await tx.store.delete(id);await tx.done;
  }catch(e){try{tx.abort();}catch{}await tx.done.catch(()=>{});throw e;}
  notifyChange('routines',id);
}

/** Explicitly consented adoption; emptiness and the new subject commit atomically. */
export async function adoptImportedSessions(workouts: Workout[], preferences: Preferences): Promise<void> {
  workouts.forEach(validateWorkout);
  const subjects = new Set(workouts.map(w => w.subject));
  if (!workouts.length || subjects.size !== 1) throw new Error('El archivo contiene varios sujetos o el sujeto difiere');
  const sessions = workouts.map(liftWorkout);
  const tx = (await openBio()).transaction(['sessions', 'meta'], 'readwrite');
  try {
    if (await tx.objectStore('sessions').count() || await tx.objectStore('meta').get('active-session')) throw new Error('El dispositivo ya contiene sesiones');
    for (const s of sessions) await tx.objectStore('sessions').add(s);
    await tx.objectStore('meta').put({ key: 'preferences', value: { ...preferences, subject: workouts[0].subject } });
    await tx.done;
  } catch(e) {try {tx.abort();}catch{}await tx.done.catch(()=>{});throw e;}
  notifyChange('sessions','*');
  notifyChange('meta','preferences');
}
