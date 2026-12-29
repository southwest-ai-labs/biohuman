import { decodeEnvelope, decryptHealthExport, encryptHealthExport, encodeEnvelope } from './healthEncryption';
import { openBio } from './store/db';
import { notifyChange } from './store/repo';
import { HEALTH_META, validateBackup } from './store/validate';

/** 8 MiB plaintext keeps the base64 encrypted envelope within its 16 MiB reader limit. */
export const MAX_BACKUP_BYTES = 8 * 1024 * 1024;
const STORES = ['sessions','routines','programs','bodyMetrics','customExercises','assessments','meta'] as const;
export async function createBackup(passphrase: string): Promise<string> {
  const db = await openBio();
  const tx = db.transaction([...STORES], 'readonly');
  const data: Record<string,unknown> = { format: 'biohuman/backup-v2', createdAt: new Date().toISOString() };
  for (const s of STORES) {
    const rows = await tx.objectStore(s).getAll();
    data[s] = s==='meta' ? rows.filter(r=>HEALTH_META.includes(r.key)) : rows;
  }
  await tx.done;
  validateBackup(data);
  const json = JSON.stringify(data);
  if (new TextEncoder().encode(json).length > MAX_BACKUP_BYTES) throw new Error('Copia mayor de 8 MiB; el límite protege la memoria y permite abrir el sobre cifrado.');
  const text = encodeEnvelope(await encryptHealthExport(json,passphrase));
  await db.put('meta',{key:'lastBackupAt',value:data.createdAt});
  notifyChange('meta','lastBackupAt');
  return text;
}
export async function restoreBackup(text: string, passphrase: string): Promise<void> {
  const json = await decryptHealthExport(decodeEnvelope(text),passphrase);
  if (new TextEncoder().encode(json).length > MAX_BACKUP_BYTES) throw new Error('Copia mayor de 8 MiB; el límite protege la memoria y permite abrir el sobre cifrado.');
  const data = JSON.parse(json);
  validateBackup(data);
  const db = await openBio();
  // Clear obsolete v1 health blobs too, so they cannot resurrect deleted data.
  const tx = db.transaction([...STORES,'records'],'readwrite');
  try {
    const current = await tx.objectStore('meta').get('active-session');
    const clock = (await tx.objectStore('meta').get('active-revision'))?.value ?? 0;
    const imported = data.meta.find((row: { key: string }) => row.key === 'active-session');
    const revision = Math.max(clock, current?.rev ?? 0, imported?.rev ?? 0) + 1;
    if (imported) imported.rev = revision;
    await tx.objectStore('records').clear();
    for (const s of STORES) {
      await tx.objectStore(s).clear();
      for (const row of data[s]) await tx.objectStore(s).put(row);
    }
    await tx.objectStore('meta').put({key:'routines-initialized',value:true});
    await tx.objectStore('meta').put({key:'active-revision',value:revision});
    await tx.done;
  } catch(e) {try{tx.abort();}catch{}await tx.done.catch(()=>{});throw e;}
  notifyChange('reset','*');
}
