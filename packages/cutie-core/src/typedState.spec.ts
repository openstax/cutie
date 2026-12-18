import { describe, expect, test } from 'vitest';
import { submitValues } from './testing/plainValues.js';
import { type AttemptState, beginAttempt, renderPreview, resumeAttempt, setScore, submitResponse } from './index.js';

const NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';
const TEMPLATES = 'https://purl.imsglobal.org/spec/qti/v3p0/rptemplates';
const stored = (state: AttemptState): AttemptState => JSON.parse(JSON.stringify(state)) as AttemptState;
const response = (baseType: string, content = '', cardinality = 'single') =>
  `<qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="${baseType}">${content}</qti-response-declaration>`;
const outcome = (identifier: string, baseType: string, value?: string, attributes = '') =>
  `<qti-outcome-declaration identifier="${identifier}" cardinality="single" base-type="${baseType}" ${attributes}>
    ${value === undefined ? '' : `<qti-default-value><qti-value>${value}</qti-value></qti-default-value>`}
  </qti-outcome-declaration>`;
const base = (baseType: string, value: string) => `<qti-base-value base-type="${baseType}">${value}</qti-base-value>`;
const set = (rule: string, identifier: string, expression: string) =>
  `<qti-set-${rule} identifier="${identifier}">${expression}</qti-set-${rule}>`;
const processing = (rules: string) => `<qti-response-processing>${rules}</qti-response-processing>`;
const template = (name: string) => `<qti-response-processing template="${TEMPLATES}/${name}.xml"/>`;
const item = (declarations: string, rules: string, body = '<p><qti-text-entry-interaction response-identifier="RESPONSE"/></p>', attributes = '') =>
  `<qti-assessment-item xmlns="${NS}" identifier="i" title="t" time-dependent="false" ${attributes}>
    ${declarations}<qti-item-body>${body}</qti-item-body>${rules}
  </qti-assessment-item>`;

describe('state stored as JSON', () => {
  const infinite = item(
    `${response('float')}${outcome('SCORE', 'float')}${outcome('N', 'float')}<qti-template-declaration identifier="T" cardinality="single" base-type="float"/>
     <qti-template-processing>
       ${set('template-value', 'T', base('float', 'INF'))}
       ${set('correct-response', 'RESPONSE', '<qti-variable identifier="T"/>')}
       ${set('default-value', 'N', base('float', '-INF'))}
     </qti-template-processing>`,
    template('match_correct'),
    '<p>T is <qti-printed-variable identifier="T"/> <qti-text-entry-interaction response-identifier="RESPONSE"/></p>'
  );

  test('keeps non-finite values', async () => {
    const begun = await beginAttempt(infinite);
    expect(begun.template).toContain('T is INF');
    expect(begun.state).toMatchObject({
      variables: { T: { base: { float: 'INF' } }, N: { base: { float: '-INF' } }, numAttempts: { base: { integer: 0 } } },
      correctResponses: { RESPONSE: { base: { float: 'INF' } } },
      defaultValues: { N: { base: { float: '-INF' } } },
      score: { raw: 0, max: 1 },
    });

    const resumed = await resumeAttempt(stored(begun.state), infinite);
    expect(resumed.template).toBe(begun.template);
    expect(resumed.state).toEqual(begun.state);

    const submitted = await submitResponse({ RESPONSE: { base: { float: 'INF' } } }, stored(begun.state), infinite);
    expect(submitted.state.score).toMatchObject({ raw: 1, max: 1 });
  });

  // A response with no value yet shows its declared default; one answered with nothing doesn't
  test('keeps no value yet apart from NULL', async () => {
    const xml = item(response('string', '<qti-default-value><qti-value>draft</qti-value></qti-default-value>'), processing(''));
    const begun = await beginAttempt(xml);
    expect(begun.state.variables).not.toHaveProperty('RESPONSE');
    expect((await resumeAttempt(stored(begun.state), xml)).template).toContain('draft');

    const blank = await submitResponse({ RESPONSE: { base: null } }, stored(begun.state), xml);
    expect(blank.state.variables.RESPONSE).toEqual({ base: null });
    expect((await resumeAttempt(stored(blank.state), xml)).template).not.toContain('draft');
  });

  test('keeps the type of each field of a record', async () => {
    const xml = item(
      `${response('string')}${outcome('N', 'integer')}<qti-outcome-declaration identifier="REC" cardinality="record">
        <qti-default-value>
          <qti-value field-identifier="n" base-type="integer">4</qti-value>
          <qti-value field-identifier="text" base-type="string">4</qti-value>
        </qti-default-value>
      </qti-outcome-declaration>`,
      processing(set('outcome-value', 'N', '<qti-field-value field-identifier="n"><qti-variable identifier="REC"/></qti-field-value>'))
    );
    const begun = await beginAttempt(xml);
    expect(begun.state.variables.REC).toEqual({ record: [{ name: 'n', base: { integer: 4 } }, { name: 'text', base: { string: '4' } }] });

    const submitted = await submitResponse({ RESPONSE: { base: null } }, stored(begun.state), xml);
    expect(submitted.state.variables.N).toEqual({ base: { integer: 4 } });
  });

  test('is refused when it does not fit the item', async () => {
    const { state } = await beginAttempt(infinite);
    const withT = (value: unknown) => ({ ...state, variables: { ...state.variables, T: value } }) as AttemptState;
    await expect(resumeAttempt(withT(1), infinite)).rejects.toThrow('Variable "T": expected a value of single cardinality');
    await expect(resumeAttempt(withT({ base: { float: 'x' } }), infinite)).rejects.toThrow('Variable "T": "x" isn\'t a valid float');
    await expect(resumeAttempt({ ...state, variables: { OTHER: { base: null } } }, infinite)).rejects.toThrow('doesn\'t declare the variable "OTHER"');
  });
});

