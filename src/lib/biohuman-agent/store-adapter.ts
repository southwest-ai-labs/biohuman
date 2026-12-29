// BioHuman — Adapter bridging @swal/agent-kit storage & BiohumanDomainPort to local IndexedDB stores
// NOTE FOR F2 INTEGRATOR: Verify exact parameter signatures of repo.ts / plan.ts during Step D of INTEGRATION_PATCHES_F2.md.
import { exByRef, registerCustom, search } from '../model/catalogue';
import { getMeta, listRoutines, listSessions, putRoutine, setMeta, del } from '../store/repo';
import { listPrograms, loadTrainingProfile, removeProgram, saveProgram } from '../store/plan';
import type { AgentKitStoragePort, AgentProposal, AuditEntry, UndoReceipt } from '../agent-kit/types';
import type {
  AgentCustomExercise,
  AgentProgram,
  AgentRoutineV2,
  BiohumanDomainPort,
  CatalogueEntryRef,
  SafeTrainingProfile,
} from './types';

const META_PROPOSALS = 'agent-proposals' as const;
const META_AUDIT = 'agent-audit' as const;
const META_UNDO = 'agent-undo' as const;
const META_CUSTOM_EX = 'custom-exercises' as const;

export function createBiohumanAgentStorage(): AgentKitStoragePort {
  return {
    async loadProposals(): Promise<AgentProposal[]> {
      return ((await getMeta(META_PROPOSALS as any)) as AgentProposal[] | undefined) ?? [];
    },
    async saveProposals(list: AgentProposal[]): Promise<void> {
      await setMeta(META_PROPOSALS as any, list as any);
    },
    async loadAudit(): Promise<AuditEntry[]> {
      return ((await getMeta(META_AUDIT as any)) as AuditEntry[] | undefined) ?? [];
    },
    async saveAudit(list: AuditEntry[]): Promise<void> {
      await setMeta(META_AUDIT as any, list as any);
    },
    async loadUndoReceipts(): Promise<UndoReceipt[]> {
      return ((await getMeta(META_UNDO as any)) as UndoReceipt[] | undefined) ?? [];
    },
    async saveUndoReceipts(list: UndoReceipt[]): Promise<void> {
      await setMeta(META_UNDO as any, list as any);
    },
  };
}

function toCatalogueExercise(ex: AgentCustomExercise) {
  return {
    id: `custom:${ex.slug}`,
    slug: ex.slug,
    name: ex.name,
    name_es: ex.name_es,
    muscleGroup: ex.muscleGroup,
    equipment: ex.equipment,
    exerciseType: ex.exerciseType,
    instructions: ex.instructions,
  };
}

export async function hydrateCustomExercisesIntoCatalogue(): Promise<AgentCustomExercise[]> {
  const list = ((await getMeta(META_CUSTOM_EX as any)) as AgentCustomExercise[] | undefined) ?? [];
  if (list.length > 0) {
    registerCustom(list.map(toCatalogueExercise) as any);
  }
  return list;
}

