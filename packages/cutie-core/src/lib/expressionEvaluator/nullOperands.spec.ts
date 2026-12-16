import { DOMParser } from '@xmldom/xmldom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { conditionHolds, evaluateExpression, type SubEvaluate } from './index.js';

const QTI_NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const subEvaluate: SubEvaluate = (element, itemDoc, variables) =>
  evaluateExpression(element, itemDoc, variables, subEvaluate);

/**
 * Evaluates an expression with N bound to the given value and X to 1 and
 * C to a one-member container
 */
function evaluate(expressionXml: string, nullValue: unknown): unknown {
  return evaluateWith(expressionXml, { N: nullValue, X: 1, C: ['a'], T: true, F: false });
}

function evaluateWith(expressionXml: string, variables: Record<string, unknown>): unknown {
  const doc = new DOMParser().parseFromString(
    `<qti-assessment-item xmlns="${QTI_NS}">${expressionXml}</qti-assessment-item>`,
    'text/xml'
  );
  const element = doc.documentElement.getElementsByTagName('*')[0];
  return subEvaluate(element, doc, variables);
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
    'qti-match', 'qti-equal', 'qti-substring', 'qti-string-match',
  ];
  const unary = ['qti-truncate', 'qti-round', 'qti-integer-to-float', 'qti-not', 'qti-repeat'];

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

    test('<qti-member>, <qti-contains> and <qti-delete> with a NULL value or container', () => {
      expect(evaluate(`<qti-member>${X}${N}</qti-member>`, nullValue)).toBeNull();
      expect(evaluate(`<qti-member>${N}${C}</qti-member>`, nullValue)).toBeNull();
      expect(evaluate(`<qti-contains>${N}${C}</qti-contains>`, nullValue)).toBeNull();
      expect(evaluate(`<qti-contains>${C}${N}</qti-contains>`, nullValue)).toBeNull();
      expect(evaluate(`<qti-delete>${X}${N}</qti-delete>`, nullValue)).toBeNull();
      expect(evaluate(`<qti-delete>${N}${C}</qti-delete>`, nullValue)).toBeNull();
    });

    test('<qti-pattern-match>', () => {
      expect(evaluate(`<qti-pattern-match pattern="a">${N}</qti-pattern-match>`, nullValue)).toBeNull();
    });

    test('<qti-round-to>', () => {
      expect(evaluate(`<qti-round-to rounding-mode="decimalPlaces" figures="2">${N}</qti-round-to>`, nullValue))
        .toBeNull();
    });

    test.each(['qti-gcd', 'qti-lcm'])('<%s> with a NULL operand in any position', (name) => {
      expect(evaluate(`<${name}>${N}${X}${X}</${name}>`, nullValue)).toBeNull();
      expect(evaluate(`<${name}>${X}${N}</${name}>`, nullValue)).toBeNull();
    });

    test('<qti-is-null> is true', () => {
      expect(evaluate(`<qti-is-null>${N}</qti-is-null>`, nullValue)).toBe(true);
    });
  });

  test('<qti-is-null> of a value is false', () => {
    expect(evaluate(`<qti-is-null>${X}</qti-is-null>`, null)).toBe(false);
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

describe('qti-multiple and qti-ordered leave NULL out', () => {
  describe.each(['qti-multiple', 'qti-ordered'])('<%s>', (name) => {
    test.each(nullValues)('a NULL (%s) sub-expression is left out', (_label, nullValue) => {
      expect(evaluate(`<${name}>${N}${X}</${name}>`, nullValue)).toEqual([1]);
    });

    test.each(nullValues)('all-NULL (%s) sub-expressions give NULL', (_label, nullValue) => {
      expect(evaluate(`<${name}>${N}${N}</${name}>`, nullValue)).toBeNull();
    });

    test('no sub-expressions give NULL', () => {
      expect(evaluate(`<${name}></${name}>`, null)).toBeNull();
    });
  });

  test('NULL members of a saved container are dropped when it is extended', () => {
    const appended = evaluateWith(
      '<qti-multiple><qti-variable identifier="FEEDBACK"/><qti-base-value base-type="identifier">Y</qti-base-value></qti-multiple>',
      { FEEDBACK: [null, 'X'] }
    );
    expect(appended).toEqual(['X', 'Y']);
  });
});

describe('qti-repeat', () => {
  const A = '<qti-base-value base-type="identifier">A</qti-base-value>';
  const B = '<qti-base-value base-type="identifier">B</qti-base-value>';

  test('leaves NULL sub-expressions out', () => {
    expect(evaluate(`<qti-repeat number-repeats="2">${A}${N}</qti-repeat>`, null)).toEqual(['A', 'A']);
  });

  test('repeats the members of an ordered sub-expression in order', () => {
    expect(evaluate(`<qti-repeat number-repeats="2"><qti-ordered>${A}${B}</qti-ordered></qti-repeat>`, null))
      .toEqual(['A', 'B', 'A', 'B']);
  });

  test.each(nullValues)('all-NULL (%s) sub-expressions give NULL', (_label, nullValue) => {
    expect(evaluate(`<qti-repeat number-repeats="2">${N}${N}</qti-repeat>`, nullValue)).toBeNull();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('evaluates its sub-expressions again on each repeat', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.5).mockReturnValueOnce(0.99);
    expect(evaluate('<qti-repeat number-repeats="3"><qti-random-integer min="1" max="10"/></qti-repeat>', null))
      .toEqual([1, 6, 10]);
  });
});

describe('qti-integer-modulus', () => {
  const modulus = (x: number, y: number) => evaluate(
    `<qti-integer-modulus><qti-base-value base-type="integer">${x}</qti-base-value><qti-base-value base-type="integer">${y}</qti-base-value></qti-integer-modulus>`,
    null
  );

  // QTI 3 Information Model §2.11.3.25: x - z*y, z being qti-integer-divide's result (rounded down)
  test.each([[7, 2, 1], [-7, 2, 1], [7, -2, -1], [-7, -2, -1], [6, 3, 0]])('%i mod %i is %i', (x, y, expected) => {
    expect(modulus(x, y)).toBe(expected);
  });
});

describe('arithmetic results outside float, and NaN, are NULL', () => {
  const A = '<qti-variable identifier="A"/>';
  const B = '<qti-variable identifier="B"/>';
  const binary = (name: string, a: number, b: number) => evaluateWith(`<${name}>${A}${B}</${name}>`, { A: a, B: b });

  // QTI 3 Information Model §2.11.3.19
  describe('qti-divide', () => {
    test.each([[1, 0], [0, 0], [1, -0]])('%d / %d is NULL', (a, b) => {
      expect(binary('qti-divide', a, b)).toBeNull();
    });

    test('an overflowing result is NULL', () => {
      expect(binary('qti-divide', 1e308, 1e-10)).toBeNull();
    });

    test('an infinite result is NULL', () => {
      expect(binary('qti-divide', Infinity, 2)).toBeNull();
    });

    test('finite results', () => {
      expect(binary('qti-divide', 7, 2)).toBe(3.5);
      expect(binary('qti-divide', 1, Infinity)).toBe(0);
    });
  });

  // QTI 3 Information Model §2.11.3.24, §2.11.3.25
  describe.each(['qti-integer-divide', 'qti-integer-modulus'])('%s', (name) => {
    test.each([[7, 0], [0, 0]])('%d and %d is NULL', (a, b) => {
      expect(binary(name, a, b)).toBeNull();
    });
  });

  // QTI 3 Information Model §2.11.3.30
  describe('qti-power', () => {
    test('an overflowing result is NULL', () => {
      expect(binary('qti-power', 10, 400)).toBeNull();
    });

    test('a NaN result is NULL', () => {
      expect(binary('qti-power', -8, 1 / 3)).toBeNull();
    });

    test('an infinite result is NULL', () => {
      expect(binary('qti-power', 0, -1)).toBeNull();
    });

    test('finite results', () => {
      expect(binary('qti-power', -8, 3)).toBe(-512);
      expect(binary('qti-power', 2, 10)).toBe(1024);
    });
  });

  // QTI 3 Information Model §2.11.3.37, §2.11.3.38
  describe.each(['qti-round', 'qti-truncate'])('%s', (name) => {
    const unary = (value: number) => evaluateWith(`<${name}>${A}</${name}>`, { A: value });

    test('NaN is NULL', () => {
      expect(unary(NaN)).toBeNull();
      expect(evaluate(`<${name}><qti-base-value base-type="float">NaN</qti-base-value></${name}>`, null)).toBeNull();
    });

    test('INF and -INF pass through', () => {
      expect(unary(Infinity)).toBe(Infinity);
      expect(unary(-Infinity)).toBe(-Infinity);
      expect(evaluate(`<${name}><qti-base-value base-type="float">INF</qti-base-value></${name}>`, null)).toBe(Infinity);
      expect(evaluate(`<${name}><qti-base-value base-type="float">-INF</qti-base-value></${name}>`, null)).toBe(-Infinity);
    });
  });
});

describe('qti-sum and qti-product', () => {
  test.each(nullValues)('give NULL for a NULL operand (%s), in any position', (_label, nullValue) => {
    expect(evaluate(`<qti-sum>${N}${X}${X}</qti-sum>`, nullValue)).toBeNull();
    expect(evaluate(`<qti-sum>${X}${N}</qti-sum>`, nullValue)).toBeNull();
    expect(evaluate(`<qti-product>${N}${X}</qti-product>`, nullValue)).toBeNull();
    expect(evaluate(`<qti-product>${X}${N}</qti-product>`, nullValue)).toBeNull();
  });

  test('without NULL operands', () => {
    expect(evaluate(`<qti-sum>${X}${X}</qti-sum>`, null)).toBe(2);
    expect(evaluate(`<qti-product>${X}${X}</qti-product>`, null)).toBe(1);
  });

  test('qti-sum counts booleans as 1 and 0', () => {
    expect(evaluate(`<qti-sum>${T}${F}${X}</qti-sum>`, null)).toBe(2);
  });
});

describe('qti-sum and qti-product over containers', () => {
  // QTI 3 Information Model §2.11.3.40, §2.11.3.16: sub-expressions may have
  // single, multiple or ordered cardinality
  const integer = (n: number) => `<qti-base-value base-type="integer">${n}</qti-base-value>`;
  const multiple = `<qti-multiple>${integer(2)}${integer(3)}</qti-multiple>`;
  const ordered = `<qti-ordered>${integer(2)}${integer(3)}</qti-ordered>`;

  test.each([['multiple', multiple], ['ordered', ordered]])('use the members of a %s container', (_label, container) => {
    expect(evaluate(`<qti-sum>${container}</qti-sum>`, null)).toBe(5);
    expect(evaluate(`<qti-product>${container}</qti-product>`, null)).toBe(6);
  });

  test('mixed with single values', () => {
    expect(evaluate(`<qti-sum>${X}${multiple}${integer(4)}</qti-sum>`, null)).toBe(10);
    expect(evaluate(`<qti-product>${integer(4)}${ordered}</qti-product>`, null)).toBe(24);
  });

  test('an empty container is NULL, so the result is NULL', () => {
    expect(evaluateWith(`<qti-sum>${X}<qti-variable identifier="E"/></qti-sum>`, { X: 1, E: [] })).toBeNull();
    expect(evaluateWith(`<qti-product><qti-variable identifier="E"/>${X}</qti-product>`, { X: 1, E: [] })).toBeNull();
  });

  test('qti-sum counts boolean members as 1 and 0', () => {
    expect(evaluateWith(`<qti-sum><qti-variable identifier="B"/>${X}</qti-sum>`, { X: 1, B: [true, false, true] })).toBe(3);
  });

  test('a non-numeric member throws, as a non-numeric single value does', () => {
    expect(() => evaluateWith('<qti-sum><qti-variable identifier="S"/></qti-sum>', { S: ['a'] })).toThrow(/qti-sum/);
    expect(() => evaluateWith('<qti-product><qti-variable identifier="S"/></qti-product>', { S: ['a'] })).toThrow(/qti-product/);
  });
});

// QTI 3 Information Model §2.11.3.11, §2.11.3.12
describe('qti-gcd and qti-lcm', () => {
  const integer = (n: number) => `<qti-base-value base-type="integer">${n}</qti-base-value>`;
  const of = (name: string, ...values: number[]) => evaluate(`<${name}>${values.map(integer).join('')}</${name}>`, null);

  test.each([
    [[12, 18], 6],
    [[0, 0], 0],
    [[0, 5], 5],
    [[-12, 18], 6],
    [[7], 7],
  ])('gcd of %j is %i', (values, expected) => {
    expect(of('qti-gcd', ...values)).toBe(expected);
  });

  test.each([
    [[4, 6], 12],
    [[0, 5], 0],
    [[-4, 6], 12],
    [[7], 7],
  ])('lcm of %j is %i', (values, expected) => {
    expect(of('qti-lcm', ...values)).toBe(expected);
  });

  test('use the members of multiple and ordered containers, mixed with single values', () => {
    const multiple = `<qti-multiple>${integer(12)}${integer(18)}</qti-multiple>`;
    const ordered = `<qti-ordered>${integer(4)}${integer(6)}</qti-ordered>`;
    expect(evaluate(`<qti-gcd>${multiple}${integer(8)}</qti-gcd>`, null)).toBe(2);
    expect(evaluate(`<qti-lcm>${integer(5)}${ordered}</qti-lcm>`, null)).toBe(60);
  });

  test.each(['qti-gcd', 'qti-lcm'])('<%s> of a value that is not an integer is NULL', (name) => {
    expect(evaluate(`<${name}>${X}<qti-base-value base-type="string">two</qti-base-value></${name}>`, null)).toBeNull();
    expect(evaluate(`<${name}>${X}${T}</${name}>`, null)).toBeNull();
    expect(evaluate(`<${name}>${X}<qti-base-value base-type="float">2.5</qti-base-value></${name}>`, null)).toBeNull();
  });

  test('an lcm too large to hold exactly is NULL', () => {
    expect(of('qti-lcm', 2 ** 31 - 1, 2 ** 31 - 3, 2 ** 31 - 5)).toBeNull();
  });

  // An infinite running lcm would keep the gcd of the next value from ending
  test('an lcm that overflows before the last value is NULL', () => {
    expect(evaluateWith(
      '<qti-lcm><qti-variable identifier="A"/><qti-variable identifier="B"/><qti-variable identifier="C"/></qti-lcm>',
      { A: 2 ** 1023, B: 3, C: 5 }
    )).toBeNull();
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

// QTI 3 Information Model §2.11.3.1
describe('qti-any-n', () => {
  const anyN = (attributes: string, ...operands: string[]) =>
    `<qti-any-n ${attributes}>${operands.join('')}</qti-any-n>`;

  describe.each(nullValues)('NULL as %s', (_label, nullValue) => {
    test('is NULL when the NULL could decide the result either way', () => {
      expect(evaluate(anyN('min="3" max="4"', T, T, F, N), nullValue)).toBeNull();
    });

    test('is false when too many are false, whatever the NULL is', () => {
      expect(evaluate(anyN('min="3" max="4"', T, F, F, N), nullValue)).toBe(false);
    });

    test('is true when enough are true, whatever the NULL is', () => {
      expect(evaluate(anyN('min="3" max="4"', T, T, T, N), nullValue)).toBe(true);
    });

    test('is false when too many are true, whatever the NULL is', () => {
      expect(evaluate(anyN('min="1" max="1"', T, T, N), nullValue)).toBe(false);
    });

    test('is NULL when the NULL could take the count past max', () => {
      expect(evaluate(anyN('min="1" max="1"', T, N), nullValue)).toBeNull();
    });
  });

  test('without NULL operands, is whether the count is between min and max', () => {
    expect(evaluate(anyN('min="1" max="2"', F, F, F), null)).toBe(false);
    expect(evaluate(anyN('min="1" max="2"', F, T, F), null)).toBe(true);
    expect(evaluate(anyN('min="1" max="2"', T, T, F), null)).toBe(true);
    expect(evaluate(anyN('min="1" max="2"', T, T, T), null)).toBe(false);
  });

  test('min can have a leading +', () => {
    expect(evaluate(anyN('min="+3" max="4"', T, T, T), null)).toBe(true);
  });

  test('max can have whitespace padding', () => {
    expect(evaluate(anyN('min="1" max=" 1 "', T, T), null)).toBe(false);
  });

  describe('min and max as variable identifiers', () => {
    const withBounds = (min: unknown, max: unknown) =>
      evaluateWith(anyN('min="M" max="X"', T, F), { M: min, X: max, T: true, F: false });

    test('use the value of the variable', () => {
      expect(withBounds(1, 1)).toBe(true);
      expect(withBounds(2, 2)).toBe(false);
    });

    test.each([['NULL', null], ['not an integer', 1.5]])('give NULL when the value is %s', (_label, value) => {
      expect(withBounds(value, 1)).toBeNull();
      expect(withBounds(1, value)).toBeNull();
    });
  });

  test('a missing max is unbounded', () => {
    expect(evaluate(anyN('min="1"', T, T, T), null)).toBe(true);
  });

  test('a missing min is 1', () => {
    expect(evaluate(anyN('max="2"', T, F), null)).toBe(true);
    expect(evaluate(anyN('max="2"', F, F), null)).toBe(false);
  });

  test.each([['container', C], ['number', X]])('a %s operand fails', (_label, operand) => {
    expect(() => evaluate(anyN('min="1" max="2"', T, operand), null))
      .toThrow('Expected boolean value in <qti-any-n>');
  });
});

// QTI 3 Information Model §7.33
describe('qti-random-float', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const randomFloat = (attributes: string, variables: Record<string, unknown> = {}) =>
    evaluateWith(`<qti-random-float ${attributes}/>`, variables);

  test('picks a value between min and max', () => {
    expect(randomFloat('min="1" max="3"')).toBe(2);
  });

  test('min and max can be signed, padded or have an exponent', () => {
    expect(randomFloat('min=" +1 " max="3e0"')).toBe(2);
  });

  test('a missing min is 0', () => {
    expect(randomFloat('max="3"')).toBe(1.5);
  });

  test('a missing max fails', () => {
    expect(() => randomFloat('min="1"')).toThrow(/requires a max/);
  });

  test('min and max can be variable identifiers, of integer variables too', () => {
    expect(randomFloat('min="MIN" max="MAX"', { MIN: 1, MAX: 3 })).toBe(2);
    expect(randomFloat('min="MIN" max="MAX"', { MIN: 0.5, MAX: 1.5 })).toBe(1);
  });

  test.each([
    ['a number with trailing text', '1.5abc'],
    ['not an XSD double', 'Infinity'],
    ['an unbound variable', 'UNBOUND'],
    ['a NULL variable', 'NULL_VALUE'],
    ['a string variable', 'TEXT'],
    ['a container variable', 'LIST'],
  ])('is NULL when min or max is %s', (_label, value) => {
    const variables = { NULL_VALUE: null, TEXT: '2', LIST: [2] };
    expect(randomFloat(`max="${value}"`, variables)).toBeNull();
    expect(randomFloat(`min="${value}" max="3"`, variables)).toBeNull();
  });

  test('min equal to max gives min', () => {
    expect(randomFloat('min="1.5" max="1.5"')).toBe(1.5);
  });

  test('is NULL when min is greater than max', () => {
    expect(randomFloat('min="3" max="1"')).toBeNull();
    expect(randomFloat('min="LO" max="HI"', { LO: 3, HI: 1 })).toBeNull();
  });

  test('is NULL when the result is not finite', () => {
    expect(randomFloat('max="INF"')).toBeNull();
    expect(randomFloat('min="NaN" max="3"')).toBeNull();
    expect(randomFloat('max="MAX"', { MAX: Infinity })).toBeNull();
  });
});

// QTI 3 Information Model §7.34
describe('qti-random-integer', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const randomInteger = (attributes: string, variables: Record<string, unknown> = {}) =>
    evaluateWith(`<qti-random-integer ${attributes}/>`, variables);

  test('picks one of min + step * n', () => {
    // The third of 2, 5, 8 and 11
    expect(randomInteger('min="2" max="11" step="3"')).toBe(8);
  });

  test('a missing min is 0 and a missing step is 1', () => {
    expect(randomInteger('max="1"')).toBe(1);
    vi.mocked(Math.random).mockReturnValue(0);
    expect(randomInteger('max="1"')).toBe(0);
  });

  test('a missing max fails', () => {
    expect(() => randomInteger('min="1"')).toThrow(/requires a max/);
  });

  test('min, max and step can be variable identifiers', () => {
    expect(randomInteger('min="LO" max="HI" step="S"', { LO: 2, HI: 11, S: 3 })).toBe(8);
  });

  test('min, max and step can be signed or padded', () => {
    expect(randomInteger('min="+2" max=" +4 " step=" 1"')).toBe(3);
  });

  test.each([
    ['not an integer', '2.5'],
    ['an integer with trailing text', '3abc'],
    ['an unbound variable', 'UNBOUND'],
    ['a float variable', 'FLOAT'],
    ['a NULL variable', 'NULL_VALUE'],
  ])('is NULL when min, max or step is %s', (_label, value) => {
    const variables = { FLOAT: 2.5, NULL_VALUE: null };
    expect(randomInteger(`max="${value}"`, variables)).toBeNull();
    expect(randomInteger(`min="${value}" max="9"`, variables)).toBeNull();
    expect(randomInteger(`max="9" step="${value}"`, variables)).toBeNull();
  });

  test('may not reach max', () => {
    // 2, 5 and 8
    vi.mocked(Math.random).mockReturnValue(0.99);
    expect(randomInteger('min="2" max="10" step="3"')).toBe(8);
  });

  test('a negative step allows the same values as its absolute value', () => {
    expect(randomInteger('min="2" max="11" step="-3"')).toBe(8);
    vi.mocked(Math.random).mockReturnValue(0);
    expect(randomInteger('min="2" max="11" step="-3"')).toBe(2);
    vi.mocked(Math.random).mockReturnValue(0.99);
    expect(randomInteger('min="2" max="11" step="-3"')).toBe(11);
  });

  test('a step of 0 allows only min', () => {
    expect(randomInteger('min="2" max="11" step="0"')).toBe(2);
    vi.mocked(Math.random).mockReturnValue(0.99);
    expect(randomInteger('min="2" max="11" step="S"', { S: 0 })).toBe(2);
  });

  test('min equal to max gives min', () => {
    expect(randomInteger('min="5" max="5" step="3"')).toBe(5);
  });

  test('is NULL when min is greater than max', () => {
    expect(randomInteger('min="3" max="2"')).toBeNull();
    expect(randomInteger('min="LO" max="HI"', { LO: 3, HI: 2 })).toBeNull();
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
