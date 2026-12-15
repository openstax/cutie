import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { evaluateExpression, type SubEvaluate } from './index.js';

const QTI_NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const subEvaluate: SubEvaluate = (element, itemDoc, variables) =>
  evaluateExpression(element, itemDoc, variables, subEvaluate);

/** Evaluates a qti-match of two sub-expressions in an item with the given declarations */
function match(declarationsXml: string, first: string, second: string, variables: Record<string, unknown> = {}): unknown {
  const doc = new DOMParser().parseFromString(
    `<qti-assessment-item xmlns="${QTI_NS}">${declarationsXml}<qti-match>${first}${second}</qti-match></qti-assessment-item>`,
    'text/xml'
  );
  return subEvaluate(doc.getElementsByTagName('qti-match')[0], doc, variables);
}

const variable = (identifier: string) => `<qti-variable identifier="${identifier}"/>`;
const values = (members: string) =>
  [...members].map((member) => `<qti-base-value base-type="identifier">${member}</qti-base-value>`).join('');
const multiple = (members: string) => `<qti-multiple>${values(members)}</qti-multiple>`;
const ordered = (members: string) => `<qti-ordered>${values(members)}</qti-ordered>`;
const declare = (kind: 'response' | 'outcome' | 'template', identifier: string, cardinality: string) =>
  `<qti-${kind}-declaration identifier="${identifier}" cardinality="${cardinality}" base-type="identifier"/>`;

// QTI 3 Information Model §2.11.3.28
describe('qti-match', () => {
  describe('multiple containers match in any order', () => {
    test.each([
      ['response', 'template'],
      ['template', 'response'],
      ['template', 'template'],
      ['outcome', 'template'],
      ['outcome', 'response'],
    ] as const)('%s and %s variables', (firstKind, secondKind) => {
      const declarations = declare(firstKind, 'X', 'multiple') + declare(secondKind, 'Y', 'multiple');
      expect(match(declarations, variable('X'), variable('Y'), { X: ['A', 'B'], Y: ['B', 'A'] })).toBe(true);
    });

    test('repeated values count', () => {
      const declarations = declare('template', 'X', 'multiple') + declare('template', 'Y', 'multiple');
      expect(match(declarations, variable('X'), variable('Y'), { X: ['A', 'A', 'B'], Y: ['A', 'B', 'B'] })).toBe(false);
    });

    test('qti-delete of a multiple variable', () => {
      const declarations = declare('template', 'X', 'multiple') + declare('template', 'Y', 'multiple');
      const deleted = `<qti-delete>${values('C')}${variable('X')}</qti-delete>`;
      expect(match(declarations, deleted, variable('Y'), { X: ['A', 'C', 'B'], Y: ['B', 'A'] })).toBe(true);
    });
  });

  describe('ordered containers match only in the same order', () => {
    test.each([
      [['A', 'B'], true],
      [['B', 'A'], false],
    ])('variables: A,B and %s: %s', (second, expected) => {
      const declarations = declare('template', 'X', 'ordered') + declare('template', 'Y', 'ordered');
      expect(match(declarations, variable('X'), variable('Y'), { X: ['A', 'B'], Y: second })).toBe(expected);
    });

    test('qti-repeat and an ordered variable', () => {
      const repeat = `<qti-repeat number-repeats="1">${values('AB')}</qti-repeat>`;
      expect(match(declare('template', 'X', 'ordered'), repeat, variable('X'), { X: ['A', 'B'] })).toBe(true);
    });
  });

  describe('undeclared variables', () => {
    test.each([
      ['multiple', multiple('AB'), true],
      ['ordered', ordered('AB'), false],
    ])('take the cardinality of the other operand: %s', (_cardinality, container, expected) => {
      expect(match('', variable('X'), container, { X: ['B', 'A'] })).toBe(expected);
      expect(match('', container, variable('X'), { X: ['B', 'A'] })).toBe(expected);
    });

    test('are compared in order when neither cardinality is known', () => {
      expect(match('', variable('X'), variable('Y'), { X: ['A', 'B'], Y: ['B', 'A'] })).toBe(false);
    });
  });

  describe('a multiple and an ordered container are rejected', () => {
    const declarations = declare('template', 'M', 'multiple') + declare('response', 'O', 'ordered');

    test.each([
      ['variables', variable('M'), variable('O')],
      ['a multiple variable and qti-ordered', variable('M'), ordered('AB')],
      ['qti-multiple and an ordered variable', multiple('AB'), variable('O')],
    ])('%s', (_name, first, second) => {
      const variables = { M: ['A', 'B'], O: ['A', 'B'] };
      const message = /<qti-match> requires sub-expressions of the same cardinality/;
      expect(() => match(declarations, first, second, variables)).toThrow(message);
      expect(() => match(declarations, second, first, variables)).toThrow(message);
    });
  });

  describe('formula responses', () => {
    const template = '<qti-template-declaration identifier="X" cardinality="single" base-type="string"/>';
    const response = (attributes: string) =>
      `<qti-response-declaration identifier="F" cardinality="single" base-type="string" ${attributes}/>`;
    const variables = { F: 'x+1', X: '1+x' };

    test('are compared as math in either operand position', () => {
      const declarations = response('data-response-type="formula" data-comparison-mode="canonical"') + template;
      expect(match(declarations, variable('F'), variable('X'), variables)).toBe(true);
      expect(match(declarations, variable('X'), variable('F'), variables)).toBe(true);
    });

    test('other strings are compared as text', () => {
      expect(match(response('') + template, variable('F'), variable('X'), variables)).toBe(false);
    });

    describe('with several values', () => {
      const matchFormulas = (cardinality: string, F: string[], X: string[]) => match(
        `<qti-response-declaration identifier="F" cardinality="${cardinality}" base-type="string" data-response-type="formula"/>`
          + declare('template', 'X', cardinality),
        variable('F'),
        variable('X'),
        { F, X }
      );

      test('multiple ones match in any order, ordered ones only in order', () => {
        expect(matchFormulas('multiple', ['y', 'x+1'], ['1+x', 'y'])).toBe(true);
        expect(matchFormulas('ordered', ['x+1', 'y'], ['1+x', 'y'])).toBe(true);
        expect(matchFormulas('ordered', ['y', 'x+1'], ['1+x', 'y'])).toBe(false);
      });

      test.each(['multiple', 'ordered'])('a comma inside a member of a %s one is not a member boundary', (cardinality) => {
        expect(matchFormulas(cardinality, ['1,2'], ['1', '2'])).toBe(false);
      });

      test('a multiple one against an ordered container throws', () => {
        const declaration = '<qti-response-declaration identifier="F" cardinality="multiple" base-type="string" data-response-type="formula"/>';
        expect(() => match(declaration, variable('F'), ordered('x'), { F: ['x'] })).toThrow('same cardinality');
      });
    });
  });

  test('records match whatever the order of their fields', () => {
    const declarations = declare('template', 'X', 'record') + declare('template', 'Y', 'record');
    expect(match(declarations, variable('X'), variable('Y'), { X: { a: 1, b: 2 }, Y: { b: 2, a: 1 } })).toBe(true);
  });

  test('a single value does not match a container of it', () => {
    const declarations = declare('response', 'X', 'single') + declare('template', 'Y', 'multiple');
    expect(match(declarations, variable('X'), variable('Y'), { X: 'A', Y: ['A'] })).toBe(false);
  });
});
