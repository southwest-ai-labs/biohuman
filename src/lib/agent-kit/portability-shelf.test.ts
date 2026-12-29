import { describe, expect, it } from 'vitest';
import {
  ActionRegistry,
  CapabilityRouter,
  MemoryAgentStorage,
  MemoryMcpAuthStore,
  MemoryRateLimiter,
  PortableMcpServer,
  generatePkcePair,
} from './index';

interface ShelfBook {
  id: string;
  title: string;
  author: string;
  status: 'reading' | 'done' | 'queued';
}

interface ShelfDomainCtx {
  books: Map<string, ShelfBook>;
}

function createShelfRegistry() {
  const registry = new ActionRegistry<ShelfDomainCtx>('shelf', new MemoryAgentStorage());

  registry.register<{ query?: string }, ShelfBook[]>({
    id: 'shelf.books.search',
    mcpName: 'shelf_books_search',
    version: '1.0.0',
    title: 'Buscar libros en Shelf',
    description: 'Busca libros y notas locales de la biblioteca Shelf.',
    risk: 'read',
    requiredScopes: ['shelf:books:read'],
    reversible: false,
    requiresHumanApprovalByDefault: false,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: { query: { type: 'string', maxLength: 80 } },
    },
    validate(raw) {
      const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      return { ok: true, value: { query: typeof o.query === 'string' ? o.query : undefined } };
    },
    execute(input, ctx) {
      const all = Array.from(ctx.books.values());
      const q = input.query?.toLowerCase();
      const hits = q
        ? all.filter((b) => `${b.title} ${b.author}`.toLowerCase().includes(q))
        : all;
      return { output: hits, entityIds: hits.map((b) => b.id), summary: `Found ${hits.length} books` };
    },
  });

  registry.register<ShelfBook, { id: string }>({
    id: 'shelf.book.upsert',
    mcpName: 'shelf_book_upsert',
    version: '1.0.0',
    title: 'Guardar libro en Shelf',
    description: 'Añade o actualiza un libro en el estante personal con Undo.',
    risk: 'write',
    requiredScopes: ['shelf:books:write'],
    reversible: true,
    requiresHumanApprovalByDefault: true,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'title', 'author', 'status'],
      properties: {
        id: { type: 'string', minLength: 1 },
        title: { type: 'string', minLength: 1 },
        author: { type: 'string', minLength: 1 },
        status: { type: 'string', enum: ['reading', 'done', 'queued'] },
      },
    },
    validate(raw) {
      const o = raw as Record<string, unknown>;
      if (!o || typeof o.id !== 'string' || typeof o.title !== 'string' || typeof o.author !== 'string') {
        return { ok: false, issues: [{ path: '$', code: 'INVALID_BOOK', message: 'Invalid book fields' }] };
      }
      const st = o.status;
      if (st !== 'reading' && st !== 'done' && st !== 'queued') {
        return { ok: false, issues: [{ path: 'status', code: 'INVALID_ENUM', message: 'Invalid status' }] };
      }
      return { ok: true, value: { id: o.id, title: o.title, author: o.author, status: st } };
    },
    preview(input) {
      return {
        title: `Añadir "${input.title}"`,
        summary: `${input.author} (${input.status})`,
        hasCollisions: false,
        warnings: [],
        items: [{ op: 'add', entityType: 'book', entityId: input.id, label: input.title, summary: input.author }],
      };
    },
    execute(input, ctx) {
      const prev = ctx.books.get(input.id);
      ctx.books.set(input.id, input);
      return { output: { id: input.id }, entityIds: [input.id], summary: `Saved ${input.title}`, undoPayload: { id: input.id, prev } };
    },
    undo(payload, ctx) {
      const { id, prev } = payload as { id: string; prev?: ShelfBook };
      if (prev) ctx.books.set(id, prev);
      else ctx.books.delete(id);
    },
  });

  return registry;
}

describe('FEAT-050: @swal/agent-kit multi-app portability proof (Shelf consumer)', () => {
  it('runs Shelf actions through ActionRegistry, CapabilityRouter Tier 1 and MCP OAuth 2.1 with zero domain coupling', async () => {
    const registry = createShelfRegistry();
    const shelfCtx: ShelfDomainCtx = {
      books: new Map([['b1', { id: 'b1', title: 'Designing Data-Intensive Applications', author: 'Kleppmann', status: 'reading' }]]),
    };

    // 1. Export LLM + MCP tool definitions for Shelf
    expect(registry.exportManifest().appId).toBe('shelf');
    expect(registry.exportMcpTools().map((t) => t.name)).toEqual([
      'shelf_books_search',
      'shelf_book_upsert',
    ]);

    // 2. Run CapabilityRouter in Tier 1 offline
    const router = new CapabilityRouter<ShelfDomainCtx>({
      registry,
      systemPromptBuilder: (tools) => `Shelf assistant: ${tools}`,
      deterministicHandler: async ({ invokeAction }) => {
        const res = await invokeAction('shelf.books.search', { query: 'Kleppmann' });
        if (res.status === 'ok') {
          const hits = res.output as ShelfBook[];
          return { handled: true, reply: `Encontrados: ${hits.map((h) => h.title).join(', ')}`, data: hits };
        }
        return { handled: false, reply: 'Sin resultados' };
      },
    });
    const turn = await router.runIntent({ text: 'busca kleppmann' }, shelfCtx);
    expect(turn.ok).toBe(true);
    expect(turn.reply).toContain('Designing Data-Intensive Applications');

    // 3. Expose the exact same Shelf registry through PortableMcpServer
    const authStore = new MemoryMcpAuthStore();
    const mcp = new PortableMcpServer<ShelfDomainCtx>({
      serverName: 'shelf-mcp',
      serverVersion: '0.1.0',
      issuerUrl: 'https://mcp.shelf.swal.network',
      authStore,
      rateLimiter: new MemoryRateLimiter(),
      resolveDomainContext: async () => ({ registry, ctx: shelfCtx }),
    });

    const pkce = await generatePkcePair();
    const code = await mcp.issueAuthorizationCode({
      userId: 'u-shelf',
      clientId: 'xavier',
      clientName: 'Xavier',
      redirectUri: 'http://localhost:8787/cb',
      scopes: ['shelf:books:read', 'shelf:books:write'],
      codeChallenge: pkce.codeChallenge,
      codeChallengeMethod: 'S256',
    });
    if (!code.ok) throw new Error('expected code');
    const token = await mcp.exchangeAuthorizationCode({
      code: code.code,
      clientId: 'xavier',
      redirectUri: 'http://localhost:8787/cb',
      codeVerifier: pkce.codeVerifier,
    });
    if (!token.ok) throw new Error('expected token');

    const callRes = await mcp.handleRpc(token.accessToken, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'shelf_books_search', arguments: { query: 'Data' } },
    });
    expect(callRes.httpStatus).toBe(200);
    expect(JSON.stringify(callRes.body.result)).toContain('Kleppmann');
  });
});
