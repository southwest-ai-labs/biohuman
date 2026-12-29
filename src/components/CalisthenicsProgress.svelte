<script lang="ts">
 import {untrack} from 'svelte';
 import {modeOf} from '../lib/model/catalogue';
 import type {TrainingSession,RoutineV2,BodyMetric} from '../lib/model/types';
 import {exerciseLabel,exerciseMetrics,weeklyStats,weeklyBodyweight,suggestRoutine,skillVariants,type SkillGoal} from '../lib/calisthenics';
 let {sessions,routines,bodyMetrics,units='kg',language='es',timeZone='America/Bogota',onApply,onSaveGoal,goals=[]}:{sessions:TrainingSession[];routines:RoutineV2[];bodyMetrics:BodyMetric[];units?:'kg'|'lb';language?:'es'|'en';timeZone?:string;onApply?:(routine:RoutineV2)=>void;onSaveGoal?:(goal:SkillGoal)=>void;goals?:SkillGoal[]}=$props();
 const t=(es:string,en:string)=>language==='es'?es:en;
 const mass=(kg:number)=>`${(units==='lb'?kg*2.2046226218:kg).toFixed(1)} ${units}`;
 let selected=$state(untrack(()=>sessions[0]?.blocks[0]?.ref??'wg:pull-up')),goalRef=$state('wg:pull-up'),goalTarget=$state(10),goalMetric=$state<SkillGoal['metric']>('reps');
 const refs=$derived([...new Set([...skillVariants.flatMap(s=>s.variants),...sessions.flatMap(s=>s.blocks.map(b=>b.ref))])]);
 const metrics=$derived(exerciseMetrics(sessions,selected));
 const weeks=$derived(weeklyStats(sessions,timeZone));
 const weights=$derived(weeklyBodyweight(bodyMetrics,timeZone));
 const proposals=$derived(routines.map(r=>({original:r,next:suggestRoutine(r,sessions)})).filter(p=>JSON.stringify(p.original.items)!==JSON.stringify(p.next.items)));
 function saveGoal(){if(!onSaveGoal||!Number.isFinite(goalTarget)||goalTarget<0||(goalMetric!=='assistanceKg'&&goalTarget===0))return;const existing=goals.find(g=>g.ref===goalRef&&g.metric===goalMetric);onSaveGoal({id:existing?.id??crypto.randomUUID(),ref:goalRef,target:goalMetric==='weightKg'||goalMetric==='assistanceKg'?(units==='lb'?goalTarget/2.2046226218:goalTarget):goalTarget,metric:goalMetric});}
 const goalValue=(goal:SkillGoal,value:number|null)=>value===null?'—':goal.metric==='weightKg'||goal.metric==='assistanceKg'?mass(value):`${value} ${goal.metric==='durationS'?'s':'reps'}`;
 function achieved(goal:SkillGoal){const m=exerciseMetrics(sessions,goal.ref);return goal.metric==='reps'?m.bestSetReps:goal.metric==='durationS'?m.bestSeconds:goal.metric==='weightKg'?m.bestExternalKg:m.leastAssistanceKg;}
