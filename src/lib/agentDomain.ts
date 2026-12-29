// Legacy local CRUD facade. Domain rows may contain health/training data, so these methods never
// forward payloads, queries or delete events to Xavier or the legacy Yjs mesh. Future social
// sharing must use the typed, consented projection in domain/sharing.ts and the canonical adapter.

import { createEntity, listEntities, getEntity, updateEntity, deleteEntity, type EntityName, type DomainRecord } from './domain';

export async function agentCreate<T extends Record<string, unknown>>(entity: EntityName, data: T, instanceId?: string): Promise<DomainRecord<T>> {
  return createEntity(entity, data, instanceId);
}

export async function agentList<T = Record<string, unknown>>(entity: EntityName, instanceId?: string): Promise<DomainRecord<T>[]> {
  // Intenta memoria primero para RAG, pero fuente verdad es domain
  // Si hay Xavier con datos mas ricos, el agente puede usar xavierSearch directamente
  return listEntities(entity, instanceId);
}

export async function agentGet<T = Record<string, unknown>>(entity: EntityName, id: string, instanceId?: string): Promise<DomainRecord<T> | null> {
  return getEntity(entity, id, instanceId);
}

export async function agentUpdate<T extends Record<string, unknown>>(entity: EntityName, id: string, patch: Partial<T>, instanceId?: string): Promise<DomainRecord<T> | null> {
  return updateEntity<T>(entity, id, patch, instanceId);
}

export async function agentDelete(entity: EntityName, id: string, instanceId?: string): Promise<boolean> {
  return deleteEntity(entity, id, instanceId);
}

// Legacy local search: query text and records stay on this device.
export async function agentSearch<T = Record<string, unknown>>(entity: EntityName, query: string, instanceId?: string, limit = 5): Promise<{ memories: any[]; records: DomainRecord<T>[] }> {
  const all = await listEntities<T>(entity, instanceId);
  const q = query.toLowerCase();
  const records = all.filter((r) => JSON.stringify(r).toLowerCase().includes(q)).slice(0, limit);
  return { memories: [], records };
}
