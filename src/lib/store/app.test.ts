import 'fake-indexeddb/auto';
import {beforeEach,expect,it} from 'vitest';
import {openDB} from 'idb';
import {closeBio,DB_NAME,openBio} from './db';
import {loadApp,saveAppPreferences,mergeImportedSessions} from './app';
import {cancelActive,finishWorkout,getActive,startActive,updateActive,StaleRevError} from './repo';
const now='2026-11-03T00:00:00.000Z';
const prefs={theme:'dark',units:'kg',language:'es',bodyKg:80,subject:'subject-1',effortScale:'rir'} as const;
const routine={id:'r',name:'Routine',exercises:[]};
const active={v:2,id:'a',routine:{v:2,id:'r',name:'Routine',items:[],updatedAt:now},startedAt:now,index:0,blocks:[],restUntil:0,bodyKg:80} as const;
const session={v:2,id:'a',subject:'subject-1',startedAt:now,endedAt:now,createdAt:now,updatedAt:now,blocks:[]} as const;
beforeEach(async()=>{await closeBio();await new Promise<void>(resolve=>{indexedDB.deleteDatabase(DB_NAME).onsuccess=()=>resolve();});});
it('seeds once, preserves deliberate empty routines, and appends changed mass only',async()=>{
 const first=await loadApp(prefs,[routine]);expect(first.routines).toHaveLength(1);
 await (await openBio()).clear('routines');expect((await loadApp(prefs,[routine])).routines).toEqual([]);
 await saveAppPreferences({...prefs,bodyKg:81});await saveAppPreferences({...prefs,bodyKg:81});
 expect((await loadApp(prefs,[])).bodyMetrics.map(v=>v.value)).toEqual([80,81]);
});
it('fills only missing migrated preferences and retains an empty v1 routine collection',async()=>{
 const db=await openDB(DB_NAME,1,{upgrade(d){d.createObjectStore('records',{keyPath:['entity','id']});}});
 await db.put('records',{entity:'preferences',id:'local',payload:{bodyKg:70,subject:'old',units:'lb'}});
 await db.put('records',{entity:'routine',id:'local',payload:[]});db.close();
 const loaded=await loadApp(prefs,[routine]);expect(loaded.preferences).toEqual({...prefs,bodyKg:70,subject:'old',units:'lb'});expect(loaded.routines).toEqual([]);
});
it('rejects stale finish/cancel, preserves both active and sessions, and commits current revision atomically',async()=>{
 await startActive(structuredClone(active) as never);await updateActive(1,a=>({...a,notes:'new'}));
 await expect(finishWorkout(structuredClone(session) as never,1)).rejects.toThrow(StaleRevError);
 await expect(cancelActive(1)).rejects.toThrow(StaleRevError);
 expect((await getActive())?.value.notes).toBe('new');expect(await (await openBio()).count('sessions')).toBe(0);
 await finishWorkout(structuredClone(session) as never,2);expect(await getActive()).toBeNull();
 expect(await (await openBio()).count('sessions')).toBe(1);
});
it('validates imports completely before any database mutation',async()=>{
 await expect(mergeImportedSessions([{id:'invalid'}] as never)).rejects.toThrow();expect(await (await openBio()).count('sessions')).toBe(0);
});
it('protects existing richer sessions and subject isolation during imports',async()=>{
 const {GOS_DATASET_NONE,ulid}=await import('../training');
 const id=ulid();
 const w={schema:'swal.health/v1/workout-session',id,subject:`subj_${ulid()}`,createdAt:now,source:{app:'training',version:'0.1.0'},gosDataset:GOS_DATASET_NONE,data:{startedAt:now,endedAt:now,exercises:[{ref:'wg:pull-up',sets:[{reps:5}]}]}} as const;
 await loadApp({...prefs,subject:w.subject},[]);
 await (await openBio()).put('sessions',{...session,id,subject:w.subject,notes:'Rich log',blocks:[{ref:'wg:pull-up',mode:'reps',sets:[{phase:'work',done:true,reps:7,assistanceKg:10}]}]});
 expect(await mergeImportedSessions([structuredClone(w)] as never)).toEqual({added:0,skipped:1});
 expect((await (await openBio()).get('sessions',id)).notes).toBe('Rich log');
 await expect(mergeImportedSessions([{...w,id:ulid(),subject:`subj_${ulid()}`} ] as never)).rejects.toThrow('El sujeto difiere');
 expect(await (await openBio()).count('sessions')).toBe(1);
});
it('checks revision on cancellation and timestamp on history edits and deletes',async()=>{
 const {saveSession,deleteSession}=await import('./repo');
 await startActive(structuredClone(active) as never);await cancelActive(1);expect(await getActive()).toBeNull();
 await saveSession(structuredClone(session) as never);
 await saveSession({...session,updatedAt:'2026-11-03T00:01:00.000Z'} as never,now);
 await expect(saveSession({...session,notes:'stale'} as never,now)).rejects.toThrow(StaleRevError);
 await expect(deleteSession('a',now)).rejects.toThrow(StaleRevError);
 expect(await (await openBio()).count('sessions')).toBe(1);
});
it('adopts another subject only on an empty device, atomically with preferences',async()=>{
 const {adoptImportedSessions}=await import('./app');const {GOS_DATASET_NONE,ulid}=await import('../training');
 const subject=`subj_${ulid()}`;
 const w={schema:'swal.health/v1/workout-session',id:ulid(),subject,createdAt:now,source:{app:'training',version:'0.1.0'},gosDataset:GOS_DATASET_NONE,data:{startedAt:now,endedAt:now,exercises:[{ref:'wg:pull-up',sets:[{reps:5}]}]}};
 await loadApp(prefs,[]);
 await startActive(structuredClone(active) as never);
 await expect(adoptImportedSessions([w] as never,prefs)).rejects.toThrow('ya contiene');
 expect((await loadApp(prefs,[])).preferences.subject).toBe(prefs.subject);
 await cancelActive(1);
 await adoptImportedSessions([w] as never,prefs);
 expect((await loadApp(prefs,[])).preferences.subject).toBe(subject);
 await expect(adoptImportedSessions([w] as never,prefs)).rejects.toThrow('ya contiene');
 expect(await (await openBio()).count('sessions')).toBe(1);
});

it('persists the preferred effort scale and defaults legacy preferences to RIR',async()=>{
 const legacy=await loadApp({...prefs,effortScale:undefined},[]);expect(legacy.preferences.effortScale).toBe('rir');
 await saveAppPreferences({...prefs,effortScale:'rpe'});expect((await loadApp(prefs,[])).preferences.effortScale).toBe('rpe');
});
