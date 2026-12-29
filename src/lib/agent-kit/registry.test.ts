import { describe, expect, it } from 'vitest';
import {
  ActionRegistry,
  MemoryAgentStorage,
  assertSafeJsonTree,
  scanRawJsonForForbiddenKeys,
} from './index';

interface FakeCtx {
  items: Map<string, string>;
}

function makeRegistry() {
  const storage = new MemoryAgentStorage();
  const reg = new ActionRegistry<FakeCtx>('test-app', storage);

  reg.register<{ id: string; value: string }, { saved: string }>({
    id: 'demo.item.set',
    mcpName: 'demo_item_set',
    version: '1.0.0',
    title: 'Set demo item',
    description: 'Sets a value for a demo key with undo support.',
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
      if (!raw || typeof raw !== 'object') {
        return { ok: false, issues: [{ path: '$', code: 'TYPE', message: 'Expected object' }] };
      }
      const obj = raw as Record<string, unknown>;
      if (typeof obj.id !== 'string' || typeof obj.value !== 'string') {
        return { ok: false, issues: [{ path: '$', code: 'FIELDS', message: 'id and value must be strings' }] };
      }
      return { ok: true, value: { id: obj.id, value: obj.value } };
    },
    preview(input, ctx) {
      const existed = ctx.items.has(input.id);
      return {
        title: 'Update demo item',
        summary: `${existed ? 'Update' : 'Add'} ${input.id}`,
        hasCollisions: existed,
        warnings: [],
        items: [
          {
            op: existed ? 'update' : 'add',
            entityType: 'item',
            entityId: input.id,
            label: input.id,
            summary: `value -> ${input.value}`,
          },
        ],
      };
    },
    execute(input, ctx) {
      const prev = ctx.items.get(input.id);
      ctx.items.set(input.id, input.value);
      return {
        output: { saved: input.value },
        entityIds: [input.id],
        summary: `Set ${input.id}=${input.value}`,
        beforeSnapshot: prev ?? null,
        afterSnapshot: input.value,
        undoPayload: { id: input.id, prev },
      };
    },
    undo(payload, ctx) {
      const { id, prev } = payload as { id: string; prev?: string };
      if (prev === undefined) {
        ctx.items.delete(id);
      } else {
        ctx.items.set(id, prev);
      }
    },
  });

  return reg;
}

describe('@swal/agent-kit ActionRegistry & Proposal lifecycle', () => {
  it('enqueues proposal by default for non-UI callers, approves, audits and reverts cleanly', async () => {
    const reg = makeRegistry();
    const ctx: FakeCtx = { items: new Map([['k1', 'old']]) };

    const proposed = await reg.invoke(
      'demo.item.set',
      { id: 'k1', value: 'new' },
      ctx,
      { origin: 'mcp', actor: 'claude', idempotencyKey: 'idem-1' },
    );
    expect(proposed.status).toBe('proposed');
    expect(ctx.items.get('k1')).toBe('old');

    if (proposed.status !== 'proposed') throw new Error('expected proposed');

    // Idempotent replay does not create duplicate proposal
    const replay = await reg.invoke(
      'demo_item_set',
      { id: 'k1', value: 'new' },
      ctx,
      { origin: 'mcp', actor: 'claude', idempotencyKey: 'idem-1' },
    );
    expect(replay.status).toBe('proposed');
    expect((await reg.listProposals('pending')).length).toBe(1);

    // Approve applies mutation and produces UndoReceipt
    const approved = await reg.approveProposal(proposed.proposal.id, ctx, 'user');
    expect(approved.status).toBe('ok');
    expect(ctx.items.get('k1')).toBe('new');

    // Undo restores previous state
    const undone = await reg.undoLast(ctx, 'user');
    expect(undone.ok).toBe(true);
    expect(ctx.items.get('k1')).toBe('old');

    const audit = await reg.listAudit(10);
    expect(audit.map((a) => a.status)).toEqual(['reverted', 'ok', 'proposed']);
  });

  it('rejects medical fields and prototype pollution keys', async () => {
    const reg = makeRegistry();
    const ctx: FakeCtx = { items: new Map() };

    const medRes = await reg.invoke(
      'demo.item.set',
      { id: 'k1', value: 'v', diagnosis: 'secret' },
      ctx,
      { origin: 'json-import', actor: 'gemini' },
    );
    expect(medRes.status).toBe('invalid');
    if (medRes.status === 'invalid') {
      expect(medRes.issues[0].code).toBe('FORBIDDEN_MEDICAL_FIELD');
    }

    const rawProto = scanRawJsonForForbiddenKeys('{"__proto__":{"polluted":true}}');
    expect(rawProto.some((i) => i.code === 'FORBIDDEN_PROTO_KEY')).toBe(true);

    const deep = assertSafeJsonTree({ a: { b: { c: { d: 1 } } } }, { maxDepth: 2 });
    expect(deep.some((i) => i.code === 'MAX_DEPTH_EXCEEDED')).toBe(true);
  });

  it('exports consistent Manifest, MCP tools and LLM tool definitions', () => {
    const reg = makeRegistry();
    const manifest = reg.exportManifest();
    const mcp = reg.exportMcpTools();
    const llm = reg.exportLlmToolDefinitions();

    expect(manifest.kitVersion).toBe('1.0.0');
    expect(manifest.actions).toHaveLength(1);
    expect(mcp[0].name).toBe('demo_item_set');
    expect(llm[0].function.name).toBe('demo_item_set');
  });
});
