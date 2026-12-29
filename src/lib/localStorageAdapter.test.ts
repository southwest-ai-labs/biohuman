import { afterEach, describe, it, expect, vi } from 'vitest';
import { ensureCloneable } from './localStorageAdapter';

describe('ensureCloneable', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('returns plain records unchanged', () => {
    const record = { id: '1', payload: { a: 1, list: [1, 2] } };
    expect(ensureCloneable(record)).toBe(record);
  });

  it('turns a $state-like Proxy into a plain copy instead of a DataCloneError', () => {
    const routine = new Proxy({ name: 'Full body', exercises: [{ sets: 3, reps: 10 }] }, {});
    const record = { id: 'local', payload: [routine] };
    expect(() => structuredClone(record)).toThrow();
    const safe = ensureCloneable(record);
    expect(() => structuredClone(safe)).not.toThrow();
    expect(safe.payload).toEqual([{ name: 'Full body', exercises: [{ sets: 3, reps: 10 }] }]);
  });

  it('recognizes DataCloneError by name even when the runtime error is not an Error instance', () => {
    vi.stubGlobal('structuredClone', () => { throw { name: 'DataCloneError' }; });
    const safe = ensureCloneable({ id: 'local', payload: { value: 1 } });
    expect(safe).toEqual({ id: 'local', payload: { value: 1 } });
    expect(safe).not.toBeNull();
  });
});
