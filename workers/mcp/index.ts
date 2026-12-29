// BioHuman Isolated MCP Resource Server — Federated SWAL Identity (ADR-007)
// ZERO user/passkey tables: verifies SWAL IdP audience-bound JWTs (ES256/HS256) fail-closed.
import { importHmacKey, importSwalPublicJwk } from '../../src/lib/agent-kit/auth/federated-token';
import {
  type D1DatabaseLike,
  D1RateLimiter,
  D1ResourceServerStore,
} from '../../src/lib/agent-kit/mcp/d1-store';
import { createRemoteIntrospectionChecker } from '../../src/lib/agent-kit/mcp/introspect-client';
import { FederatedMcpResourceServer } from '../../src/lib/agent-kit/mcp/resource-server';
import type { JsonRpcRequest } from '../../src/lib/agent-kit/mcp/types';
import { MemoryAgentStorage } from '../../src/lib/agent-kit/proposals';
import { createBiohumanRegistry } from '../../src/lib/biohuman-agent/actions';
import type {
  AgentCustomExercise,
  AgentProgram,
  AgentRoutineV2,
  BiohumanDomainPort,
} from '../../src/lib/biohuman-agent/types';
import { exByRef, search } from '../../src/lib/model/catalogue';

export interface McpWorkerEnv {
  MCP_DB?: D1DatabaseLike;
  SWAL_IDP_URL?: string;
  MCP_RESOURCE_URL?: string;
  SWAL_IDP_PUBLIC_JWK?: string;
  SWAL_IDP_HMAC_SECRET?: string;
  SWAL_INTROSPECT_KEY?: string;
}

const BIOHUMAN_MCP_SCOPES = [
  'biohuman:profile:read',
  'biohuman:routines:read',
  'biohuman:programs:read',
  'biohuman:sessions:read',
  'biohuman:routines:propose',
  'biohuman:routines:write',
] as const;

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  });
}

async function resolveVerifyKey(
  env: McpWorkerEnv,
): Promise<{ key: CryptoKey; alg: 'ES256' | 'HS256' } | null> {
  if (env.SWAL_IDP_PUBLIC_JWK) {
    try {
      const jwk = JSON.parse(env.SWAL_IDP_PUBLIC_JWK) as JsonWebKey;
      const key = await importSwalPublicJwk(jwk);
      return { key, alg: 'ES256' };
    } catch {
      return null;
    }
  }
  if (env.SWAL_IDP_HMAC_SECRET) {
    try {
      const key = await importHmacKey(env.SWAL_IDP_HMAC_SECRET);
      return { key, alg: 'HS256' };
    } catch {
      return null;
    }
  }
  return null;
}

function createScopedD1DomainPort(
  resourceStore: D1ResourceServerStore,
  swalUserId: string,
): BiohumanDomainPort {
  const readNs = <T>(ns: string, fallback: T) =>
    resourceStore.readNamespace<T>(swalUserId, ns, fallback);
  const writeNs = (ns: string, data: unknown) =>
    resourceStore.writeNamespace(swalUserId, ns, data);

  return {
    getTrainingProfile: () => readNs('profile', {}),
    searchCatalogue: (q, m, e) =>
      search(q, m, e).map((x: any) => ({
        id: x.id ?? `wg:${x.slug}`,
        slug: x.slug,
        name: x.name,
        name_es: x.name_es,
        muscleGroup: x.muscleGroup,
        equipment: x.equipment,
        exerciseType: x.exerciseType,
      })),
    hasCatalogueRef: (ref) => Boolean(exByRef(ref)),
    listCustomExercises: () => readNs<AgentCustomExercise[]>('customExercises', []),
    async upsertCustomExercise(ex) {
      const list = await readNs<AgentCustomExercise[]>('customExercises', []);
      const idx = list.findIndex((c) => c.slug === ex.slug);
      if (idx === -1) list.push(ex);
      else list[idx] = ex;
      await writeNs('customExercises', list);
    },
    async deleteCustomExercise(slug) {
      const list = (await readNs<AgentCustomExercise[]>('customExercises', [])).filter((c) => c.slug !== slug);
      await writeNs('customExercises', list);
    },
    listRoutines: () => readNs<AgentRoutineV2[]>('routines', []),
    async getRoutine(id) {
      return (await readNs<AgentRoutineV2[]>('routines', [])).find((r) => r.id === id);
    },
    async upsertRoutine(routine) {
      const list = await readNs<AgentRoutineV2[]>('routines', []);
      const idx = list.findIndex((r) => r.id === routine.id);
      if (idx === -1) list.push(routine);
      else list[idx] = routine;
      await writeNs('routines', list);
    },
    async deleteRoutine(id) {
      const list = (await readNs<AgentRoutineV2[]>('routines', [])).filter((r) => r.id !== id);
      await writeNs('routines', list);
    },
    getActiveProgram: () => readNs<AgentProgram | undefined>('program', undefined),
    saveProgram: (p) => writeNs('program', p),
    deleteProgram: () => writeNs('program', null),
    getHistorySummary: (days = 28) =>
      readNs('historySummary', {
        periodDays: days,
        totalSessions: 0,
        totalSets: 0,
        totalVolumeKg: 0,
        recent: [],
      }),
  };
}

