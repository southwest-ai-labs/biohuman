// BioHuman — Encrypted-backup-ready local persistence for Posture Progress Diary ('posture-diary' in biohuman-v1)
import {
  sortDiaryNewestFirst,
  type PostureDiaryEntry,
} from '../agent-kit/vision/posture-diary';
import { getMeta, setMeta } from '../store/repo';

export const META_POSTURE_DIARY = 'posture-diary' as const;

export async function loadPostureDiary(): Promise<PostureDiaryEntry[]> {
  try {
    const raw = (await getMeta(META_POSTURE_DIARY as any)) as PostureDiaryEntry[] | undefined;
    if (!Array.isArray(raw)) return [];
    return sortDiaryNewestFirst(raw);
  } catch {
    return [];
  }
}

export async function savePostureDiaryEntry(entry: PostureDiaryEntry): Promise<PostureDiaryEntry[]> {
  const current = await loadPostureDiary();
  const next = sortDiaryNewestFirst([entry, ...current.filter((e) => e.id !== entry.id)]);
  await setMeta(META_POSTURE_DIARY as any, next as any);
  return next;
}

export async function deletePostureDiaryEntry(entryId: string): Promise<PostureDiaryEntry[]> {
  const current = await loadPostureDiary();
  const next = current.filter((e) => e.id !== entryId);
  await setMeta(META_POSTURE_DIARY as any, next as any);
  return next;
}
