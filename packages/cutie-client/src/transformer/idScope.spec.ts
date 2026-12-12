import { describe, expect, it } from 'vitest';
import { createIdScope } from './idScope.js';

describe('createIdScope', () => {
  it('gives the same id for the same parts', () => {
    const ids = createIdScope('t');
    expect(ids.id('choice', 'R1', 'A')).toBe(ids.id('choice', 'R1', 'A'));
  });

  it('never gives the same id for different parts, even when joining them with "-" would', () => {
    const ids = createIdScope('t');
    expect(ids.id('choice', 'A', 'B-C')).not.toBe(ids.id('choice', 'A-B', 'C'));
    expect(ids.id('choice', 'A', 'B')).not.toBe(ids.id('choice', 'A', 'B', 'text'));
  });

  it('never repeats a next() id within a scope', () => {
    const ids = createIdScope('t');
    const made = Array.from({ length: 5 }, () => ids.next('ctx'));
    expect(new Set(made).size).toBe(5);
  });

  it('gives each new scope a prefix of its own', () => {
    const first = createIdScope();
    const second = createIdScope();
    expect(first.id('prompt', 'R1')).not.toBe(second.id('prompt', 'R1'));
    expect(first.next('ctx')).not.toBe(second.next('ctx'));
  });
});
