import { describe, expect, it } from 'vitest';
import type { XmlNode } from '../../types.js';
import { choiceCardinality, withChoiceCardinality } from './cardinality.js';

describe('choiceCardinality', () => {
  it.each([
    ['1', 0, 'single'],
    ['1', 1, 'single'],
    ['1', 2, 'multiple'],
    ['0', 0, 'multiple'],
    ['3', 1, 'multiple'],
  ] as const)('max-choices %s with %i correct values is %s', (maxChoices, correctCount, expected) => {
    expect(choiceCardinality(maxChoices, correctCount)).toBe(expected);
  });
});

describe('withChoiceCardinality', () => {
  const decl = (cardinality: string, correct: string[]): XmlNode => ({
    tagName: 'qti-response-declaration',
    attributes: { identifier: 'RESPONSE', cardinality, 'base-type': 'identifier' },
    children: [{
      tagName: 'qti-correct-response',
      attributes: {},
      children: correct.map(v => ({ tagName: 'qti-value', attributes: {}, children: [v] })),
    }],
  });

  it.each([
    ['1', 'multiple', ['A'], 'single'],
    ['1', 'single', ['A', 'B'], 'multiple'],
    ['3', 'single', ['A'], 'multiple'],
  ] as const)('max-choices %s, saved %s with %j, writes %s', (maxChoices, saved, correct, expected) => {
    const result = withChoiceCardinality(decl(saved, [...correct]), maxChoices);
    expect(result.attributes.cardinality).toBe(expected);
    expect(result.children).toEqual(decl(saved, [...correct]).children);
  });
});
