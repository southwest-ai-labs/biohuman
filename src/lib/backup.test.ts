import 'fake-indexeddb/auto';
import {beforeEach,expect,it} from 'vitest';
import {closeBio,DB_NAME,openBio} from './store/db';
import {createBackup,restoreBackup} from './backup';
import {decodeEnvelope,decryptHealthExport,encryptHealthExport,encodeEnvelope} from './healthEncryption';
import {loadApp} from './store/app';
import {getActive,setMeta,startActive} from './store/repo';
const now='2026-11-03T00:00:00.000Z';
const prefs={theme:'dark',units:'kg',language:'es',bodyKg:80,subject:'subject-1',timeZone:'America/Bogota',effortScale:'rir'} as const;
const routine={v:2,id:'r',name:'Routine',items:[],updatedAt:now} as const;
beforeEach(async()=>{await closeBio();await new Promise<void>((resolve,reject)=>{const r=indexedDB.deleteDatabase(DB_NAME);r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error);});});
it('full encrypted backup survives database deletion, preserving drafts and health meta only',async()=>{
 await loadApp(prefs,[]);
 await startActive({v:2,id:'active',routine:{...routine,items:[]},startedAt:now,index:0,blocks:[],restUntil:0,bodyKg:80,notes:'Draft note',perceivedEffort:6});
 await setMeta('skill-goals',[{id:'goal',ref:'wg:pull-up',target:10,metric:'reps'}]);
 await setMeta('strava-token','NEVER-EXPORT');
 const db=await openBio();await db.put('customExercises',{id:'custom-1',name:'My exercise',mode:'time'});
 const text=await createBackup('long-passphrase');
 const plain=await decryptHealthExport(decodeEnvelope(text),'long-passphrase');
 expect(plain).not.toContain('NEVER-EXPORT');expect(plain).not.toContain('strava-token');
 await closeBio();await new Promise<void>(resolve=>{indexedDB.deleteDatabase(DB_NAME).onsuccess=()=>resolve();});
 await restoreBackup(text,'long-passphrase');
 expect((await getActive())?.value.notes).toBe('Draft note');
 expect((await loadApp(prefs,[])).preferences.timeZone).toBe('America/Bogota');
 expect(await (await openBio()).get('customExercises','custom-1')).toMatchObject({name:'My exercise'});
});
it('wrong passphrase and authenticated malformed data leave existing data unchanged',async()=>{
 await loadApp(prefs,[]);const text=await createBackup('valid-passphrase');
 await expect(restoreBackup(text,'wrong')).rejects.toThrow();
 const data=JSON.parse(await decryptHealthExport(decodeEnvelope(text),'valid-passphrase'));
 data.sessions=[{v:2,id:'bad'}];
 const malformed=encodeEnvelope(await encryptHealthExport(JSON.stringify(data),'valid-passphrase'));
 await expect(restoreBackup(malformed,'valid-passphrase')).rejects.toThrow();
 expect((await loadApp(prefs,[])).preferences).toEqual(prefs);
 expect(await (await openBio()).count('sessions')).toBe(0);
});
it('keeps the optional training profile, its weekly plan and off-catalogue marks in the encrypted backup',async()=>{
 const plan=await import('./store/plan');const {buildProgram}=await import('./domain/training-plan');
 await loadApp(prefs,[]);
 await plan.saveTrainingProfile({v:1,goal:'skills',level:'beginner',daysPerWeek:3,sessionMin:40,equipment:['Bodyweight','Wall'],updatedAt:now});
 await plan.saveProgram(buildProgram({v:1,goal:'skills',level:'beginner',daysPerWeek:3,sessionMin:40,equipment:['Bodyweight','Wall'],updatedAt:now},
  [{v:2,id:'r',name:'Routine',updatedAt:now,items:[{ref:'wg:pull-up',sets:3,reps:5,weightKg:0,durationS:10,distanceM:0,restS:90}]}],{startDate:'2026-11-02',weeks:2}));
 await plan.saveSkillMeasures([{id:'hs-1',skill:'handstand-free',metric:'durationS',value:12.5,at:now}]);
 const text=await createBackup('long-passphrase');
 await closeBio();await new Promise<void>(resolve=>{indexedDB.deleteDatabase(DB_NAME).onsuccess=()=>resolve();});
 await restoreBackup(text,'long-passphrase');
 expect(await plan.loadTrainingProfile()).toMatchObject({goal:'skills',daysPerWeek:3,equipment:['Bodyweight','Wall']});
 expect((await plan.listPrograms())[0].days).toHaveLength(6);
 expect((await plan.loadSkillMeasures())[0]).toMatchObject({skill:'handstand-free',value:12.5});
});
it('rejects unsafe keys and invalid drafts without changing stored data',async()=>{
 await loadApp(prefs,[]);const text=await createBackup('pass');
 const data=JSON.parse(await decryptHealthExport(decodeEnvelope(text),'pass'));
 data.customExercises=[JSON.parse('{"id":"bad","__proto__":{"polluted":true}}')];
 await expect(restoreBackup(encodeEnvelope(await encryptHealthExport(JSON.stringify(data),'pass')),'pass')).rejects.toThrow();
 expect(await (await openBio()).count('customExercises')).toBe(0);
});
it('does not mark a failed encryption as a successful backup',async()=>{
 await loadApp(prefs,[]);await expect(createBackup('')).rejects.toThrow();
 expect((await loadApp(prefs,[])).lastBackupAt).toBeNull();
});
it('corrupt ciphertext and invalid mode reject without clearing health state',async()=>{
 await loadApp(prefs,[]);const text=await createBackup('pass');
 const env=decodeEnvelope(text);env.ciphertext=(env.ciphertext[0]==='A'?'B':'A')+env.ciphertext.slice(1);
 await expect(restoreBackup(JSON.stringify(env),'pass')).rejects.toThrow();
 const data=JSON.parse(await decryptHealthExport(decodeEnvelope(text),'pass'));
 data.sessions=[{v:2,id:'bad',subject:'subject-1',startedAt:now,endedAt:now,createdAt:now,updatedAt:now,blocks:[{ref:'wg:pull-up',mode:'invalid',sets:[]}]}];
 await expect(restoreBackup(encodeEnvelope(await encryptHealthExport(JSON.stringify(data),'pass')),'pass')).rejects.toThrow();
 expect((await loadApp(prefs,[])).preferences).toEqual(prefs);
});
it('restoring the same draft invalidates the old tab revision, even across cancel and restart',async()=>{
 const {updateActive,cancelActive}=await import('./store/repo');
 await loadApp(prefs,[]);
 await startActive({v:2,id:'same',routine:{...routine,items:[]},startedAt:now,index:0,blocks:[],restUntil:0,bodyKg:80});
 const text=await createBackup('pass');
 await updateActive(1,a=>({...a,notes:'newer'}));
 await restoreBackup(text,'pass');
 expect((await getActive())?.rev).toBe(3);
 await expect(updateActive(2,a=>({...a,notes:'stale'}))).rejects.toThrow();
 await cancelActive(3);
 await restoreBackup(text,'pass');
 expect((await getActive())?.rev).toBe(4);
 await expect(updateActive(3,a=>a)).rejects.toThrow();
});
it('rejects completed fractional reps and missing mode metrics before mutating the database',async()=>{
 await loadApp(prefs,[]);const text=await createBackup('pass');
 const original=JSON.parse(await decryptHealthExport(decodeEnvelope(text),'pass'));
 for (const [mode,set] of [
  ['reps',{reps:1.5}],['reps',{reps:0}],['time',{durationS:0}],['cardio',{durationS:10,distanceM:0}],
  ['reps',{reps:2,sides:{L:{done:true,reps:1.5,weightKg:0}}}],
 ] as const) {
  const data=structuredClone(original);
  data.sessions=[{v:2,id:'bad',subject:'subject-1',startedAt:now,endedAt:now,createdAt:now,updatedAt:now,blocks:[{ref:'wg:pull-up',mode,sets:[{phase:'work',done:true,...set}]}]}];
  await expect(restoreBackup(encodeEnvelope(await encryptHealthExport(JSON.stringify(data),'pass')),'pass')).rejects.toThrow();
  expect(await (await openBio()).count('sessions')).toBe(0);
  expect((await loadApp(prefs,[])).preferences).toEqual(prefs);
 }
});
it('allows uncompleted empty planned rows and completed rows with both exertion scales',async()=>{
 const {validateBackup}=await import('./store/validate');
 const base={format:'biohuman/backup-v2',createdAt:now,sessions:[],routines:[],programs:[],bodyMetrics:[],customExercises:[],assessments:[],meta:[]};
 expect(()=>validateBackup({...base,sessions:[{v:2,id:'native-id',subject:'subject-1',startedAt:now,endedAt:now,createdAt:now,updatedAt:now,blocks:[
  {ref:'wg:pull-up',mode:'reps',sets:[{phase:'work',done:false},{phase:'work',done:true,reps:5,rir:2,rpe:8}]},
  {ref:'wg:plank',mode:'time',sets:[{phase:'work',done:false},{phase:'work',done:true,durationS:30}]},
  {ref:'wg:run',mode:'cardio',sets:[{phase:'work',done:true,durationS:30,distanceM:100}]},
 ]}]})).not.toThrow();
});