export default {
  async fetch(request: Request, env: McpWorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const authorizationServerUrl = env.SWAL_IDP_URL ?? 'https://id.swal.network';
    const resourceUrl = env.MCP_RESOURCE_URL ?? `${url.protocol}//${url.host}/mcp`;

    if (request.method === 'GET' && url.pathname === '/.well-known/oauth-protected-resource') {
      return jsonResponse({
        resource: resourceUrl,
        authorization_servers: [authorizationServerUrl.replace(/\/+$/, '')],
        bearer_methods_supported: ['header'],
        scopes_supported: [...BIOHUMAN_MCP_SCOPES],
      });
    }

    const introspectKey = env.SWAL_INTROSPECT_KEY?.trim();
    if (!introspectKey) {
      return jsonResponse(
        { configured: false, error: 'SWAL_INTROSPECT_KEY (IdP revocation introspection secret) is not configured.' },
        503,
      );
    }

    if (!env.MCP_DB) {
      return jsonResponse({ configured: false, error: 'MCP_DB binding is not provisioned yet.' }, 503);
    }

    const verifier = await resolveVerifyKey(env);
    if (!verifier) {
      return jsonResponse(
        {
          configured: false,
          error: 'SWAL IdP verification key (SWAL_IDP_PUBLIC_JWK or SWAL_IDP_HMAC_SECRET) is not configured.',
        },
        503,
      );
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({
        ok: true,
        service: 'biohuman-mcp',
        mode: 'federated-resource-server',
        idp: authorizationServerUrl,
        configured: true,
      });
    }

    const rateLimiter = new D1RateLimiter(env.MCP_DB);
    const resourceStore = new D1ResourceServerStore(env.MCP_DB);
    const server = new FederatedMcpResourceServer<BiohumanDomainPort>({
      serverName: 'biohuman-mcp',
      serverVersion: '1.0.0',
      authorizationServerUrl,
      resourceUrl,
      verifyKey: verifier.key,
      alg: verifier.alg,
      scopesSupported: BIOHUMAN_MCP_SCOPES,
      rateLimiter,
      auditSink: resourceStore,
      isRevoked: createRemoteIntrospectionChecker({ idpBaseUrl: authorizationServerUrl, introspectKey }),
      resolveDomainContext: async (claims) => ({
        registry: createBiohumanRegistry(new MemoryAgentStorage()),
        ctx: createScopedD1DomainPort(resourceStore, claims.sub),
      }),
    });

    if (request.method === 'POST' && url.pathname === '/mcp') {
      const authHeader = request.headers.get('authorization') ?? '';
      const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : null;
      const rpc = (await request.json().catch(() => null)) as JsonRpcRequest | null;
      if (!rpc || rpc.jsonrpc !== '2.0' || typeof rpc.method !== 'string') {
        return jsonResponse(
          { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' } },
          400,
        );
      }
      const result = await server.handleRpc(bearer, rpc);
      const headers: Record<string, string> = {};
      if (result.wwwAuthenticate) {
        headers['www-authenticate'] = result.wwwAuthenticate;
      }
      return jsonResponse(result.body, result.httpStatus, headers);
    }

    return jsonResponse({ error: 'not_found' }, 404);
  },
};
