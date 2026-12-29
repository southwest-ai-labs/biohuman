import { exByRef, modeOf } from './model/catalogue';
import type { BodyMetric, LoggedSet, RoutineItem, RoutineV2, TrainingSession } from './model/types';
export type CalisthenicsSet = LoggedSet & { assistanceKg?:number };
export type SkillGoal = { id:string; ref:string; target:number; metric:'reps'|'durationS'|'weightKg'|'assistanceKg' };
const positive=(n:number|undefined)=>typeof n==='number'&&Number.isFinite(n)&&n>0?n:0;
const work=(s:LoggedSet)=>s.done&&s.phase==='work';
export function exerciseLabel(ref:string,language:'es'|'en'='es'):string {const e=exByRef(ref);return e?(language==='es'?(e.name_es??e.name):e.name):`${language==='es'?'Ejercicio desconocido':'Unknown exercise'} (${ref})`;}
/** The last completed session containing this exercise, in chronological order; detached for UI edits. */
export function previousSets(sessions:TrainingSession[],ref:string):CalisthenicsSet[]{
 const latest=[...sessions].filter(s=>s.endedAt&&s.blocks.some(b=>b.ref===ref&&b.sets.some(work))).sort((a,b)=>Date.parse(b.endedAt)-Date.parse(a.endedAt))[0];
 return JSON.parse(JSON.stringify(latest?.blocks.filter(b=>b.ref===ref).flatMap(b=>b.sets.filter(work))??[]));
}
export function exerciseMetrics(sessions:TrainingSession[],ref:string){
 let totalReps=0,bestSetReps=0,bestExternalKg=0,externalVolumeKg=0,bestSeconds=0,totalSeconds=0;const assistance:number[]=[];
 for(const session of sessions)for(const block of session.blocks.filter(b=>b.ref===ref))for(const set of block.sets.filter(work) as CalisthenicsSet[]){
  if(block.mode==='time'){const seconds=positive(set.durationS);totalSeconds+=seconds;bestSeconds=Math.max(bestSeconds,seconds);continue;}
  const reps=positive(set.reps);totalReps+=reps;bestSetReps=Math.max(bestSetReps,reps);
  const assisted=exByRef(ref)?.exerciseType==='assisted_bodyweight'||set.assistanceKg!==undefined;
  if(assisted){const amount=set.assistanceKg??set.weightKg;if(amount!==undefined&&Number.isFinite(amount)&&amount>=0&&reps>0)assistance.push(amount);}
  else {const kg=positive(set.weightKg);bestExternalKg=Math.max(bestExternalKg,kg);externalVolumeKg+=kg*reps;}
 }
 return {totalReps,bestSetReps,bestExternalKg,externalVolumeKg,bestSeconds,totalSeconds,leastAssistanceKg:assistance.length?Math.min(...assistance):null};
}
/** Monday local calendar date; convert wall date before week arithmetic (DST safe). */
export function weekKey(at:string,timeZone='America/Bogota'):string{
 const parts=new Intl.DateTimeFormat('en-US',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at));
 const part=(type:string)=>Number(parts.find(p=>p.type===type)?.value);const date=new Date(Date.UTC(part('year'),part('month')-1,part('day')));date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10);
}
export function weeklyStats(sessions:TrainingSession[],timeZone='America/Bogota'){
 const weeks=new Map<string,{week:string;sessions:number;reps:number;seconds:number}>();
 for(const s of sessions){const week=weekKey(s.startedAt,timeZone),row=weeks.get(week)??{week,sessions:0,reps:0,seconds:0};row.sessions++;for(const b of s.blocks)for(const set of b.sets.filter(work)){if(b.mode!=='reps')row.seconds+=positive(set.durationS);else row.reps+=positive(set.reps);}weeks.set(week,row);}return [...weeks.values()].sort((a,b)=>a.week.localeCompare(b.week));
}
export function weeklyBodyweight(metrics:BodyMetric[],timeZone='America/Bogota'){
 const weeks=new Map<string,number[]>();for(const m of metrics.filter(m=>m.kind==='weight'&&positive(m.value))){const week=weekKey(m.at,timeZone);weeks.set(week,[...weeks.get(week)??[],m.value]);}return [...weeks].sort(([a],[b])=>a.localeCompare(b)).map(([week,values])=>({week,kg:values.reduce((a,b)=>a+b,0)/values.length,count:values.length}));
}
/** Conservative editable proposal: add one rep or second after every planned set meets its target. */
export function suggestRoutine(routine:RoutineV2,sessions:TrainingSession[]):RoutineV2{
 const next:RoutineV2=JSON.parse(JSON.stringify(routine));for(const item of next.items){const sets=previousSets(sessions,item.ref);const comparable=sets.length>=item.sets&&sets.every(s=>(s.assistanceKg??0)===0&&(s.weightKg??0)===item.weightKg);if(!comparable||exByRef(item.ref)?.exerciseType==='assisted_bodyweight')continue;
 if((item.mode??modeOf(item.ref))==='time'){if(sets.every(s=>positive(s.durationS)>=item.durationS))item.durationS+=1;}
 else if(sets.every(s=>positive(s.reps)>=item.reps))item.reps+=1;
 }return next;
}
const item=(ref:string,reps=6,mode:RoutineItem['mode']='reps',durationS=10):RoutineItem=>({ref,sets:3,reps,weightKg:0,durationS,distanceM:0,restS:90,mode});
export const starterCalisthenicsRoutines:RoutineV2[]=[
 {v:2,id:'calisthenics-strength',name:'Calistenia · fuerza / Strength',kind:'strength',updatedAt:'2026-11-03T00:00:00Z',items:[item('wg:pull-up'),item('wg:dip'),item('wg:scapular-pull-up',8)]},
 {v:2,id:'calisthenics-skills',name:'Calistenia · habilidades / Skills',kind:'strength',updatedAt:'2026-11-03T00:00:00Z',items:[item('wg:l-sit-hold',0,'time'),item('wg:plank',0,'time',20),item('wg:wall-handstand-push-up',3)]},
];
export const skillVariants=[{ref:'wg:pull-up',variants:['wg:assisted-pull-up','wg:negative-pull-up','wg:pull-up','wg:weighted-pull-up']},{ref:'wg:dip',variants:['wg:assisted-dip','wg:dip','wg:weighted-dip']},{ref:'wg:l-sit-hold',variants:['wg:l-sit-hold']},{ref:'wg:handstand-push-up',variants:['wg:wall-handstand-push-up','wg:handstand-push-up']}];
