/* spell-checker: ignore ABBC ABDC */
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { evaluateExpression, type SubEvaluate } from './index.js';

const QTI_NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const subEvaluate: SubEvaluate = (element, itemDoc, variables) =>
  evaluateExpression(element, itemDoc, variables, subEvaluate);

/** Evaluates a qti-contains in an item with the given declarations */
function evaluateInItem(declarationsXml: string, expressionXml: string, variables: Record<string, unknown>): unknown {
  const doc = new DOMParser().parseFromString(
    `<qti-assessment-item xmlns="${QTI_NS}">${declarationsXml}${expressionXml}</qti-assessment-item>`,
    'text/xml'
  );
  return subEvaluate(doc.getElementsByTagName('qti-contains')[0], doc, variables);
}

/** Evaluates a qti-contains whose variables, if any, are undeclared */
function evaluateWith(expressionXml: string, variables: Record<string, unknown> = {}): unknown {
  return evaluateInItem('', expressionXml, variables);
}

const contains = (first: string, second: string) => `<qti-contains>${first}${second}</qti-contains>`;
const variable = (identifier: string) => `<qti-variable identifier="${identifier}"/>`;
const values = (members: string) =>
  [...members].map((member) => `<qti-base-value base-type="identifier">${member}</qti-base-value>`).join('');
const multiple = (members: string) => `<qti-multiple>${values(members)}</qti-multiple>`;
const ordered = (members: string) => `<qti-ordered>${values(members)}</qti-ordered>`;
const declare = (kind: 'response' | 'outcome' | 'template', identifier: string, cardinality: string) =>
  `<qti-${kind}-declaration identifier="${identifier}" cardinality="${cardinality}" base-type="identifier"/>`;

// QTI 3 Information Model §2.11.3.17
describe('qti-contains', () => {
  test.each([
    ['ABC', 'CA', true],
    ['ABBC', 'BB', true],
    ['ABC', 'ABC', true],
    ['ABC', 'BB', false],
    ['ABC', 'D', false],
    ['AB', 'ABC', false],
  ])('multiple %s contains %s: %s', (first, second, expected) => {
    expect(evaluateWith(contains(multiple(first), multiple(second)))).toBe(expected);
  });

  test.each([
    ['ABC', 'BC', true],
    ['ABC', 'ABC', true],
    ['ABAB', 'BA', true],
    ['ABC', 'CA', false],
    ['ABC', 'AC', false],
    ['AB', 'ABC', false],
  ])('ordered %s contains %s: %s', (first, second, expected) => {
    expect(evaluateWith(contains(ordered(first), ordered(second)))).toBe(expected);
  });

  describe('cardinality of variables', () => {
    test.each([
      ['ordered', ['B', 'C'], true],
      ['ordered', ['C', 'A'], false],
      ['multiple', ['C', 'A'], true],
    ])('template variables declared %s: A,B,C contains %s: %s', (cardinality, second, expected) => {
      const declarations = declare('template', 'OV', cardinality) + declare('template', 'OW', cardinality);
      expect(evaluateInItem(declarations, contains(variable('OV'), variable('OW')), { OV: ['A', 'B', 'C'], OW: second }))
        .toBe(expected);
    });

    test.each([
      [['B', 'C'], true],
      [['C', 'A'], false],
    ])('a response variable declared ordered: A,B,C contains %s: %s', (second, expected) => {
      const declarations = declare('response', 'RESPONSE', 'ordered');
      const variables = { RESPONSE: ['A', 'B', 'C'], X: second };
      expect(evaluateInItem(declarations, contains(variable('RESPONSE'), variable('X')), variables)).toBe(expected);
    });

    test('an outcome variable declared multiple does not go with an ordered container', () => {
      const declarations = declare('outcome', 'O', 'multiple');
      expect(() => evaluateInItem(declarations, contains(variable('O'), ordered('BC')), { O: ['A', 'B', 'C'] }))
        .toThrow('<qti-contains> requires sub-expressions of the same cardinality, got multiple and ordered');
    });

    test('undeclared variables are compared as multiple', () => {
      expect(evaluateWith(contains(variable('X'), variable('Y')), { X: ['A', 'B', 'C'], Y: ['C', 'A'] })).toBe(true);
    });
  });

  test.each([
    [['B', 'C'], true],
    [['C', 'A'], false],
  ])('qti-repeat gives an ordered container: A,B,C contains %s: %s', (second, expected) => {
    const repeat = `<qti-repeat number-repeats="1">${values('ABC')}</qti-repeat>`;
    expect(evaluateWith(contains(repeat, variable('X')), { X: second })).toBe(expected);
  });

  test.each([
    [ordered('ABDC'), false],
    [multiple('ABDC'), true],
  ])('qti-delete has the cardinality of its container', (container, expected) => {
    const deleted = `<qti-delete>${values('D')}${container}</qti-delete>`;
    expect(evaluateWith(contains(deleted, variable('X')), { X: ['C', 'A'] })).toBe(expected);
  });

  test('a multiple and an ordered container are rejected', () => {
    expect(() => evaluateWith(contains(multiple('ABC'), ordered('BC')))).toThrow('same cardinality');
  });

  test('a single value is rejected', () => {
    expect(() => evaluateWith(contains(multiple('ABC'), values('A')))).toThrow('Expected container values');
  });
});
