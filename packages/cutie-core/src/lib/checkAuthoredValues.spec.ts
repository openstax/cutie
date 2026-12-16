import { describe, expect, test } from 'vitest';
import { beginAttempt, renderPreview } from '../index.js';
import { plainValues, submitValues } from '../testing/plainValues.js';
import { parseQtiDocument } from '../utils/dom.js';
import { evaluateResponse } from './evaluateResponses.js';

/* spell-checker: ignore rptemplates */
const template = (name: string) =>
  `<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/${name}.xml"/>`;

function item(parts: { baseType?: string; response?: string; other?: string; processing?: string }): string {
  const { baseType = 'integer', response = '', other = '', processing = template('match_correct') } = parts;
  return `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="i" title="t">
    <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="${baseType}">${response}</qti-response-declaration>
    <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>${other}
    <qti-item-body><p>x</p></qti-item-body>${processing}</qti-assessment-item>`;
}
const correct = (text: string) => `<qti-correct-response><qti-value>${text}</qti-value></qti-correct-response>`;
const mapping = (key: string) => `<qti-mapping default-value="0"><qti-map-entry map-key="${key}" mapped-value="1"/></qti-mapping>`;
const computed = (value: string) => `<qti-template-processing><qti-set-correct-response identifier="RESPONSE">${value}</qti-set-correct-response></qti-template-processing>`;
const float = (text: string) => `<qti-base-value base-type="float">${text}</qti-base-value>`;

async function score(xml: string, response: unknown): Promise<unknown> {
  const { state } = await beginAttempt(xml);
  return plainValues((await submitValues({ RESPONSE: response }, state, xml)).state.variables).SCORE;
}

describe('an authored value that is not of its base type', () => {
  test.each([
    ['a correct response', item({ response: correct('2.5') }),
      '"2.5" isn\'t a valid integer (qti-response-declaration RESPONSE > qti-correct-response > qti-value)'],
    ['a map key', item({ response: mapping('2.5'), processing: template('map_response') }),
      '"2.5" isn\'t a valid integer (qti-response-declaration RESPONSE > qti-mapping > qti-map-entry)'],
    ['a response default', item({ response: '<qti-default-value><qti-value>3abc</qti-value></qti-default-value>' }), '"3abc" isn\'t a valid integer'],
    ['an outcome default', item({ other: '<qti-outcome-declaration identifier="N" cardinality="single" base-type="integer"><qti-default-value><qti-value>1e3</qti-value></qti-default-value></qti-outcome-declaration>' }), '"1e3" isn\'t a valid integer'],
    ['a constant', item({ processing: '<qti-response-processing><qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="integer">1.0</qti-base-value></qti-set-outcome-value></qti-response-processing>' }),
      '"1.0" isn\'t a valid integer (qti-set-outcome-value SCORE > qti-base-value)'],
    ['a template default', item({ other: '<qti-template-declaration identifier="T" cardinality="single" base-type="integer"><qti-default-value><qti-value>2.5</qti-value></qti-default-value></qti-template-declaration>' }), '"2.5" isn\'t a valid integer'],
    ['a constant in a branch never taken', item({ processing: '<qti-response-processing><qti-response-condition><qti-response-if><qti-is-null><qti-base-value base-type="float">1</qti-base-value></qti-is-null><qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="integer">1.5</qti-base-value></qti-set-outcome-value></qti-response-if></qti-response-condition></qti-response-processing>' }), '"1.5" isn\'t a valid integer'],
    ['a boolean', item({ baseType: 'boolean', response: correct('yes') }), '"yes" isn\'t a valid boolean'],
    ['a float', item({ baseType: 'float', response: correct('1.5abc') }), '"1.5abc" isn\'t a valid float'],
    ['half a pair', item({ baseType: 'directedPair', response: mapping('A'), processing: template('map_response') }), '"A" isn\'t a valid directedPair'],
    ['a point', item({ baseType: 'point', response: correct('10.5 20') }), '"10.5 20" isn\'t a valid point'],
    ['a computed correct response', item({ other: computed(`<qti-product>${float('0.07')}${float('100')}</qti-product>`) }), '"7.000000000000001" isn\'t a valid integer'],
  ])('%s stops an attempt and a preview from starting', async (_name, xml, message) => {
    await expect(beginAttempt(xml)).rejects.toThrow(message);
    await expect(renderPreview(xml)).rejects.toThrow(message);
  });

  test('is ignored in a record correct response, which is not supported', async () => {
    const xml = item({ response: '', other: '<qti-response-declaration identifier="R" cardinality="record"><qti-correct-response><qti-value field-identifier="x" base-type="integer">2.5</qti-value></qti-correct-response></qti-response-declaration>' });
    await expect(beginAttempt(xml)).resolves.toBeDefined();
  });
});

describe('a declaration\'s base type', () => {
  const declaring = (baseType: string) => item({ other: `<qti-outcome-declaration identifier="X" cardinality="single"${baseType}/>` });

  test.each([
    ['', 'The declaration of the variable "X" has no base-type'],
    [' base-type="Float"', 'The declaration of the variable "X" has the base-type "Float", which isn\'t a QTI base type'],
  ])('%j stops an attempt and a preview from starting', async (baseType, message) => {
    await expect(beginAttempt(declaring(baseType))).rejects.toThrow(message);
    await expect(renderPreview(declaring(baseType))).rejects.toThrow(message);
  });

  test('can be file, though its values are not supported', async () => {
    await expect(beginAttempt(declaring(' base-type="file"'))).resolves.toBeDefined();
    await expect(renderPreview(declaring(' base-type="file"'))).resolves.toBeDefined();
  });
});