</script>
<section aria-labelledby="calisthenics-title">
 <h2 id="calisthenics-title">{t('Calistenia: fuerza y habilidades','Calisthenics: strength and skills')}</h2>
 <label>{t('Ejercicio','Exercise')} <select bind:value={selected}>{#each refs as ref}<option value={ref}>{exerciseLabel(ref,language)}</option>{/each}</select></label>
 <dl>
  <div><dt>{t('Repeticiones totales / mejor serie','Total reps / best set')}</dt><dd>{metrics.totalReps} / {metrics.bestSetReps}</dd></div>
  <div><dt>{t('Mayor lastre externo','Best external load')}</dt><dd>{mass(metrics.bestExternalKg)}</dd></div>
  <div><dt>{t('Menor asistencia (menos es mejor)','Least assistance (lower is better)')}</dt><dd>{metrics.leastAssistanceKg===null?'—':mass(metrics.leastAssistanceKg)}</dd></div>
  <div><dt>{t('Isométricos: mejor / total','Holds: best / total')}</dt><dd>{metrics.bestSeconds} s / {metrics.totalSeconds} s</dd></div>
 </dl>
 <h3>{t('Trabajo por semana','Weekly work')}</h3>
 <p>{t('Semanas desde el lunes · zona horaria','Weeks start Monday · timezone')}: {timeZone}</p>
 {#if weeks.length}<table><caption>{t('Registro personal completado','Completed personal records')}</caption><thead><tr><th scope="col">{t('Semana','Week')}</th><th scope="col">{t('Sesiones','Sessions')}</th><th scope="col">Reps</th><th scope="col">{t('Segundos','Seconds')}</th></tr></thead><tbody>{#each weeks as w}<tr><th scope="row">{w.week}</th><td>{w.sessions}</td><td>{w.reps}</td><td>{w.seconds}</td></tr>{/each}</tbody></table>{:else}<p>{t('Completa una sesión para ver tu progreso.','Complete a session to see progress.')}</p>{/if}
 <h3>{t('Tendencia de peso corporal','Bodyweight trend')}</h3>
 {#if weights.length}<table><caption>{t('Promedio semanal de tus mediciones','Weekly average of your measurements')}</caption><thead><tr><th scope="col">{t('Semana','Week')}</th><th scope="col">{t('Peso','Weight')}</th><th scope="col">{t('Mediciones','Measurements')}</th></tr></thead><tbody>{#each weights as w}<tr><th scope="row">{w.week}</th><td>{mass(w.kg)}</td><td>{w.count}</td></tr>{/each}</tbody></table>{:else}<p>{t('Todavía no hay mediciones de peso.','No bodyweight measurements yet.')}</p>{/if}
 <h3>{t('Metas personales','Personal goals')}</h3>
 {#each goals as goal}<p>{exerciseLabel(goal.ref,language)} · {goal.metric}: {goalValue(goal,achieved(goal))} / {goalValue(goal,goal.target)} {goal.metric==='assistanceKg'?t('(menos es mejor)','(lower is better)'):''}</p>{/each}
 {#if onSaveGoal}<form onsubmit={(e)=>{e.preventDefault();saveGoal();}}><label>{t('Ejercicio de la meta','Goal exercise')}<select bind:value={goalRef}>{#each refs as ref}<option value={ref}>{exerciseLabel(ref,language)}</option>{/each}</select></label><label>{t('Medida','Metric')}<select bind:value={goalMetric}><option value="reps">Reps</option><option value="durationS">{t('Segundos','Seconds')}</option><option value="weightKg">{t('Lastre','External load')} ({units})</option><option value="assistanceKg">{t('Asistencia','Assistance')} ({units})</option></select></label><label>{t('Objetivo','Target')}<input type="number" min={goalMetric==='assistanceKg'?0:0.1} step="any" required bind:value={goalTarget}/></label><button type="submit">{t('Guardar meta','Save goal')}</button></form>{/if}
 <h3>{t('Propuestas para la próxima sesión','Suggestions for next session')}</h3>
 <p>{t('Propuestas editables según tu última sesión comparable. Solo cambian tu rutina al aceptarlas.','Editable suggestions based on your last comparable session. Accept to change your routine.')}</p>
 {#each proposals as proposal}<article><h4>{proposal.next.name}</h4><ul>{#each proposal.next.items as item,i}{#if JSON.stringify(item)!==JSON.stringify(proposal.original.items[i])}<li>{exerciseLabel(item.ref,language)}: {item.sets} × {(item.mode??modeOf(item.ref))==='time'?`${item.durationS} s`:`${item.reps} reps`}</li>{/if}{/each}</ul>{#if onApply}<button onclick={()=>onApply?.(JSON.parse(JSON.stringify(proposal.next)))}>{t('Aceptar propuesta','Accept suggestion')}</button>{/if}</article>{:else}<p>{t('Sin propuestas con los registros actuales.','No suggestions from current records.')}</p>{/each}
 <p>{t('El catálogo incluye flexiones de pino, no un registro de equilibrio de pino libre. Las variantes no son requisitos ni una evaluación técnica.','The catalogue includes handstand push-ups, not a free handstand balance record. Variants are not prerequisites or a technique assessment.')}</p>
</section>
<style>
 section{display:grid;gap:1rem}h2,h3,h4,p{margin:0}dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem}dd{margin:0;font-weight:700}label{display:grid;gap:.35rem}form{display:grid;gap:.75rem;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));align-items:end}select,input,button{font:inherit;padding:.6rem;max-width:100%;border:1px solid currentColor;border-radius:.5rem;background:transparent;color:inherit}button{cursor:pointer}table{width:100%;border-collapse:collapse}th,td{text-align:start;padding:.5rem;border-bottom:1px solid #8885}caption{text-align:start;margin-bottom:.5rem}article{padding:1rem;border:1px solid #8885;border-radius:.75rem}
</style>
