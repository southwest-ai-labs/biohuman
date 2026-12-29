import { describe, it, expect } from 'vitest';
import { startWorkout, recordSet, completeWorkout, validateRoutine, moveExercise, removeExercise, mergeSessionsByUlid } from './session';
import { liftRoutine } from './model/lift';
import { starterRoutines, target, finishSession, startSession, logSet } from './training';

describe('live v2 training', () => {
  it('preserves notes, ratings and per-set effort in completed canonical data', () => {
    const a = startWorkout(liftRoutine(starterRoutines[0]), 70);
    const logged = recordSet({...a, notes:'primera sesión', perceivedEffort:9}, {reps:12, rir:2});
    const result = completeWorkout(logged, 'subject', new Date(Date.parse(a.startedAt) + 60000).toISOString());
    expect(result.notes).toBe('primera sesión'); expect(result.perceivedEffort).toBe(9);
    expect(result.blocks[0].sets[0]).toMatchObject({reps:12, rir:2, done:true, phase:'work'});
    expect(a.blocks[0].sets).toEqual([]);
  });
  it('records assistance separately and supports correction without inventing extra sets', () => {
    const a = startWorkout(liftRoutine({id:'r',name:'Asistida',exercises:[target('assisted-pull-up')]}),70);
    const logged = recordSet(a,{reps:8,assistanceKg:20});
    const fixed = recordSet(logged,{reps:10,assistanceKg:15},0);
    expect(fixed.blocks[0].sets).toHaveLength(1); expect(fixed.blocks[0].sets[0].assistanceKg).toBe(15);
    expect(()=>recordSet(a,{reps:8,assistanceKg:-5})).toThrow();
    expect(()=>recordSet(a,{reps:8,rir:11})).toThrow();
  });
  it('rejects missing duration, unknown references, invalid targets and empty completion', () => {
    const a = startWorkout(liftRoutine({id:'r',name:'Plancha',exercises:[target('plank')]}),70);
    expect(()=>recordSet(a,{reps:8})).toThrow(); expect(()=>completeWorkout(a,'s')).toThrow();
    expect(()=>startWorkout({...a.routine,items:[{...a.routine.items[0],ref:'wg:missing'}]},70)).toThrow();
    expect(()=>validateRoutine({...a.routine,items:[{...a.routine.items[0],sets:1.5}]})).toThrow();
  });
  it('corrections preserve warmup phase and timestamps and never erase advanced structures', () => {
    const a=startWorkout(liftRoutine(starterRoutines[0]),70);
    a.blocks[0].sets=[{phase:'warmup',done:true,reps:8,at:123,hrAvg:100}];
    const fixed=recordSet(a,{reps:9},0);
    expect(fixed.blocks[0].sets[0]).toMatchObject({phase:'warmup',reps:9,at:123,hrAvg:100});
    a.blocks[0].sets[0].drops=[{weightKg:5,reps:3}];
    expect(()=>recordSet(a,{reps:10},0)).toThrow(/avanzada/);
    expect(a.blocks[0].sets[0].drops).toEqual([{weightKg:5,reps:3}]);
  });
  it('moves/removes exercises immutably and deduplicates imports without replacing existing history', () => {
    const r=liftRoutine(starterRoutines[0]);const moved=moveExercise(r,0,1);
    expect(moved.items[1].ref).toBe(r.items[0].ref);expect(removeExercise(r,0).items).toHaveLength(r.items.length-1);
    const w=finishSession(logSet(startSession(starterRoutines[0],70),{reps:10}),'subj_01J00000000000000000000000');
    expect(mergeSessionsByUlid([w],[{...w,data:{...w.data,notes:'overwrite'}}])[0]).toEqual(w);
  });
});