describe('a variable whose type is not known', () => {
  const undeclared = 'The item doesn\'t declare the variable "X"';
  test.each([
    ['a response rule', item(response('string'), processing(set('outcome-value', 'X', base('float', '1')))), undeclared],
    ['a rule in a branch not taken', item(response('string'), processing(
      `<qti-response-condition><qti-response-if>${base('boolean', 'false')}${set('outcome-value', 'X', base('float', '1'))}</qti-response-if></qti-response-condition>`
    )), undeclared],
    ...['template-value', 'correct-response', 'default-value'].map((rule) => [
      `qti-set-${rule}`,
      item(`${response('string')}<qti-template-processing>${set(rule, 'X', base('float', '1'))}</qti-template-processing>`, ''),
      undeclared,
    ]),
    ['a response processing template', item(response('string'), template('match_correct')), 'The item doesn\'t declare the variable "SCORE"'],
  ])('stops the attempt and the preview from beginning: %s', async (_, xml, message) => {
    await expect(beginAttempt(xml)).rejects.toThrow(message);
    await expect(renderPreview(xml)).rejects.toThrow(message);
  });

  test('the built-in variables need no declaration', async () => {
    const xml = item(response('string'), processing(set('outcome-value', 'completionStatus', base('identifier', 'completed'))), undefined, 'adaptive="true"');
    const { state } = await beginAttempt(xml);
    const result = await submitResponse({ RESPONSE: { base: { string: 'a' } } }, state, xml);
    expect(result.state.completionStatus).toBe('completed');
    expect(result.state.variables).toMatchObject({ completionStatus: { base: { identifier: 'completed' } }, numAttempts: { base: { integer: 1 } } });
  });
});

