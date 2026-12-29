import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  agentCreate,
  agentList,
  agentGet,
  agentSearch,
  agentDelete,
  agentUpdate,
} from './agentDomain';
import { domainConfig } from './domain.config';
import { getMemoryAdapter, setStorageAdapter } from './domain';
import { xavierAdd, xavierSearch } from './xavier';
import { meshPublish } from './mesh';
vi.mock('./xavier',()=>({xavierAdd:vi.fn().mockResolvedValue({}),xavierSearch:vi.fn().mockResolvedValue({memories:[]})}));
vi.mock('./mesh',()=>({meshPublish:vi.fn().mockResolvedValue(undefined)}));

const reset = () => { vi.clearAllMocks(); getMemoryAdapter().clear(); setStorageAdapter(getMemoryAdapter()); if (typeof localStorage !== 'undefined') localStorage.clear(); };

describe('agentDomain local CRUD', () => {
  beforeEach(reset);

  it('agentCreate crea la fila aunque el reenvio este apagado', async () => {
    const rec: any = await agentCreate('exercise', { name: 'AgentItem' } as any, 'inst1');
    expect(rec.id).toBeTruthy();
    expect(rec.instance_id).toBe('inst1');
    // lista filtra por instance
    const list = await agentList('exercise', 'inst1');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(rec.id);
    // isolation
    expect(await agentList('exercise', 'inst2')).toHaveLength(0);
  });

  it('agentSearch combina solo los records locales', async () => {
    await agentCreate('exercise', { name: 'BuscarZapato' } as any, 'inst1');
    const res = await agentSearch('exercise', 'zapato', 'inst1');
    expect(res.records.length).toBeGreaterThan(0);
    expect(res.memories).toEqual([]);
  });

  it('agentDelete borra localmente sin publicar el registro', async () => {
    const rec: any = await agentCreate('exercise', { name: 'Borrar' } as any, 'inst1');
    expect(await agentDelete('exercise', rec.id, 'inst1')).toBe(true);
    expect(await agentGet('exercise', rec.id, 'inst1')).toBeNull();
    expect(xavierAdd).not.toHaveBeenCalled();
    expect(meshPublish).not.toHaveBeenCalled();
  });

  it('rechaza entity no whitelisteada (100% agentico no inventa tablas)', async () => {
    await expect(agentCreate('evil' as any, {} as any)).rejects.toThrow();
  });
});

describe('health-domain records never leave through the legacy agent facade', () => {
  beforeEach(reset);
  afterEach(() => { vi.unstubAllEnvs(); });

  it('keeps every configured entity local even when the legacy build flag is enabled', async () => {
    vi.stubEnv('PUBLIC_AGENT_SYNC_ENABLED', 'true');
    for (const { name } of domainConfig.entities) {
      const rec: any = await agentCreate(name as any, { name: `${name} Local` } as any, 'inst1');
      await agentUpdate(name as any, rec.id, { name: `${name} Updated` } as any, 'inst1');
      await agentSearch(name as any, 'Updated', 'inst1');
      await agentDelete(name as any, rec.id, 'inst1');
    }
    expect(xavierAdd).not.toHaveBeenCalled();
    expect(xavierSearch).not.toHaveBeenCalled();
    expect(meshPublish).not.toHaveBeenCalled();
    expect(domainConfig.entities.map((entity) => entity.name)).toEqual(expect.arrayContaining(['exercise', 'routine']));
  });
});