export function createBiohumanDomainPort(): BiohumanDomainPort {
  return {
    async getTrainingProfile(): Promise<SafeTrainingProfile> {
      const profile = (await loadTrainingProfile()) as Record<string, unknown> | null | undefined;
      if (!profile) return {};
      return {
        goal: typeof profile.goal === 'string' ? profile.goal : undefined,
        level: typeof profile.level === 'string' ? profile.level : undefined,
        daysPerWeek: typeof profile.daysPerWeek === 'number' ? profile.daysPerWeek : undefined,
        sessionMinutes: typeof profile.sessionMin === 'number'
          ? profile.sessionMin
          : typeof profile.sessionMinutes === 'number'
            ? profile.sessionMinutes
            : undefined,
        equipment: Array.isArray(profile.equipment) ? (profile.equipment as string[]) : undefined,
        units: profile.units === 'lb' ? 'lb' : 'kg',
      };
    },

    searchCatalogue(query?: string, muscle?: string, equipment?: string): CatalogueEntryRef[] {
      return search(query, muscle, equipment).map((e: any) => ({
        id: e.id ?? `wg:${e.slug}`,
        slug: e.slug,
        name: e.name,
        name_es: e.name_es,
        muscleGroup: e.muscleGroup,
        equipment: e.equipment,
        exerciseType: e.exerciseType,
      }));
    },

    hasCatalogueRef(ref: string): boolean {
      return Boolean(exByRef(ref));
    },

    async listCustomExercises(): Promise<AgentCustomExercise[]> {
      return ((await getMeta(META_CUSTOM_EX as any)) as AgentCustomExercise[] | undefined) ?? [];
    },

    async upsertCustomExercise(ex: AgentCustomExercise): Promise<void> {
      const current = await this.listCustomExercises();
      const idx = current.findIndex((c) => c.slug === ex.slug);
      if (idx === -1) current.push(ex);
      else current[idx] = ex;
      await setMeta(META_CUSTOM_EX as any, current as any);
      registerCustom(current.map(toCatalogueExercise) as any);
    },

    async deleteCustomExercise(slug: string): Promise<void> {
      const current = (await this.listCustomExercises()).filter((c) => c.slug !== slug);
      await setMeta(META_CUSTOM_EX as any, current as any);
      registerCustom(current.map(toCatalogueExercise) as any);
    },

    async listRoutines(): Promise<AgentRoutineV2[]> {
      return ((await listRoutines()) as unknown as AgentRoutineV2[]) ?? [];
    },

    async getRoutine(id: string): Promise<AgentRoutineV2 | undefined> {
      const all = await this.listRoutines();
      return all.find((r) => r.id === id);
    },

    async upsertRoutine(routine: AgentRoutineV2): Promise<void> {
      await putRoutine(routine as any);
    },

    async deleteRoutine(id: string): Promise<void> {
      await del('routines' as any, id);
    },

    async getActiveProgram(): Promise<AgentProgram | undefined> {
      const all = (await listPrograms()) as unknown as AgentProgram[];
      return all[0];
    },

    async saveProgram(program: AgentProgram): Promise<void> {
      await saveProgram(program as any);
    },

    async deleteProgram(id: string): Promise<void> {
      await removeProgram(id);
    },

    async getHistorySummary(days = 28) {
      const sessions = ((await listSessions()) as any[]) ?? [];
      const cutoff = Date.now() - days * 86_400_000;
      const filtered = sessions.filter((s) => {
        const ts = Date.parse(s.endedAt ?? s.startedAt ?? '');
        return !Number.isNaN(ts) && ts >= cutoff;
      });
      let totalSets = 0;
      let totalVolumeKg = 0;
      const recent = filtered.slice(0, 12).map((s) => {
        const sets = Array.isArray(s.blocks)
          ? s.blocks.flatMap((b: any) => (Array.isArray(b.sets) ? b.sets : []))
          : [];
        const vol = sets.reduce(
          (acc: number, st: any) => acc + (Number(st.reps) || 0) * (Number(st.weightKg) || 0),
          0,
        );
        totalSets += sets.length;
        totalVolumeKg += vol;
        const start = Date.parse(s.startedAt ?? '');
        const end = Date.parse(s.endedAt ?? '');
        const durationMin =
          !Number.isNaN(start) && !Number.isNaN(end) && end > start
            ? Math.round((end - start) / 60_000)
            : 0;
        return {
          date: String(s.endedAt ?? s.startedAt ?? '').slice(0, 10),
          routineId: s.routineId,
          routineName: s.routineName,
          durationMin,
          totalSets: sets.length,
          totalVolumeKg: Math.round(vol),
        };
      });
      return {
        periodDays: days,
        totalSessions: filtered.length,
        totalSets,
        totalVolumeKg: Math.round(totalVolumeKg),
        recent,
      };
    },
  };
}