describe('processing that gives a variable a value of another type or cardinality', () => {
  const single = base('identifier', 'A');
  const outcomes = (cardinality: string, baseType: string) => `<qti-outcome-declaration identifier="N" cardinality="${cardinality}" base-type="${baseType}"/>`;
  const templated = (declarations: string, rule: string) =>
    item(`${declarations}<qti-template-processing>${rule}</qti-template-processing>`, '');

  test.each([
    ['a variable', templated(`${response('string')}<qti-template-declaration identifier="T" cardinality="single" base-type="integer"/>`, set('template-value', 'T', base('float', '2.5'))), 'Variable "T": 2.5 isn\'t a valid integer'],
    ['a correct response', templated(response('string'), set('correct-response', 'RESPONSE', base('integer', '5'))), 'Variable "RESPONSE": 5 isn\'t a valid string'],
    ['a default', templated(response('string') + outcomes('multiple', 'identifier'), set('default-value', 'N', single)), 'Variable "N": expected a value of multiple cardinality'],
  ])('stops the attempt and the preview from beginning when template processing does it to %s', async (_, xml, message) => {
    await expect(beginAttempt(xml)).rejects.toThrow(message);
    await expect(renderPreview(xml)).rejects.toThrow(message);
  });

  // QTI 3 Information Model §6.39.4: "floating point values can not be assigned to integer variables"
  test('throws on the submissions response processing does it for, naming it', async () => {
    const xml = item(response('float') + outcome('N', 'integer'), processing(set('outcome-value', 'N', '<qti-variable identifier="RESPONSE"/>')));
    const { state } = await beginAttempt(xml);
    expect((await submitValues({ RESPONSE: 2 }, state, xml)).state.variables.N).toEqual({ base: { integer: 2 } });
    await expect(submitValues({ RESPONSE: 2.5 }, state, xml)).rejects.toThrow('Variable "N": 2.5 isn\'t a valid integer');
  });

  test('throws when a multiple outcome is given a single value', async () => {
    const xml = item(response('string') + outcomes('multiple', 'identifier'), processing(set('outcome-value', 'N', single)));
    const { state } = await beginAttempt(xml);
    await expect(submitValues({ RESPONSE: 'x' }, state, xml)).rejects.toThrow('Variable "N": expected a value of multiple cardinality');
  });

  test.each([[['A B']], [['A B', 'C D']]])('throws when a single directedPair outcome is given the multiple directedPair response %j', async (members) => {
    const xml = item(
      response('directedPair', '', 'multiple') + outcome('N', 'directedPair'),
      processing(set('outcome-value', 'N', '<qti-variable identifier="RESPONSE"/>'))
    );
    const { state } = await beginAttempt(xml);
    await expect(submitValues({ RESPONSE: members }, state, xml)).rejects.toThrow(/Variable "N": .* isn't a valid directedPair/);
  });

  test('throws where a file variable is given a value, which is not supported', async () => {
    const value = 'values of base type file aren\'t supported';
    const defaulted = item(outcome('F', 'file', 'x'), '');
    await expect(beginAttempt(defaulted)).rejects.toThrow(value);
    await expect(renderPreview(defaulted)).rejects.toThrow(value);

    const assigned = item(response('string') + outcome('F', 'file'), processing(set('outcome-value', 'F', base('file', 'x'))));
    const { state } = await beginAttempt(assigned);
    await expect(submitValues({ RESPONSE: 'x' }, state, assigned)).rejects.toThrow(value);
  });

  // QTI 3 Information Model §2.11.3.37: rounding INF gives INF, "of base-type integer"
  test('lets an integer hold a rounded INF', async () => {
    const xml = item(response('float') + outcome('N', 'integer'), processing(set('outcome-value', 'N', '<qti-round><qti-variable identifier="RESPONSE"/></qti-round>')));
    const { state } = await beginAttempt(xml);
    const submitted = await submitValues({ RESPONSE: Infinity }, state, xml);
    expect(submitted.state.variables.N).toEqual({ base: { integer: 'INF' } });
    expect((await resumeAttempt(stored(submitted.state), xml)).state).toEqual(submitted.state);
  });

  test('setScore throws when SCORE can\'t hold the score', async () => {
    const max = outcome('MAXSCORE', 'float', '2');
    const integer = item(response('string') + outcome('SCORE', 'integer', undefined, 'external-scored="human"') + max, '');
    const { state } = await submitValues({ RESPONSE: 'x' }, (await beginAttempt(integer)).state, integer);
    await expect(setScore(1.5, '', state, integer)).rejects.toThrow('Variable "SCORE": 1.5 isn\'t a valid integer');
    expect((await setScore(1, '', state, integer)).state.score?.raw).toBe(1);

    const undeclared = item(response('string') + max, '');
    await expect(setScore(1, '', (await beginAttempt(undeclared)).state, undeclared)).rejects.toThrow('doesn\'t declare the variable "SCORE"');
  });
});
