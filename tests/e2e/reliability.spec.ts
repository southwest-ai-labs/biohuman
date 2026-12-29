import { test, expect } from '@playwright/test';

async function start(page: import('@playwright/test').Page) {
  await page.goto('/rutinas');
  await page.getByRole('article').filter({has:page.getByRole('heading',{name:'Full body principiante'})}).getByRole('button',{name:'Empezar',exact:true}).click();
  await expect(page.getByLabel('Repeticiones',{exact:true})).toBeVisible();
}
test('v2 preserves all draft fields, corrects a set, and finishes atomically',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await start(page);
  await page.getByLabel('Repeticiones',{exact:true}).fill('12');
  await page.getByLabel('RIR',{exact:true}).fill('2');
  await expect(page.getByText('RIR 2 · Exigente',{exact:true})).toBeVisible();
  expect(await page.locator('.effort-chip').evaluate(el=>getComputedStyle(el).borderColor)).not.toBe(await page.locator('.effort-chip').evaluate(el=>getComputedStyle(el).color));
  await page.getByLabel('Escala de esfuerzo de la serie').selectOption('rpe');
  await expect(page.getByLabel('RPE',{exact:true})).toHaveValue('8');
  await expect(page.getByText('RPE 8 · Exigente',{exact:true})).toBeVisible();
  await page.getByLabel('Escala de esfuerzo de la serie').selectOption('rir');
  await expect(page.getByLabel('RIR',{exact:true})).toHaveValue('2');
  await page.getByRole('button',{name:'Registrar serie',exact:true}).click();
  await expect(page.getByText('RIR 2 · Exigente',{exact:true})).toHaveCount(2);
  await page.getByLabel('Notas',{exact:true}).fill('Dominadas y fuerza: sesión de prueba');
  await page.getByLabel('Esfuerzo percibido (1–10)',{exact:true}).fill('9');
  await expect.poll(async()=>page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('biohuman-v1');r.onsuccess=()=>resolve(r.result);});
    const row=await new Promise<any>(resolve=>{const r=db.transaction('meta').objectStore('meta').get('active-session');r.onsuccess=()=>resolve(r.result);});db.close();return row?.value?.perceivedEffort;
  })).toBe(9);
  await page.reload();
  await expect(page.getByLabel('Notas',{exact:true})).toHaveValue('Dominadas y fuerza: sesión de prueba');
  await expect(page.getByLabel('Esfuerzo percibido (1–10)',{exact:true})).toHaveValue('9');
  await page.getByRole('button',{name:'Corregir serie',exact:true}).click();
  await page.getByLabel('Repeticiones',{exact:true}).fill('14');
  await page.getByRole('button',{name:'Guardar corrección',exact:true}).click();
  await expect(page.getByText(/14 reps/).first()).toBeVisible();
  await page.getByRole('button',{name:'Finalizar entrenamiento',exact:true}).click();
  await expect(page.getByText('1 sesión guardada',{exact:true})).toBeVisible();
  await expect(page.getByText('Dominadas y fuerza: sesión de prueba',{exact:true})).toBeVisible();
  await expect(page.getByText('Esfuerzo 9/10',{exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

test('a valid imported record without calories and with an unknown exercise still renders',async({page})=>{
  await page.goto('/intercambio');await expect(page.getByRole('heading',{name:'Tus datos viajan contigo.',exact:true})).toBeVisible();
  const subject=await page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('biohuman-v1');r.onsuccess=()=>resolve(r.result);});
    const row=await new Promise<any>(resolve=>{const r=db.transaction('meta').objectStore('meta').get('preferences');r.onsuccess=()=>resolve(r.result);});db.close();return row.value.subject;
  });
  const record={schema:'swal.health/v1/workout-session',id:'01J00000000000000000000000',subject,createdAt:'2026-01-01T01:00:00Z',source:{app:'training',version:'0.1.0'},gosDataset:`0.0.0+sha256:${'0'.repeat(64)}`,data:{startedAt:'2026-01-01T00:00:00Z',endedAt:'2026-01-01T01:00:00Z',exercises:[{ref:'wg:future-exercise',sets:[{reps:8}]}]}};
  await page.locator('input[type=file]').first().setInputFiles({name:'test.swalhealth.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([record]))});
  await expect(page.getByRole('status')).toContainText('1 sesiones importadas');
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/historial');await expect(page.getByText('1 sesión guardada',{exact:true})).toBeVisible();
  await expect(page.getByRole('article').getByText(/Ejercicio desconocido.*future-exercise/).first()).toBeVisible();expect(errors).toEqual([]);
});

test('second-tab changes cannot overwrite active training and cancellation is undoable',async({page,context})=>{
  await start(page);
  const other=await context.newPage();await other.goto('/entrenar');
  await other.getByLabel('Repeticiones',{exact:true}).fill('15');await other.getByRole('button',{name:'Registrar serie',exact:true}).click();
  await expect(page.getByRole('button',{name:'Recargar datos',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Registrar serie',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Recargar datos',exact:true}).click();
  await expect(page.getByText('15 reps',{exact:false}).first()).toBeVisible();
  await page.getByRole('button',{name:'Cancelar sesión',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();
  await page.getByRole('button',{name:'Deshacer cancelación',exact:true}).click();
  await expect(page.getByText('15 reps',{exact:false}).first()).toBeVisible();await other.close();
});

test('calisthenics templates, goals, encrypted backup and restore survive reload',async({page})=>{
  await page.goto('/rutinas');await page.getByRole('button',{name:'Calistenia · habilidades / Skills',exact:true}).click();
  const routine=page.getByRole('article').filter({has:page.getByRole('heading',{name:'Calistenia · habilidades / Skills',exact:true})});
  await routine.getByRole('button',{name:'Empezar',exact:true}).click();
  await page.getByLabel('Tiempo (s)',{exact:true}).fill('20');await page.getByRole('button',{name:'Registrar serie',exact:true}).click();
  await page.getByRole('button',{name:'Finalizar entrenamiento',exact:true}).click();
  await expect(page.getByText('1 sesión guardada',{exact:true})).toBeVisible();
  await expect(page.getByRole('combobox',{name:'Ejercicio',exact:true})).toHaveValue('wg:l-sit-hold');
  await page.goto('/intercambio');await page.getByLabel('Contraseña de la copia',{exact:true}).fill('una-frase-segura-para-mi-copia');
  const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar copia cifrada',exact:true}).click();
  const backup=await downloading;const file=await backup.path();expect(file).toBeTruthy();
  await page.goto('/historial');await page.getByRole('button',{name:'Eliminar sesión',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();
  await expect(page.getByText('0 sesiones guardadas',{exact:true})).toBeVisible();
  await page.goto('/intercambio');await page.getByLabel('Archivo de copia completa',{exact:true}).setInputFiles(file!);await page.getByLabel('Contraseña de la copia',{exact:true}).fill('una-frase-segura-para-mi-copia');
  await page.getByRole('button',{name:'Restaurar copia completa',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();await expect(page.getByRole('status')).toContainText('Copia completa restaurada');
  await page.goto('/historial');await expect(page.getByText('1 sesión guardada',{exact:true})).toBeVisible();
});

test('migrates legacy assisted training and preserves its assistance when correcting reps',async({page})=>{
  await page.goto('/favicon.svg');
  await page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('biohuman-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:['entity','id']});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const item={ref:'wg:assisted-pull-up',sets:3,reps:8,weightKg:20,durationS:45,distanceM:400,restS:60};
    const routine={id:'legacy-routine',name:'Asistida anterior',exercises:[item]};const now=new Date().toISOString();
    const rows=[{entity:'preferences',payload:{theme:'system',units:'kg',language:'es',bodyKg:70,subject:'subj_01J00000000000000000000000'}},{entity:'routine',payload:[routine]},{entity:'active-session',payload:{id:'01J00000000000000000000001',routine,startedAt:now,index:0,exercises:[{ref:item.ref,sets:[{reps:8,weightKg:20}]}],restUntil:0,bodyKg:70}}];
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction('records','readwrite');rows.forEach(r=>tx.objectStore('records').put({...r,id:'local',instance_id:'default',created_at:now,updated_at:now}));tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});db.close();
  });
  await page.goto('/entrenar');await page.getByRole('button',{name:'Corregir serie',exact:true}).click();
  await expect(page.getByLabel('Asistencia (kg)',{exact:true})).toHaveValue('20');
  await page.getByLabel('Repeticiones',{exact:true}).fill('9');await page.getByRole('button',{name:'Guardar corrección',exact:true}).click();
  await expect(page.locator('.set-line span').filter({hasText:'9 reps'})).toContainText('asistencia 20.0 kg');
  await page.reload();await expect(page.locator('.set-line span').filter({hasText:'9 reps'})).toContainText('asistencia 20.0 kg');
});

test('mass goals respect pounds and Strava activity data stays outside the local database',async({page})=>{
  await page.goto('/ajustes');await page.getByRole('combobox',{name:'Unidades de peso',exact:true}).selectOption('lb');await page.getByRole('button',{name:'Guardar ajustes',exact:true}).click();
  await page.goto('/historial');await page.getByRole('combobox',{name:'Medida',exact:true}).selectOption('weightKg');await page.getByLabel('Objetivo',{exact:true}).fill('45');await page.getByRole('button',{name:'Guardar meta',exact:true}).click();
  await expect(page.getByText(/45.0 lb/).first()).toBeVisible();
  await page.route('**/api/strava/**',async route=>{
    if(route.request().url().includes('/status'))await route.fulfill({json:{configured:true,connected:true,csrf:'test',scopes:['read','activity:read']}});
    else await route.fulfill({json:{activities:[{id:123,name:'Actividad aislada',sportType:'Run',startedAt:'2026-11-03T13:00:00Z',elapsedSeconds:600,distanceM:2000}],page:1,hasMore:false}});
  });
  await page.goto('/actividades');await expect(page.getByRole('link',{name:'Actividad aislada',exact:true})).toBeVisible();
  expect(await page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('biohuman-v1');r.onsuccess=()=>resolve(r.result);});
    let text='';for(const name of [...db.objectStoreNames])text+=await new Promise<string>(resolve=>{const r=db.transaction(name).objectStore(name).getAll();r.onsuccess=()=>resolve(JSON.stringify(r.result));});db.close();return text.includes('Actividad aislada');
  })).toBe(false);
});

test('reloading an external snapshot clears undo data from the prior identity',async({page,context})=>{
  await start(page);await page.getByRole('button',{name:'Cancelar sesión',exact:true}).click();await page.getByRole('button',{name:'Confirmar',exact:true}).click();
  await expect(page.getByRole('button',{name:'Deshacer cancelación',exact:true})).toBeVisible();
  const other=await context.newPage();await other.goto('/ajustes');await expect(other.getByRole('heading',{name:'Ajustes',exact:true})).toBeVisible();
  await other.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('biohuman-v1');r.onsuccess=()=>resolve(r.result);});
    const tx=db.transaction('meta','readwrite');const row=await new Promise<any>(resolve=>{const r=tx.objectStore('meta').get('preferences');r.onsuccess=()=>resolve(r.result);});row.value.subject='subj_01J00000000000000000000001';tx.objectStore('meta').put(row);await new Promise<void>(resolve=>tx.oncomplete=()=>resolve());db.close();
    const channel=new BroadcastChannel('biohuman-db');channel.postMessage({store:'reset',id:'*'});channel.close();
  });
  await page.getByRole('button',{name:'Recargar datos',exact:true}).click();
  await expect(page.getByRole('button',{name:'Deshacer cancelación',exact:true})).toHaveCount(0);await other.close();
});