describe('scoring by base type', () => {
  test.each([
    ['integer', '+02', '2', 1],
    ['boolean', '1', 'true', 1],
    ['boolean', '1', true, 1],
    ['boolean', '1', 'false', 0],
    ['boolean', '1', false, 0],
    ['boolean', 'false', '0', 1],
    ['point', '10  20', '10  20', 1],
    ['point', '10  20', '10 20', 1],
    ['point', '10 20', '+10 020', 1],
  ])('the %s key %j and the response %j score %d by either template', async (baseType, key, response, expected) => {
    expect(await score(item({ baseType, response: correct(key) }), response)).toBe(expected);
    expect(await score(item({ baseType, response: mapping(key), processing: template('map_response') }), response)).toBe(expected);
  });

  test.each(['string', 'integer', 'float', 'boolean', 'point', 'identifier'])('a blank answer scores 0 against an empty %s key', async (baseType) => {
    for (const response of [correct(''), '<qti-correct-response/>', '']) {
      expect(await score(item({ baseType, response }), null)).toBe(0);
      expect(await score(item({ baseType, response }), '')).toBe(0);
    }
  });

  test('a multiple key holding one empty value is empty, and shows no correct response', async () => {
    const xml = item({ response: correct('') }).replace('cardinality="single" base-type="integer"', 'cardinality="multiple" base-type="integer"')
      .replace('<p>x</p>', '<p><qti-text-entry-interaction response-identifier="RESPONSE"/></p>');
    const { state } = await beginAttempt(xml, undefined, { showEvaluation: 'correctResponse' });
    const result = await submitValues({ RESPONSE: [] } as never, state, xml);
    expect(plainValues(result.state.variables).SCORE).toBe(0);
    expect(result.template).not.toContain('qti-correct-response');
  });

  test('an empty multiple key scores 0 for an empty answer', async () => {
    const xml = item({ response: '<qti-correct-response/>' }).replace('cardinality="single" base-type="integer"', 'cardinality="multiple" base-type="integer"');
    expect(await score(xml, [])).toBe(0);
  });

  test('an empty value in a default is left out, so operators can read it', async () => {
    const other = '<qti-outcome-declaration identifier="N" cardinality="multiple" base-type="integer"><qti-default-value><qti-value>1</qti-value><qti-value/></qti-default-value></qti-outcome-declaration>';
    const processing = '<qti-response-processing><qti-set-outcome-value identifier="SCORE"><qti-sum><qti-variable identifier="N"/></qti-sum></qti-set-outcome-value></qti-response-processing>';
    expect(await score(item({ other, processing }), '2')).toBe(1);
  });

  test('an empty map key of a type other than string matches nothing', async () => {
    const xml = item({ response: mapping(' '), processing: template('map_response') });
    expect(await score(xml, '')).toBe(0);
  });
});

describe('an authored response default', () => {
  const sentDefault = async (baseType: string, text: string) => {
    const xml = item({ baseType, response: `<qti-default-value><qti-value>${text}</qti-value></qti-default-value>`, processing: '' })
      .replace('<p>x</p>', '<p><qti-text-entry-interaction response-identifier="RESPONSE"/></p>');
    return /<qti-default-value><qti-value>([^<]*)/.exec((await beginAttempt(xml)).template)?.[1];
  };

  test.each([
    ['identifier', ' A ', 'A'],
    ['pair', 'B  A', 'A B'],
    ['float', '1.50', '1.50'],
    ['string', ' x ', ' x '],
  ])('reaches the client in canonical form: the %s %j as %j', async (baseType, text, expected) => {
    expect(await sentDefault(baseType, text)).toBe(expected);
  });

  test('reaches the client with each field of a record in canonical form, by its own base-type', async () => {
    const xml = item({ processing: '' }).replace('<qti-response-declaration', `<qti-response-declaration identifier="R" cardinality="record"><qti-default-value>
      <qti-value field-identifier="a" base-type="identifier"> A </qti-value>
      <qti-value field-identifier="b" base-type="float">1.50</qti-value>
      <qti-value field-identifier="c" base-type="string"> x </qti-value>
    </qti-default-value></qti-response-declaration><qti-response-declaration`)
      .replace('<p>x</p>', '<p><qti-text-entry-interaction response-identifier="R"/></p>');
    const { template } = await beginAttempt(xml);
    expect(Array.from(template.matchAll(/<qti-value[^>]*>([^<]*)/g), (match) => match[1])).toEqual(['A', '1.50', ' x ']);
  });
});

describe('evaluateResponse', () => {
  test.each([
    ['single', '', '<qti-correct-response/>'],
    ['single', '', '<qti-correct-response><qti-value/></qti-correct-response>'],
    ['single', '', ''],
    ['multiple', [], '<qti-correct-response/>'],
    ['multiple', [], '<qti-correct-response><qti-value/></qti-correct-response>'],
  ])('judges nothing against the empty %s correct response %j', (cardinality, answer, response) => {
    for (const baseType of ['string', 'integer']) {
      const xml = item({ baseType, response }).replace('cardinality="single"', `cardinality="${cardinality}"`);
      expect(evaluateResponse(parseQtiDocument(xml), 'RESPONSE', { RESPONSE: answer })).toBeNull();
    }
  });
});
