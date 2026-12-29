import { describe, expect, it } from 'vitest';
import { filterScopedMcpPayload } from '../auth/e2ee-boundary';
import { generatePkcePair, verifyPkceS256 } from '../auth/pkce';
import { MemoryAgentStorage } from '../proposals';
import { ActionRegistry } from '../registry';
import { MemoryMcpAuthStore, MemoryRateLimiter } from './memory-store';
import { PortableMcpServer } from './server';
import type { FailClosedRateLimiter } from './types';

interface DemoCtx {
  items: Map<string, string>;
}

function makeRegistry() {
  const reg = new ActionRegistry<DemoCtx>('demo', new MemoryAgentStorage());
  reg.register<Record<string, never>, string[]>({
    id: 'demo.items.list',
    mcpName: 'demo_items_list',
    version: '1.0.0',
    title: 'List items',
    description: 'Lists items.',
    risk: 'read',
    requiredScopes: ['demo:items:read'],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    validate: () => ({ ok: true, value: {} as Record<string, never> }),
    execute(_input, ctx) {
      const list = Array.from(ctx.items.keys());
      return { output: list, entityIds: list, summary: `Listed ${list.length}` };
    },
  });

  reg.register<{ id: string; value: string }, { saved: string }>({
    id: 'demo.items.set',
    mcpName: 'demo_items_set',
    version: '1.0.0',
    title: 'Set item',
    description: 'Sets an item value.',
    risk: 'write',
    requiredScopes: ['demo:items:write'],
    reversible: true,
    requiresHumanApprovalByDefault: true,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'value'],
      properties: {
        id: { type: 'string', minLength: 1 },
        value: { type: 'string', minLength: 1 },
      },
    },
    validate(raw) {
      const o = raw as Record<string, unknown>;
      if (!o || typeof o.id !== 'string' || typeof o.value !== 'string') {
        return { ok: false, issues: [{ path: '$', code: 'FIELDS', message: 'id & value required' }] };
      }
      return { ok: true, value: { id: o.id, value: o.value } };
    },
    preview(input) {
      return {
        title: `Set ${input.id}`,
        summary: `${input.id} -> ${input.value}`,
        hasCollisions: false,
        warnings: [],
        items: [{ op: 'add', entityType: 'item', entityId: input.id, label: input.id, summary: input.value }],
      };
    },
    execute(input, ctx) {
      const prev = ctx.items.get(input.id);
      ctx.items.set(input.id, input.value);
      return {
        output: { saved: input.value },
        entityIds: [input.id],
        summary: `Set ${input.id}`,
        undoPayload: { id: input.id, prev },
      };
    },
    undo(payload, ctx) {
      const { id, prev } = payload as { id: string; prev?: string };
      if (prev === undefined) ctx.items.delete(id);
      else ctx.items.set(id, prev);
    },
  });

  return reg;
}

