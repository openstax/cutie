import { describe, expect, test } from 'vitest';
import { plainValues } from './testing/plainValues.js';
import { beginAttempt, ResponseValidationError, submitResponse } from './index.js';

const NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';
const TEMPLATES = 'https://purl.imsglobal.org/spec/qti/v3p0/rptemplates';
const response = (baseType: string, content = '', cardinality = 'single') =>
  `<qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="${baseType}">${content}</qti-response-declaration>`;
const outcome = (identifier: string, baseType: string, value?: string, attributes = '') =>
  `<qti-outcome-declaration identifier="${identifier}" cardinality="single" base-type="${baseType}" ${attributes}>
    ${value === undefined ? '' : `<qti-default-value><qti-value>${value}</qti-value></qti-default-value>`}
  </qti-outcome-declaration>`;
const template = (name: string) => `<qti-response-processing template="${TEMPLATES}/${name}.xml"/>`;
const item = (declarations: string, rules: string, body = '<p><qti-text-entry-interaction response-identifier="RESPONSE"/></p>', attributes = '') =>
  `<qti-assessment-item xmlns="${NS}" identifier="i" title="t" time-dependent="false" ${attributes}>
    ${declarations}<qti-item-body>${body}</qti-item-body>${rules}
  </qti-assessment-item>`;

describe('a submission that is not of the declared type', () => {
  const xml = item(`${response('integer')}${outcome('SCORE', 'float')}`, template('match_correct'));

  test.each([
    [{ base: { integer: 2.5 } }, 'RESPONSE: 2.5 isn\'t a valid integer'],
    [{ base: { float: 2 } }, 'RESPONSE: expected a value of base type integer'],
    [{ base: { string: '2' } }, 'RESPONSE: expected a value of base type integer'],
    [{ list: { integer: [2] } }, 'RESPONSE: expected a value of single cardinality'],
  ])('%j is rejected before any processing', async (value, message) => {
    const { state } = await beginAttempt(xml);
    const before = structuredClone(state);
    const submission = submitResponse({ RESPONSE: value }, state, xml);
    await expect(submission).rejects.toThrow(ResponseValidationError);
    await expect(submission).rejects.toThrow(message);
    expect(state).toEqual(before);
  });
});

describe('a blank response', () => {
  const score = async (xml: string, value: unknown) => {
    const { state } = await beginAttempt(xml);
    return plainValues((await submitResponse({ RESPONSE: value } as never, state, xml)).state.variables).SCORE;
  };
  const entry = '<qti-map-entry map-key="A" mapped-value="1"/>';
  const area = '<qti-area-map-entry shape="circle" coords="10,10,5" mapped-value="1"/>';

  test('scores 0, not the mapping\'s default value', async () => {
    const xml = item(response('string', `<qti-mapping default-value="0.5">${entry}</qti-mapping>`) + outcome('SCORE', 'float'), template('map_response'));
    expect(await score(xml, { base: { string: '' } })).toBe(0);
    expect(await score(xml, { base: { string: 'other' } })).toBe(0.5);
  });

  test.each([
    ['a mapping', 'identifier', `<qti-mapping lower-bound="2" default-value="0">${entry}</qti-mapping>`, 'map_response'],
    ['an area mapping', 'point', `<qti-area-mapping lower-bound="2" default-value="0">${area}</qti-area-mapping>`, 'map_response_point'],
  ])('scores 0, not the lower bound of %s', async (_, baseType, mapping, name) => {
    const xml = item(response(baseType, mapping, 'multiple') + outcome('SCORE', 'float'), template(name), '<p/>');
    expect(await score(xml, { list: { [baseType]: [] } })).toBe(0);
  });
});
