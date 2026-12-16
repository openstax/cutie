import { describe, expect, test } from 'vitest';
import { plainValues, submitValues } from './testing/plainValues.js';
import { beginAttempt, type DeliveryOptions, setScore } from './index.js';

const NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';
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
const item = (declarations: string, rules: string, body = '<p><qti-text-entry-interaction response-identifier="RESPONSE"/></p>', attributes = '') =>
  `<qti-assessment-item xmlns="${NS}" identifier="i" title="t" time-dependent="false" ${attributes}>
    ${declarations}<qti-item-body>${body}</qti-item-body>${rules}
  </qti-assessment-item>`;

describe('a score that is not finite', () => {
  const correct = '<qti-correct-response><qti-value>A</qti-value></qti-correct-response>';
  const scored = (value: string, max = outcome('MAXSCORE', 'float', '1')) =>
    item(response('string', correct) + outcome('SCORE', 'float') + max, processing(set('outcome-value', 'SCORE', base('float', value))));
  const submit = async (xml: string, options?: DeliveryOptions) => {
    const { state } = await beginAttempt(xml, undefined, options);
    return submitValues({ RESPONSE: 'B' }, state, xml);
  };

  test.each(['NaN', 'INF', '-INF'])('SCORE of %s gives no score, and the response decides the verdict', async (value) => {
    const { state, template: shown } = await submit(scored(value), { showEvaluation: 'correctness' });
    expect(state.score).toBeNull();
    expect(plainValues(state.variables).SCORE).toBe(Number(value.replace('INF', 'Infinity')));
    expect(shown).toContain('data-cutie-evaluation="incorrect"');
  });

  test('ends a try that fell short', async () => {
    expect((await submit(scored('INF'), { maxTries: 2 })).state).toMatchObject({ completionStatus: 'incomplete', retryVerdict: 'incorrect' });
  });

  test('a maximum or scaled score out of range gives no score', async () => {
    const huge = outcome('A', 'float', '1e308') + outcome('B', 'float', '1e308');
    const sum = item(
      response('string') + outcome('SCORE', 'float', undefined, 'external-scored="human"') + huge,
      processing(set('outcome-value', 'SCORE', '<qti-sum><qti-variable identifier="A"/><qti-variable identifier="B"/></qti-sum>'))
    );
    const { state } = await submit(sum);
    expect(state.score).toBeNull();
    expect(state.pendingManualScoring).toBeUndefined();

    expect((await submit(scored('1e308', outcome('MAXSCORE', 'float', '1e-5')))).state.score).toBeNull();
  });

  test.each([NaN, Infinity, -Infinity])('setScore rejects %s', async (value) => {
    const xml = item(response('string') + outcome('SCORE', 'float', undefined, 'external-scored="human" normal-maximum="2"'), '');
    const { state } = await submit(xml);
    expect(state.pendingManualScoring).toEqual({ maxScore: 2 });
    await expect(setScore(value, '', state, xml)).rejects.toThrow('Score must be a finite number');
    expect((await setScore(1, '', state, xml)).state.score?.raw).toBe(1);
  });
});
