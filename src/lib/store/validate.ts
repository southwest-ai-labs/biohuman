/** Backup runtime boundary. Unknown fields are rejected, never silently discarded. */
import { validateDietaryProfile } from '../training';
export function check(ok: unknown): asserts ok { if (!ok) throw Error('Copia de seguridad inválida'); }
type Obj = Record<string, any>;
function obj(x: unknown): asserts x is Obj { check(x && typeof x === 'object' && !Array.isArray(x)); }
function fields(x: unknown, names: string): asserts x is Obj { obj(x); const allowed = names.split(' '); check(Object.keys(x).every(k => allowed.includes(k))); }
function str(x: unknown) { check(typeof x === 'string' && x.length > 0 && x.length <= 10000); }
function id(x: unknown) { str(x); check(/^[A-Za-z0-9_:.@/-]+$/.test(x as string) && (x as string).length <= 200); }
function time(x: unknown) { check(typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(x) && Number.isFinite(Date.parse(x))); }
function num(x: unknown, min = 0, max = 1e9) { check(typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max); }
function integer(x: unknown, min = 0, max = 1e6) { num(x, min, max); check(Number.isInteger(x)); }
function one(x: unknown, values: string) { check(values.split(' ').includes(x as string)); }
function bool(x: unknown) { check(typeof x === 'boolean'); }
function arr(x: unknown, fn: (v: any) => void) { check(Array.isArray(x) && x.length <= 10000); x.forEach(fn); }
function optional(x: Obj, names: string, fn: (v: any) => void) { for (const k of names.split(' ')) if (x[k] !== undefined) fn(x[k]); }
function ref(x: unknown) { str(x); check(/^(wg|custom):[^\s]+$/.test(x as string)); }
export function safeTree(x: unknown, depth = 0): void {
  check(depth < 40);
  if (typeof x === 'number') check(Number.isFinite(x));
  if (typeof x === 'string') check(x.length <= 100000);
  if (Array.isArray(x)) { check(x.length <= 10000); x.forEach(v => safeTree(v, depth + 1)); }
  else if (x && typeof x === 'object') for (const [k,v] of Object.entries(x)) {
    check(!/(__proto__|prototype|constructor|token|secret|oauth|strava|credential|password|authorization)/i.test(k)); safeTree(v, depth + 1);
  }
}
export function validateItem(x: any) {
  fields(x, 'ref sets reps weightKg durationS distanceM restS mode repsMin inc prog warmupSets side groupId deloadFactor goal assistanceKg');
  ref(x.ref); integer(x.sets, 0, 1000); for (const k of ['reps','weightKg','durationS','distanceM','restS']) num(x[k]);
  optional(x, 'repsMin inc warmupSets assistanceKg', num); optional(x, 'deloadFactor', v => num(v,0,1)); optional(x,'side',bool); optional(x,'groupId',id);
  optional(x,'mode',v => one(v,'reps time cardio')); optional(x,'prog',v => one(v,'off linear greyskull double time'));
  optional(x,'goal',v => one(v,'strength skill hypertrophy endurance mobility'));
}
export function validateRoutine(x: any) {
  fields(x,'v id name items kind updatedAt'); check(x.v === 2); id(x.id); str(x.name); time(x.updatedAt); arr(x.items,validateItem);
  optional(x,'kind',v=>one(v,'strength conditioning mobility warmup cooldown'));
}
function side(x: any) {
  fields(x,'weightKg reps done rir rpe type drops clusters'); num(x.weightKg); bool(x.done); integer(x.reps,x.done ? 1 : 0); setOptionals(x);
}
function setOptionals(x: any) {
  optional(x,'rir rpe', v => { if (v !== null) num(v,0,10); }); optional(x,'type',v=>one(v,'straight dropset restpause'));
  optional(x,'drops',v=>arr(v,d=>{fields(d,'weightKg reps');num(d.weightKg);num(d.reps);}));
  optional(x,'clusters',v=>arr(v,d=>{fields(d,'reps restS');num(d.reps);num(d.restS);}));
}
function logged(x: any) {
  fields(x,'reps weightKg durationS distanceM rpe rir phase type drops clusters sides hrAvg done at assistanceKg');
  one(x.phase,'warmup work'); bool(x.done); optional(x,'weightKg durationS distanceM hrAvg at assistanceKg',num); optional(x,'reps',v=>integer(v)); setOptionals(x);
  optional(x,'sides',v=>{fields(v,'L R');optional(v,'L R',side);});
}
function block(x: any) {
  fields(x,'ref mode groupId sets planned note protocol unknown'); ref(x.ref); one(x.mode,'reps time cardio'); arr(x.sets,s=>{
    logged(s);
    if (s.done) {
      if (x.mode === 'reps') integer(s.reps,1);
      else {num(s.durationS);check(s.durationS>0);}
      if (x.mode === 'cardio') {num(s.distanceM);check(s.distanceM>0);}
    }
  });
  optional(x,'groupId',id); optional(x,'planned',validateItem); optional(x,'note',v=>check(typeof v==='string'));
  optional(x,'unknown',v=>check(v===true)); optional(x,'protocol',v=>{fields(v,'kind workS restS rounds capS roundsDone');one(v.kind,'emom amrap tabata interval stopwatch');num(v.workS);num(v.restS);integer(v.rounds);optional(v,'capS roundsDone',num);});
}
export function validateSession(x: any) {
  fields(x,'v id subject startedAt endedAt routineId program blocks perceivedEffort notes energy createdAt updatedAt origin');
  check(x.v===2);id(x.id);id(x.subject);time(x.startedAt);time(x.endedAt);check(Date.parse(x.endedAt)>=Date.parse(x.startedAt));time(x.createdAt);time(x.updatedAt);arr(x.blocks,block);
  optional(x,'routineId',id); optional(x,'perceivedEffort',v=>num(v,0,10));optional(x,'notes',v=>check(typeof v==='string'));
  optional(x,'program',v=>{fields(v,'id week day deload');id(v.id);integer(v.week);integer(v.day);bool(v.deload);});
  optional(x,'energy',v=>{fields(v,'kcal method');num(v.kcal);one(v.method,'met-estimate device declared unknown');});
  optional(x,'origin',v=>{fields(v,'source gosDataset');fields(v.source,'app version');str(v.source.app);str(v.source.version);str(v.gosDataset);});
}
function active(x: any) {
  fields(x,'v id routine startedAt index blocks restUntil bodyKg notes perceivedEffort');check(x.v===2);id(x.id);validateRoutine(x.routine);time(x.startedAt);arr(x.blocks,block);
  integer(x.index,0,Math.max(0,x.blocks.length-1));check(x.blocks.length===x.routine.items.length);check(x.blocks.every((b: any,i: number)=>b.ref===x.routine.items[i].ref));num(x.restUntil);num(x.bodyKg,1,1000);
  optional(x,'notes',v=>check(typeof v==='string'));optional(x,'perceivedEffort',v=>num(v,0,10));
}
function metric(x: any) {fields(x,'id at kind value');id(x.id);time(x.at);one(x.kind,'weight waist hip chest arm thigh bodyFatPct restingHr hrMax');num(x.value);}
export function validateProgram(x: any) {
  fields(x,'id name goal startDate weeks daysPerWeek days deload source');id(x.id);str(x.name);str(x.goal);check(/^\d{4}-\d\d-\d\d$/.test(x.startDate)&&Number.isFinite(Date.parse(x.startDate)));integer(x.weeks,1,1000);integer(x.daysPerWeek,1,7);one(x.source,'template assessment user');
  arr(x.days,d=>{fields(d,'week day routineId mods');integer(d.week,1,x.weeks);integer(d.day,1,7);id(d.routineId);optional(d,'mods',m=>{fields(m,'loadPct volumePct rirTarget');optional(m,'loadPct volumePct',num);optional(m,'rirTarget',v=>num(v,0,10));});});
  fields(x.deload,'everyNWeeks factor reactive');if(x.deload.everyNWeeks!==null)integer(x.deload.everyNWeeks,1);num(x.deload.factor,0,1);bool(x.deload.reactive);
}
export const HEALTH_META = ['skill-goals','preferences','dietary-profile','active-session','schema','routines-initialized','lastBackupAt','training-profile','skill-measures','custom-exercises','agent-proposals','agent-audit','agent-undo','mcp-config','agent-provider-config','agent-voice-config','posture-diary'] as const;
export function validateMeta(x: any) {
  fields(x,'key value rev');check(HEALTH_META.includes(x.key));optional(x,'rev',v=>integer(v,1,Number.MAX_SAFE_INTEGER-1));
  switch(x.key) {
    case 'skill-goals': arr(x.value,v=>{fields(v,'id ref target metric');id(v.id);ref(v.ref);num(v.target);one(v.metric,'reps durationS weightKg assistanceKg');});break;
    case 'preferences': fields(x.value,'theme units language bodyKg subject timeZone effortScale');optional(x.value,'timeZone',v=>{str(v);try{new Intl.DateTimeFormat('en',{timeZone:v});}catch{check(false);}});optional(x.value,'effortScale',v=>one(v,'rir rpe'));one(x.value.theme,'light dark system');one(x.value.units,'kg lb');one(x.value.language,'es en');num(x.value.bodyKg,1,1000);id(x.value.subject);break;
    case 'dietary-profile':validateDietaryProfile(x.value);break;
    case 'active-session':integer(x.rev,1,Number.MAX_SAFE_INTEGER-1);active(x.value);break;
    case 'routines-initialized':check(x.value===true);break;
    case 'lastBackupAt':time(x.value);break;
    case 'training-profile':{
      const p=x.value;fields(p,'v goal level daysPerWeek sessionMin equipment updatedAt');check(p.v===1);
      one(p.goal,'strength skills consistency');one(p.level,'beginner intermediate advanced');
      integer(p.daysPerWeek,2,6);integer(p.sessionMin,10,180);arr(p.equipment,v=>{str(v);check(v.length<=40);});check(p.equipment.length<=20);time(p.updatedAt);break;
    }
    case 'skill-measures':arr(x.value,v=>{fields(v,'id skill metric value at');id(v.id);one(v.skill,'handstand-free');one(v.metric,'durationS');num(v.value,0.1,3600);time(v.at);});break;
    case 'schema':fields(x.value,'v from migratedAt');check(x.value.v===2);optional(x.value,'from',v=>check(v===1));optional(x.value,'migratedAt',time);break;
    case 'custom-exercises':
    case 'agent-proposals':
    case 'agent-audit':
    case 'agent-undo':
    case 'mcp-config':
    case 'agent-provider-config':
    case 'agent-voice-config':
    case 'posture-diary':
      safeTree(x.value);
      break;
  }
}
export function validateBackup(x: any) {
  safeTree(x);fields(x,'format createdAt sessions routines programs bodyMetrics customExercises assessments meta');check(x.format==='biohuman/backup-v2');time(x.createdAt);
  const validators: Record<string,(v:any)=>void> = {sessions:validateSession,routines:validateRoutine,programs:validateProgram,bodyMetrics:metric,meta:validateMeta,
    // These stores have no native editing schema yet. Preserve bounded JSON extensions verbatim.
    customExercises:v=>{obj(v);id(v.id);},assessments:v=>{obj(v);id(v.id);}};
  for(const [key,fn] of Object.entries(validators)) {arr(x[key],fn);const ids=x[key].map((v:any)=>v.id??v.key);check(new Set(ids).size===ids.length);}
}
