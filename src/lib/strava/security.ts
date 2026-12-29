export class ApiError extends Error { constructor(public status: number, public code: string, public retryAfter?: number) { super(code); } }
const enc = new TextEncoder();
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const base64 = (a: Uint8Array) => btoa(String.fromCharCode(...a));
export const random = () => base64(crypto.getRandomValues(new Uint8Array(32))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export async function digest(s: string) { return base64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))); }
async function key(secret: string) { const raw = bytes(secret); if (raw.length !== 32) throw new Error('Invalid key'); return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
export async function seal(secret: string, context: string, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(context) }, await key(secret), enc.encode(JSON.stringify(value)));
  return `${base64(iv)}.${base64(new Uint8Array(ciphertext))}`;
}
export async function unseal<T = unknown>(secret: string, context: string, value: string): Promise<T> {
  const [iv, ciphertext] = value.split('.');
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv), additionalData: enc.encode(context) }, await key(secret), bytes(ciphertext))));
}
export function sameOrigin(request: Request, origin: string) { return request.headers.get('origin') === origin && new URL(request.url).origin === origin; }
export const headers = { 'cache-control': 'no-store', 'pragma': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" };
export function json(value: unknown, status = 200, extra: Record<string, string> = {}) { return new Response(JSON.stringify(value), { status, headers: { ...headers, 'content-type': 'application/json', ...extra } }); }
export function cookie(name: string, value: string, seconds: number) { return `${name}=${value}; Path=/api/strava; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`; }
export function readCookie(request: Request, name: string) { return request.headers.get('cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith(`${name}=`))?.slice(name.length + 1) ?? ''; }
export async function body(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new ApiError(415, 'json_required');
  if (Number(request.headers.get('content-length')) > 8192) throw new ApiError(413, 'request_too_large');
  const reader = request.body?.getReader(); if (!reader) throw new ApiError(400, 'invalid_request');
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 8192) { await reader.cancel(); throw new ApiError(413, 'request_too_large'); } chunks.push(value); }
  const all = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.length; }
  try { const value: unknown = JSON.parse(new TextDecoder().decode(all)); if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(); return value as Record<string, unknown>; } catch { throw new ApiError(400, 'invalid_json'); }
}
/** Strava encodes local wall time as a UTC-shaped value in start_date_local. */
export function stravaLocalTime(instant:string,timeZone:string):string {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(instant));
  const v=(key:string)=>parts.find(p=>p.type===key)!.value;
  return `${v('year')}-${v('month')}-${v('day')}T${v('hour')}:${v('minute')}:${v('second')}Z`;
}
export interface Publication { id: string; name: string; startedAt: string; timeZone?:string; elapsedSeconds: number; description?: string; sportType: 'WeightTraining' | 'Workout'; confirmed: true }
export function validatePublication(v: Record<string, unknown>): Publication {
  if (v.confirmed !== true || typeof v.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(v.id) || typeof v.name !== 'string' || !v.name.trim() || v.name.length > 100 || typeof v.startedAt !== 'string' || !Number.isFinite(Date.parse(v.startedAt)) || Date.parse(v.startedAt) > Date.now() + 300000 || typeof v.elapsedSeconds !== 'number' || !Number.isInteger(v.elapsedSeconds) || v.elapsedSeconds < 1 || v.elapsedSeconds > 604800 || !['WeightTraining', 'Workout'].includes(String(v.sportType)) || (v.description !== undefined && (typeof v.description !== 'string' || v.description.length > 1500))) throw new ApiError(400, 'invalid_publication');
  if(v.timeZone!==undefined&&typeof v.timeZone!=='string')throw new ApiError(400,'invalid_publication');
  try{stravaLocalTime(v.startedAt as string,v.timeZone as string??'UTC');}catch{throw new ApiError(400,'invalid_publication');}
  return v as unknown as Publication;
}
