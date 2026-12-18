import { describe, expect, it, vi } from 'vitest';
import { ItemStateImpl } from './itemState.js';

describe('ItemStateImpl.collectAll', () => {
  it('returns valid result with response data when all accessors are valid', () => {
    const state = new ItemStateImpl();
    state.registerResponse('R1', () => ({ value: { base: { string: 'A' } }, valid: true }));
    state.registerResponse('R2', () => ({ value: { list: { string: ['B', 'C'] } }, valid: true }));

    const result = state.collectAll();
    expect(result).toEqual({
      responses: { R1: { base: { string: 'A' } }, R2: { list: { string: ['B', 'C'] } } },
      valid: true,
      invalidCount: 0,
    });
  });

  it('returns invalid result with invalidCount when any accessor is invalid', () => {
    const state = new ItemStateImpl();
    state.registerResponse('R1', () => ({ value: { base: { string: 'A' } }, valid: true }));
    state.registerResponse('R2', () => ({ value: { base: null }, valid: false }));

    const result = state.collectAll();
    expect(result.valid).toBe(false);
    expect(result.invalidCount).toBe(1);
    expect(result.responses).toEqual({ R1: { base: { string: 'A' } }, R2: { base: null } });
  });

  it('counts all invalid accessors in invalidCount', () => {
    const state = new ItemStateImpl();
    state.registerResponse('R1', () => ({ value: { base: null }, valid: false }));
    state.registerResponse('R2', () => ({ value: { base: null }, valid: false }));
    state.registerResponse('R3', () => ({ value: { base: { string: 'ok' } }, valid: true }));

    const result = state.collectAll();
    expect(result.valid).toBe(false);
    expect(result.invalidCount).toBe(2);
  });

  it('always includes all responses regardless of validity', () => {
    const state = new ItemStateImpl();
    state.registerResponse('R1', () => ({ value: { base: { string: 'A' } }, valid: true }));
    state.registerResponse('R2', () => ({ value: { base: null }, valid: false }));

    const result = state.collectAll();
    expect(result.responses).toEqual({ R1: { base: { string: 'A' } }, R2: { base: null } });
  });

  it('getResponse returns value from accessor result', () => {
    const state = new ItemStateImpl();
    state.registerResponse('R1', () => ({ value: { base: { string: 'hello' } }, valid: true }));

    expect(state.getResponse('R1')).toEqual({ base: { string: 'hello' } });
  });
});

describe('ItemStateImpl response change reporting', () => {
  it('peekAll reads every value with silent accessors, ignoring validity', () => {
    const state = new ItemStateImpl();
    const accessor = vi.fn(() => ({ value: { base: { string: 'partial' } }, valid: false }));
    state.registerResponse('R1', accessor);

    expect(state.peekAll()).toEqual({ R1: { base: { string: 'partial' } } });
    expect(accessor).toHaveBeenCalledWith({ silent: true });
  });

  it('collectAll calls accessors in reporting (non-silent) mode', () => {
    const state = new ItemStateImpl();
    const accessor = vi.fn(() => ({ value: { base: { string: 'A' } }, valid: true }));
    state.registerResponse('R1', accessor);

    state.collectAll();
    expect(accessor).toHaveBeenCalledWith();
  });

  it('notifyResponseChange invokes the listener with the current values', () => {
    const onResponseChange = vi.fn();
    const state = new ItemStateImpl(undefined, { onResponseChange });
    state.registerResponse('R1', () => ({ value: { base: null }, valid: false }));
    state.registerResponse('R2', () => ({ value: { list: { string: ['B'] } }, valid: true }));

    state.notifyResponseChange();
    expect(onResponseChange).toHaveBeenCalledWith({ R1: { base: null }, R2: { list: { string: ['B'] } } });
  });

  it('notifyResponseChange is a no-op without a listener', () => {
    const state = new ItemStateImpl();
    state.registerResponse('R1', () => ({ value: { base: { string: 'A' } }, valid: true }));
    expect(() => state.notifyResponseChange()).not.toThrow();
  });

  it('setInteractionState does not report a response change', () => {
    const onResponseChange = vi.fn();
    const state = new ItemStateImpl(undefined, { onResponseChange });
    state.setInteractionState('disabled');
    expect(onResponseChange).not.toHaveBeenCalled();
  });
});