describe('@swal/agent-kit/mcp OAuth 2.1 PKCE, multi-connection, fail-closed rate limit & E2EE boundary', () => {
  it('verifies PKCE S256, isolates multiple simultaneous agent connections, enforces scopes, master switch and revocation', async () => {
    const authStore = new MemoryMcpAuthStore();
    const rateLimiter = new MemoryRateLimiter();
    const registry = makeRegistry();
    const domainCtx: DemoCtx = { items: new Map([['a', '1']]) };

    const server = new PortableMcpServer({
      serverName: 'demo-mcp',
      serverVersion: '1.0.0',
      issuerUrl: 'https://mcp.demo.swal.network',
      authStore,
      rateLimiter,
      resolveDomainContext: async () => ({ registry, ctx: domainCtx }),
    });

    // Connection 1: Gemini (read + propose-only write)
    const pkce1 = await generatePkcePair();
    expect(await verifyPkceS256(pkce1.codeVerifier, pkce1.codeChallenge)).toBe(true);
    expect(await verifyPkceS256('wrong-verifier-0000000000000000000000000000000000', pkce1.codeChallenge)).toBe(false);

    const code1 = await server.issueAuthorizationCode({
      userId: 'u1',
      clientId: 'gemini-web',
      clientName: 'Gemini',
      redirectUri: 'https://gemini.example/cb',
      scopes: ['demo:items:read', 'demo:items:write'],
      allowDirectWrite: false,
      codeChallenge: pkce1.codeChallenge,
      codeChallengeMethod: 'S256',
    });
    expect(code1.ok).toBe(true);
    if (!code1.ok) throw new Error('expected code1');

    const tok1 = await server.exchangeAuthorizationCode({
      code: code1.code,
      clientId: 'gemini-web',
      redirectUri: 'https://gemini.example/cb',
      codeVerifier: pkce1.codeVerifier,
      deviceLabel: 'Gemini Mobile',
    });
    expect(tok1.ok).toBe(true);
    if (!tok1.ok) throw new Error('expected tok1');

    // Replay of consumed code must fail
    const replay = await server.exchangeAuthorizationCode({
      code: code1.code,
      clientId: 'gemini-web',
      redirectUri: 'https://gemini.example/cb',
      codeVerifier: pkce1.codeVerifier,
    });
    expect(replay.ok).toBe(false);

    // Connection 2: Claude (read-only)
    const pkce2 = await generatePkcePair();
    const code2 = await server.issueAuthorizationCode({
      userId: 'u1',
      clientId: 'claude-desktop',
      clientName: 'Claude',
      redirectUri: 'https://claude.example/cb',
      scopes: ['demo:items:read'],
      allowDirectWrite: false,
      codeChallenge: pkce2.codeChallenge,
      codeChallengeMethod: 'S256',
    });
    if (!code2.ok) throw new Error('expected code2');
    const tok2 = await server.exchangeAuthorizationCode({
      code: code2.code,
      clientId: 'claude-desktop',
      redirectUri: 'https://claude.example/cb',
      codeVerifier: pkce2.codeVerifier,
      deviceLabel: 'Claude Desktop',
    });
    if (!tok2.ok) throw new Error('expected tok2');

    // Both connections coexist independently
    const listed = await authStore.listConnections('u1');
    expect(listed).toHaveLength(2);

    // Initialize negotiates supported protocol revision
    const initRes = await server.handleRpc(tok1.accessToken, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-11-25' },
    });
    expect(initRes.httpStatus).toBe(200);
    expect((initRes.body.result as { protocolVersion: string }).protocolVersion).toBe('2025-11-25');

    // Claude (read-only) cannot invoke write tool
    const denied = await server.handleRpc(tok2.accessToken, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'demo_items_set', arguments: { id: 'b', value: '2' } },
    });
    expect(denied.httpStatus).toBe(403);

    // Gemini with allowDirectWrite=false queues a Proposal instead of direct mutation
    const proposed = await server.handleRpc(tok1.accessToken, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'demo_items_set', arguments: { id: 'b', value: '2', idempotencyKey: 'k-1' } },
    });
    expect(proposed.httpStatus).toBe(200);
    expect(domainCtx.items.has('b')).toBe(false);
    expect((await registry.listProposals('pending')).length).toBe(1);

    // Master kill switch blocks BOTH connections immediately
    await authStore.setMasterEnabled('u1', false);
    const paused = await server.handleRpc(tok2.accessToken, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/list',
    });
    expect(paused.httpStatus).toBe(403);

    // Re-enable master switch and revoke ONLY Connection 1; Connection 2 keeps working
    await authStore.setMasterEnabled('u1', true);
    await authStore.revokeConnection('u1', tok1.connectionId, new Date().toISOString());

    const revokedRes = await server.handleRpc(tok1.accessToken, { jsonrpc: '2.0', id: 5, method: 'tools/list' });
    expect(revokedRes.httpStatus).toBe(401);

    const activeRes = await server.handleRpc(tok2.accessToken, { jsonrpc: '2.0', id: 6, method: 'tools/list' });
    expect(activeRes.httpStatus).toBe(200);
  });

  it('fails closed (503) when the rate limiter backend errors', async () => {
    const brokenLimiter: FailClosedRateLimiter = {
      async check() {
        throw new Error('D1 storage unreachable');
      },
    };
    const server = new PortableMcpServer({
      serverName: 'demo-mcp',
      serverVersion: '1.0.0',
      issuerUrl: 'https://mcp.demo.swal.network',
      authStore: new MemoryMcpAuthStore(),
      rateLimiter: brokenLimiter,
      resolveDomainContext: async () => ({ registry: makeRegistry(), ctx: { items: new Map() } }),
    });

    const pkce = await generatePkcePair();
    const res = await server.issueAuthorizationCode({
      userId: 'u1',
      clientId: 'c1',
      clientName: 'Client',
      redirectUri: 'https://example.com/cb',
      scopes: ['demo:items:read'],
      codeChallenge: pkce.codeChallenge,
      codeChallengeMethod: 'S256',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(503);
  });

  it('enforces ADR-003 E2EE vs Scoped MCP Cloud boundary sanitization', () => {
    const raw = {
      routines: [{ id: 'r1', name: 'Espalda', injuries: ['should-strip'] }],
      program: { id: 'p1', name: '4 sem' },
      stravaTokens: { access: 'secret' },
      privateNotes: 'texto personal',
      email: 'user@example.com',
    };

    const strict = filterScopedMcpPayload(raw, 'strict-e2ee', ['routines', 'program']);
    expect(strict.allowedKeys).toEqual([]);
    expect(strict.payload).toEqual({});

    const scoped = filterScopedMcpPayload(raw, 'scoped-mcp-cloud', ['routines', 'program']);
    expect(scoped.allowedKeys).toEqual(['routines', 'program']);
    expect(scoped.strippedKeys).toContain('stravaTokens');
    expect(scoped.strippedKeys).toContain('privateNotes');
    expect(scoped.strippedKeys).toContain('email');
    expect(scoped.strippedKeys).toContain('routines[0].injuries');
  });
});
