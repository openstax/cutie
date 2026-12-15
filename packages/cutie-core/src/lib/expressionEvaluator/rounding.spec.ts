import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { type RoundingMode, roundToFigures } from './rounding.js';
import { evaluateExpression, type SubEvaluate } from './index.js';

const QTI_NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const subEvaluate: SubEvaluate = (element, itemDoc, variables) =>
  evaluateExpression(element, itemDoc, variables, subEvaluate);

function evaluate(expressionXml: string, variables: Record<string, unknown> = {}): unknown {
  const doc = new DOMParser().parseFromString(
    `<qti-assessment-item xmlns="${QTI_NS}">${expressionXml}</qti-assessment-item>`,
    'text/xml'
  );
  const element = doc.documentElement.getElementsByTagName('*')[0];
  return subEvaluate(element, doc, variables);
}

const V = '<qti-variable identifier="V"/>';

/** A qti-round-to of the variable V, with the given attributes */
function roundTo(attributes: string, variables: Record<string, unknown>): unknown {
  return evaluate(`<qti-round-to ${attributes}>${V}</qti-round-to>`, variables);
}

// QTI 3 Information Model §2.11.3.43: when the (n+1)th digit is 5 or more the
// nth digit goes up by 1, on decimal digits
describe('roundToFigures', () => {
  const cases: [number, RoundingMode, number, number][] = [
    // The EqualRounded figures example (Table 5.47.2); toPrecision gives 3.17
    [3.175, 'significantFigures', 3, 3.18],
    [1.68572, 'decimalPlaces', 2, 1.69],
    // toFixed gives 1.00
    [1.005, 'decimalPlaces', 2, 1.01],
    [0.70710678, 'significantFigures', 5, 0.70711],
    [-2.5, 'decimalPlaces', 0, -3],
    [0.000123456, 'significantFigures', 3, 0.000123],
    // a carry into a new leading digit
    [999.96, 'decimalPlaces', 1, 1000],
    [1234, 'significantFigures', 2, 1200],
    [0.006, 'decimalPlaces', 2, 0.01],
    [0.004, 'decimalPlaces', 2, 0],
    [5, 'decimalPlaces', 3, 5],
  ];

  test.each(cases)('%d to %s %i is %d', (value, mode, figures, expected) => {
    expect(roundToFigures(value, mode, figures)).toBe(expected);
  });

  test('-0 is normalized to 0', () => {
    expect(Object.is(roundToFigures(-0.004, 'decimalPlaces', 2), 0)).toBe(true);
    expect(Object.is(roundToFigures(-0, 'significantFigures', 2), 0)).toBe(true);
  });

  test('a value that is not finite comes back unchanged', () => {
    expect(roundToFigures(Infinity, 'significantFigures', 3)).toBe(Infinity);
    expect(roundToFigures(-Infinity, 'decimalPlaces', 3)).toBe(-Infinity);
    expect(roundToFigures(NaN, 'decimalPlaces', 3)).toBeNaN();
  });
});

describe('qti-round-to', () => {
  test('rounds to a literal number of figures', () => {
    expect(roundTo('rounding-mode="significantFigures" figures="3"', { V: 3.175 })).toBe(3.18);
    expect(roundTo('rounding-mode="decimalPlaces" figures="2"', { V: 1.68572 })).toBe(1.69);
  });

  test('takes figures from a variable', () => {
    expect(roundTo('rounding-mode="significantFigures" figures="F"', { V: 3.175, F: 3 })).toBe(3.18);
    expect(roundTo('rounding-mode="decimalPlaces" figures="F"', { V: 1.68572, F: 0 })).toBe(2);
  });

  test.each(['+2', ' 2 '])('reads figures written %j as 2', (figures) => {
    expect(roundTo(`rounding-mode="decimalPlaces" figures="${figures}"`, { V: 1.68572 })).toBe(1.69);
  });

  test('figures written +0 is in range for decimalPlaces', () => {
    expect(roundTo('rounding-mode="decimalPlaces" figures="+0"', { V: 1.68572 })).toBe(2);
  });

  test('figures written +0 is out of range for significantFigures', () => {
    expect(roundTo('rounding-mode="significantFigures" figures="+0"', { V: 1.68572 })).toBeNull();
  });

  test('NaN is NULL', () => {
    expect(roundTo('rounding-mode="decimalPlaces" figures="2"', { V: NaN })).toBeNull();
  });

  test('INF and -INF pass through', () => {
    expect(roundTo('rounding-mode="decimalPlaces" figures="2"', { V: Infinity })).toBe(Infinity);
    expect(roundTo('rounding-mode="significantFigures" figures="2"', { V: -Infinity })).toBe(-Infinity);
  });

  test('figures bound to NULL, unbound, or not an integer is NULL', () => {
    expect(roundTo('rounding-mode="decimalPlaces" figures="F"', { V: 1.5, F: null })).toBeNull();
    expect(roundTo('rounding-mode="decimalPlaces" figures="F"', { V: 1.5 })).toBeNull();
    expect(roundTo('rounding-mode="decimalPlaces" figures="F"', { V: 1.5, F: 2.5 })).toBeNull();
  });

  test('figures out of range for the mode is NULL', () => {
    expect(roundTo('rounding-mode="significantFigures" figures="0"', { V: 1.5 })).toBeNull();
    expect(roundTo('rounding-mode="decimalPlaces" figures="-1"', { V: 1.5 })).toBeNull();
  });

  // Each has a NULL operand, so the NULL result can't hide the error
  describe('a malformed element throws, even with a NULL operand', () => {
    const withNull = (attributes: string) => () =>
      evaluate(`<qti-round-to ${attributes}><qti-null/></qti-round-to>`);

    test('missing rounding-mode', () => {
      expect(withNull('figures="2"')).toThrow('rounding-mode');
    });

    test('invalid rounding-mode', () => {
      expect(withNull('rounding-mode="nearest" figures="2"')).toThrow('rounding-mode');
    });

    test('missing figures', () => {
      expect(withNull('rounding-mode="decimalPlaces"')).toThrow('figures');
    });
  });

  test('more or fewer than 1 operand throws', () => {
    const attributes = 'rounding-mode="decimalPlaces" figures="2"';
    expect(() => evaluate(`<qti-round-to ${attributes}></qti-round-to>`))
      .toThrow('<qti-round-to> requires exactly 1 operand');
    expect(() => evaluate(`<qti-round-to ${attributes}>${V}${V}</qti-round-to>`, { V: 1 }))
      .toThrow('<qti-round-to> requires exactly 1 operand');
  });
});
