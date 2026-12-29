import { describe,it,expect } from 'vitest';
import type { TrainingSession } from './model/types';
import { exerciseMetrics,weekKey,previousSets,suggestRoutine,starterCalisthenicsRoutines,exerciseLabel,weeklyStats,weeklyBodyweight } from './calisthenics';
const session=(ref='wg:pull-up',sets:object[]=[{reps:8}]):TrainingSession=>({v:2,id:'s',subject:'me',startedAt:'2026-11-02T01:00:00Z',endedAt:'2026-11-02T02:00:00Z',createdAt:'2026-11-02T02:00:00Z',updatedAt:'2026-11-02T02:00:00Z',blocks:[{ref:ref as `wg:${string}`,mode:ref.includes('hold')?'time':'reps',sets:sets.map(s=>({done:true,phase:'work',...s}))}]});
describe('personal calisthenics metrics',()=>{
 it('reads reactive proxy records without DataCloneError',()=>{
  const s=session();s.blocks[0].sets=[new Proxy(s.blocks[0].sets[0],{})];
  expect(previousSets([s],'wg:pull-up')[0].reps).toBe(8);
  expect(suggestRoutine(new Proxy(starterCalisthenicsRoutines[0],{}),[]).items).toEqual(starterCalisthenicsRoutines[0].items);
 });
 it('counts bodyweight work without inventing kg volume',()=>{expect(exerciseMetrics([session()],'wg:pull-up')).toMatchObject({totalReps:8,bestSetReps:8,externalVolumeKg:0});});
 it('tracks lower assistance and excludes assistance from positive volume',()=>{expect(exerciseMetrics([session('wg:assisted-pull-up',[{reps:8,weightKg:30,assistanceKg:30},{reps:6,assistanceKg:20}])],'wg:assisted-pull-up')).toMatchObject({leastAssistanceKg:20,bestExternalKg:0,externalVolumeKg:0});});
 it('groups local Monday weeks in selected timezone',()=>{expect(weekKey('2026-11-02T01:00:00Z')).toBe('2026-10-26');expect(weekKey('2026-11-02T01:00:00Z','UTC')).toBe('2026-11-02');expect(weeklyStats([session()])[0].week).toBe('2026-10-26');});
 it('keeps holds in seconds',()=>{expect(exerciseMetrics([session('wg:l-sit-hold',[{durationS:12,weightKg:10},{durationS:8}])],'wg:l-sit-hold')).toMatchObject({bestSeconds:12,totalSeconds:20,externalVolumeKg:0});});
 it('handles unknown references and returns detached previous completed work',()=>{const s=session('custom:old',[{reps:7},{reps:99,done:false}]);const before=JSON.stringify(s);const sets=previousSets([s],'custom:old');sets[0].reps=100;expect(JSON.stringify(s)).toBe(before);expect(sets).toHaveLength(1);expect(exerciseLabel('custom:old')).toContain('custom:old');});
 it('proposes only a cloned next routine when all comparable targets are met',()=>{const r=structuredClone(starterCalisthenicsRoutines[0]);const s=session('wg:pull-up',Array.from({length:3},()=>({reps:6})));const before=JSON.stringify([r,s]);const next=suggestRoutine(r,[s]);expect(next.items[0].reps).toBe(7);expect(JSON.stringify([r,s])).toBe(before);});
 it('infers time mode for migrated routines',()=>{const r=structuredClone(starterCalisthenicsRoutines[1]);delete r.items[0].mode;const s=session('wg:l-sit-hold',Array.from({length:3},()=>({durationS:10})));expect(suggestRoutine(r,[s]).items[0].durationS).toBe(11);});
 it('averages only weight measurements in local weeks',()=>{expect(weeklyBodyweight([{id:'a',at:'2026-11-02T01:00:00Z',kind:'weight',value:70},{id:'b',at:'2026-11-01T12:00:00Z',kind:'weight',value:72},{id:'c',at:'2026-11-01T12:00:00Z',kind:'waist',value:80}])).toEqual([{week:'2026-10-26',kg:71,count:2}]);});
 it('does not progress bodyweight based on assisted sets or warmups',()=>{const r=structuredClone(starterCalisthenicsRoutines[0]);expect(suggestRoutine(r,[session('wg:pull-up',[{reps:99,assistanceKg:20}])]).items[0].reps).toBe(r.items[0].reps);});
});
