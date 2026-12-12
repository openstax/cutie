import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { conditionHolds, evaluateExpression, type SubEvaluate } from './index.js';

const QTI_NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const subEvaluate: SubEvaluate = (element, itemDoc, variables) =>
  evaluateExpression(element, itemDoc, variables, subEvaluate);

/**
 * Evaluates an expression with N bound to the given value and X to 1 and
 * C to a one-member container
 */
function evaluate(expressionXml: string, nullValue: unknown): unknown {
  const doc = new DOMParser().parseFromString(
    `<qti-assessment-item xmlns="${QTI_NS}">${expressionXml}</qti-assessment-item>`,
    'text/xml'
  );
  const element = doc.documentElement.getElementsByTagName('*')[0];
  return subEvaluate(element, doc, { N: nullValue, X: 1, C: ['a'], T: true, F: false });
}

const N = '<qti-variable identifier="N"/>';
const X = '<qti-variable identifier="X"/>';
const C = '<qti-variable identifier="C"/>';
const T = '<qti-variable identifier="T"/>';
const F = '<qti-variable identifier="F"/>';

// QTI 3 Information Model §2.2.2: empty strings and empty containers are NULL
const nullValues: [string, unknown][] = [['null', null], ['empty string', ''], ['empty container', []]];

describe('operators that give NULL for a NULL operand', () => {
  const binary = [
    'qti-subtract', 'qti-divide', 'qti-integer-divide', 'qti-integer-modulus', 'qti-power',
    'qti-lt', 'qti-gt', 'qti-lte', 'qti-gte',
  ];
  const unary = ['qti-truncate', 'qti-round', 'qti-integer-to-float', 'qti-not'];

  describe.each(nullValues)('NULL as %s', (_label, nullValue) => {
    test.each(binary)('<%s> with a NULL first or second operand', (name) => {
      expect(evaluate(`<${name}>${N}${X}</${name}>`, nullValue)).toBeNull();
      expect(evaluate(`<${name}>${X}${N}</${name}>`, nullValue)).toBeNull();
    });

    test.each(unary)('<%s>', (name) => {
      expect(evaluate(`<${name}>${N}</${name}>`, nullValue)).toBeNull();
    });

    test('<qti-random> of a NULL container', () => {
      expect(evaluate(`<qti-random>${N}</qti-random>`, nullValue)).toBeNull();
    });

    test('<qti-index> of a NULL container', () => {
      expect(evaluate(`<qti-index n="1">${N}</qti-index>`, nullValue)).toBeNull();
    });

    test('<qti-container-size> of NULL is 0', () => {
      expect(evaluate(`<qti-container-size>${N}</qti-container-size>`, nullValue)).toBe(0);
    });
  });

  // An empty container keeps its result of false for now
  test.each(nullValues.slice(0, 2))('<qti-member> and <qti-contains> with a NULL (%s) container', (_label, nullValue) => {
    expect(evaluate(`<qti-member>${X}${N}</qti-member>`, nullValue)).toBeNull();
    expect(evaluate(`<qti-contains>${N}${X}</qti-contains>`, nullValue)).toBeNull();
  });

  test('operands that are neither NULL nor numbers still fail', () => {
    expect(() => evaluate(`<qti-lt>${C}${X}</qti-lt>`, null)).toThrow('Expected number values in <qti-lt>');
    expect(() => evaluate(`<qti-member>${X}${X}</qti-member>`, null)).toThrow('Expected array value');
  });

  test('a wrong number of operands still fails', () => {
    expect(() => evaluate(`<qti-lt>${X}</qti-lt>`, null)).toThrow('<qti-lt> requires exactly 2 operands');
    expect(() => evaluate(`<qti-not>${T}${T}</qti-not>`, null)).toThrow('<qti-not> requires exactly 1 operand');
  });
});

describe('qti-sum and qti-product leave NULL operands out', () => {
  // A deviation: the spec gives NULL (suggested_spec_corrections.md §4)
  test.each(nullValues)('NULL as %s', (_label, nullValue) => {
    expect(evaluate(`<qti-sum>${N}${X}${X}</qti-sum>`, nullValue)).toBe(2);
    expect(evaluate(`<qti-product>${N}${X}</qti-product>`, nullValue)).toBe(1);
  });
});

test('<qti-index> of an empty record is NULL', () => {
  expect(evaluate(`<qti-index n="1">${N}</qti-index>`, {})).toBeNull();
});

describe('three-valued qti-and / qti-or', () => {
  const cases: [string, string, boolean | null][] = [
    ['qti-and', F, false],
    ['qti-and', T, null],
    ['qti-or', T, true],
    ['qti-or', F, null],
  ];

  test.each(cases)('<%s> of NULL and %s is %s, in either order', (name, other, expected) => {
    expect(evaluate(`<${name}>${N}${other}</${name}>`, null)).toBe(expected);
    expect(evaluate(`<${name}>${other}${N}</${name}>`, null)).toBe(expected);
  });

  test('without NULL operands', () => {
    expect(evaluate(`<qti-and>${T}${T}</qti-and>`, null)).toBe(true);
    expect(evaluate(`<qti-or>${F}${F}</qti-or>`, null)).toBe(false);
  });
});

describe('conditionHolds', () => {
  test('only true holds; NULL counts as false', () => {
    expect(conditionHolds(true, 'qti-response-if')).toBe(true);
    expect(conditionHolds(false, 'qti-response-if')).toBe(false);
    expect(conditionHolds(null, 'qti-response-if')).toBe(false);
    expect(conditionHolds(undefined, 'qti-response-if')).toBe(false);
  });

  test('any other value fails', () => {
    expect(() => conditionHolds(1, 'qti-response-if'))
      .toThrow('Expected boolean value in <qti-response-if> condition, got number');
  });
});
