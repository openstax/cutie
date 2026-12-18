import { describe, expect, test } from 'vitest';
import { submitValues } from './testing/plainValues.js';
import { beginAttempt, type DeliveryOptions, renderPreview, setScore } from './index.js';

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

const correct = '<qti-correct-response><qti-value>A</qti-value></qti-correct-response>';
const setScoreTo = (value: string) => processing(set('outcome-value', 'SCORE', base('float', value)));
const scored = (value: string, max = outcome('MAXSCORE', 'float', '1')) =>
  item(response('string', correct) + outcome('SCORE', 'float') + max, setScoreTo(value));
const submit = async (xml: string, options?: DeliveryOptions) => {
  const { state } = await beginAttempt(xml, undefined, options);
  return submitValues({ RESPONSE: 'B' }, state, xml);
};
const itemBodyOf = (template: string) => /<qti-item-body[^>]*>/.exec(template)?.[0] ?? '';

describe('a score, maximum or scaled score that is not finite', () => {
  test.each(['NaN', 'INF', '-INF'])('submitResponse throws for a SCORE of %s, leaving the state unchanged', async (value) => {
    const xml = scored(value);
    const { state } = await beginAttempt(xml);
    const before = structuredClone(state);
    await expect(submitValues({ RESPONSE: 'B' }, state, xml)).rejects.toThrow(`SCORE must be a finite number, got ${value}`);
    expect(state).toEqual(before);
  });

  test.each(['NaN', 'INF', '-INF'])('beginAttempt and renderPreview throw for a SCORE that starts as %s', async (value) => {
    const xml = item(response('string') + outcome('SCORE', 'float', value) + outcome('MAXSCORE', 'float', '1'), '');
    await expect(beginAttempt(xml)).rejects.toThrow(`SCORE must be a finite number, got ${value}`);
    await expect(renderPreview(xml)).rejects.toThrow(`SCORE must be a finite number, got ${value}`);
  });

  test.each(['NaN', 'INF'])('a MAXSCORE of %s throws, from beginAttempt, renderPreview and submitResponse', async (value) => {
    const message = `MAXSCORE must be a finite number, got ${value}`;
    const xml = scored('1', outcome('MAXSCORE', 'float', value));
    await expect(beginAttempt(xml)).rejects.toThrow(message);
    await expect(renderPreview(xml)).rejects.toThrow(message);

    // One that becomes so during processing
    const set2 = item(
      response('string') + outcome('SCORE', 'float') + outcome('MAXSCORE', 'float', '1'),
      processing(set('outcome-value', 'SCORE', base('float', '1')) + set('outcome-value', 'MAXSCORE', base('float', value)))
    );
    const { state } = await beginAttempt(set2);
    await expect(submitValues({ RESPONSE: 'B' }, state, set2)).rejects.toThrow(message);
  });

  test.each(['NaN', 'INF'])('a MAXSCORE of %s throws for an item that sets no SCORE', async (value) => {
    await expect(beginAttempt(item(response('string') + outcome('MAXSCORE', 'float', value), ''))).rejects.toThrow('MAXSCORE must be');
  });

  describe('a declared maximum that is not valid throws as the attempt begins and in a preview', () => {
    const maxScore = (attributes: string, value = '2') =>
      `<qti-outcome-declaration identifier="MAXSCORE" ${attributes}><qti-default-value><qti-value>${value}</qti-value></qti-default-value></qti-outcome-declaration>`;
    test.each([
      ['a normal-maximum of NaN', outcome('SCORE', 'float', undefined, 'normal-maximum="NaN"'), 'normal-maximum must be a positive number, got "NaN"'],
      ['a normal-maximum of INF', outcome('SCORE', 'float', undefined, 'normal-maximum="INF"'), 'normal-maximum must be a positive number, got "INF"'],
      ['a normal-maximum of 0', outcome('SCORE', 'float', undefined, 'normal-maximum="0"'), 'normal-maximum must be a positive number, got "0"'],
      ['a negative normal-maximum', outcome('SCORE', 'float', undefined, 'normal-maximum="-2"'), 'normal-maximum must be a positive number, got "-2"'],
      ['a normal-maximum that is not a number', outcome('SCORE', 'float', undefined, 'normal-maximum="1 pt"'), 'normal-maximum must be a positive number, got "1 pt"'],
      ['a bad normal-maximum beside a MAXSCORE', outcome('SCORE', 'float', undefined, 'normal-maximum="0"') + outcome('MAXSCORE', 'float', '1'), 'normal-maximum must be a positive number'],
      ['a bad normal-maximum on another outcome', outcome('SCORE', 'float') + outcome('OTHER', 'float', undefined, 'normal-maximum="-1"'), 'normal-maximum must be a positive number'],
      ['a MAXSCORE declared as a string', outcome('SCORE', 'float') + maxScore('cardinality="single" base-type="string"'), 'MAXSCORE must be a single float or integer, but is declared single string'],
      ['a MAXSCORE with multiple cardinality', outcome('SCORE', 'float') + maxScore('cardinality="multiple" base-type="float"'), 'MAXSCORE must be a single float or integer, but is declared multiple float'],
    ])('%s', async (_, declarations, message) => {
      const xml = item(response('string') + declarations, setScoreTo('1'));
      await expect(beginAttempt(xml)).rejects.toThrow(message);
      await expect(renderPreview(xml)).rejects.toThrow(message);
    });

    test('an integer MAXSCORE is fine', async () => {
      const xml = item(response('string') + outcome('SCORE', 'float') + maxScore('cardinality="single" base-type="integer"'), setScoreTo('1'));
      expect((await submit(xml)).state.score).toMatchObject({ raw: 1, max: 2 });
    });
  });

  test('a MAXSCORE that is NULL falls through to the declared maximum', async () => {
    const xml = item(
      response('string') + outcome('SCORE', 'float', undefined, 'normal-maximum="2"') + outcome('MAXSCORE', 'float', ''),
      setScoreTo('1')
    );
    expect((await submit(xml)).state.score).toMatchObject({ raw: 1, max: 2, scaled: 0.5 });
  });

  test('a score that adds up out of range throws, whatever the maximum', async () => {
    const huge = outcome('A', 'float', '1e308') + outcome('B', 'float', '1e308');
    const sum = item(
      response('string') + outcome('SCORE', 'float') + huge,
      processing(set('outcome-value', 'SCORE', '<qti-sum><qti-variable identifier="A"/><qti-variable identifier="B"/></qti-sum>'))
    );
    await expect(submit(sum)).rejects.toThrow('SCORE must be a finite number, got INF');
  });

  test('a scaled score out of range throws', async () => {
    await expect(submit(scored('1e308', outcome('MAXSCORE', 'float', '1e-5')))).rejects.toThrow('The scaled score must be a finite number, got INF');
  });

  describe('when the maximum is not known', () => {
    const unknown = (attributes = '', value?: string) =>
      item(response('string') + outcome('SCORE', 'float', value, attributes), value === undefined ? setScoreTo('1') : '');

    test.each(['NaN', 'INF', '-INF'])('a SCORE of %s throws from begin, preview and submit', async (value) => {
      const message = `SCORE must be a finite number, got ${value}`;
      for (const attributes of ['', 'external-scored="human"']) {
        const starting = unknown(attributes, value);
        await expect(beginAttempt(starting)).rejects.toThrow(message);
        await expect(renderPreview(starting)).rejects.toThrow(message);

        const setting = item(response('string') + outcome('SCORE', 'float', undefined, attributes), setScoreTo(value));
        await expect(submit(setting)).rejects.toThrow(message);
      }
    });

    test('a finite SCORE gives no score and no error', async () => {
      expect((await submit(unknown())).state.score).toBeNull();
    });
  });

  test('a mapping that gives an unlisted choice a value that is not a number throws for that answer only', async () => {
    const xml = item(
      `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
        <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
        <qti-mapping default-value=""><qti-map-entry map-key="A" mapped-value="1"/></qti-mapping>
      </qti-response-declaration>` + outcome('SCORE', 'float'),
      processing(set('outcome-value', 'SCORE', '<qti-map-response identifier="RESPONSE"/>')),
      `<qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
         <qti-simple-choice identifier="A">A</qti-simple-choice><qti-simple-choice identifier="B">B</qti-simple-choice>
       </qti-choice-interaction>`
    );
    // Its maximum is no guess, so the item begins and the score is null
    await renderPreview(xml);
    const { state } = await beginAttempt(xml);
    await expect(submitValues({ RESPONSE: 'B' }, state, xml)).rejects.toThrow('SCORE must be a finite number, got NaN');
    expect((await submitValues({ RESPONSE: 'A' }, state, xml)).state).toMatchObject({ completionStatus: 'completed', score: null });
  });

  describe('a mapping with a value that isn\'t finite', () => {
    const mapping = (defaultValue: string, b: string) =>
      `<qti-mapping default-value="${defaultValue}"><qti-map-entry map-key="A" mapped-value="1"/><qti-map-entry map-key="B" mapped-value="${b}"/></qti-mapping>`;
    const mapped = (defaultValue = '0', b = 'INF', attributes = '') => response('identifier', correct + mapping(defaultValue, b)) + outcome('SCORE', 'float', undefined, attributes);
    const choices = `<qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice><qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>`;
    const matched = (to: string, otherwise: string) => processing(
      `<qti-response-condition><qti-response-if><qti-match><qti-variable identifier="RESPONSE"/><qti-correct identifier="RESPONSE"/></qti-match>${set('outcome-value', to, base('float', '1'))}</qti-response-if>
        <qti-response-else>${set('outcome-value', to, base('float', otherwise))}</qti-response-else></qti-response-condition>`
    );
    const map = '<qti-map-response identifier="RESPONSE"/>';
    const submitChoice = async (xml: string, identifier: string) => {
      const { state } = await beginAttempt(xml);
      return submitValues({ RESPONSE: identifier }, state, xml);
    };
    const matchCorrect = '<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>';

    // The score for the right answer A and the wrong answer B
    const matchCorrectScores = [{ raw: 1, min: 0, max: 1, scaled: 1 }, { raw: 0, min: 0, max: 1, scaled: 0 }];
    test.each([
      ['a SCORE set by a condition', item(mapped(), matched('SCORE', '0'), choices), [null, null]],
      ['no SCORE', item(response('identifier', correct + mapping('0', 'INF')), '', choices), [null, null]],
      ['a mapping that only feeds another outcome', item(mapped() + outcome('X', 'float'), processing(set('outcome-value', 'X', map)), choices), [null, null]],
      ['the match_correct template', item(mapped(), matchCorrect, choices), matchCorrectScores],
      ['the match_correct template and a default that isn\'t a number', item(mapped('', '0'), matchCorrect, choices), matchCorrectScores],
    ])('%s begins and completes, with the score the item gives', async (_, xml, scores) => {
      for (const [index, choice] of ['A', 'B'].entries()) {
        const { state } = await submitChoice(xml, choice);
        expect(state.completionStatus).toBe('completed');
        expect(state.score).toEqual(scores[index]);
        expect(state.pendingManualScoring).toBeUndefined();
      }
    });

    test('a human-scored item begins and completes, awaiting scoring with no maximum', async () => {
      const xml = item(mapped('0', 'INF', 'external-scored="human"'), '', choices);
      expect((await submitChoice(xml, 'A')).state).toMatchObject({ completionStatus: 'completed', score: null, pendingManualScoring: { maxScore: null } });
    });

    test.each([
      ['the map_response template', item(mapped(), '<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>', choices)],
      ['a SCORE set from the mapping by a condition', item(mapped(), matched('SCORE', '0').replace(base('float', '0'), map), choices)],
    ])('%s, when the score reads it, begins, completes with no score, and throws for the answer that isn\'t finite', async (_, xml) => {
      expect((await submitChoice(xml, 'A')).state).toMatchObject({ completionStatus: 'completed', score: null });
      await expect(submitChoice(xml, 'B')).rejects.toThrow('SCORE must be a finite number, got INF');
    });
  });

  test('a maximum of 0 works, scaling to 0', async () => {
    const { state } = await submit(scored('0', outcome('MAXSCORE', 'float', '0')));
    expect(state.score).toEqual({ raw: 0, min: 0, max: 0, scaled: 0 });
  });

  describe('setScore', () => {
    const humanScored = (attributes: string) =>
      item(response('string') + outcome('SCORE', 'float', undefined, `external-scored="human" ${attributes}`), '');

    test.each([NaN, Infinity, -Infinity])('throws for %s, with a known maximum or not', async (value) => {
      for (const attributes of ['normal-maximum="2"', '']) {
        const xml = humanScored(attributes);
        const { state } = await submit(xml);
        const before = structuredClone(state);
        await expect(setScore(value, '', state, xml)).rejects.toThrow('SCORE must be a finite number');
        expect(state).toEqual(before);
        expect((await setScore(1, '', state, xml)).state.variables.SCORE).toEqual({ base: { float: 1 } });
      }
    });

    test('throws when the scaled score isn\'t finite', async () => {
      const xml = humanScored('normal-maximum="1e-5"');
      const { state } = await submit(xml);
      await expect(setScore(1e308, '', state, xml)).rejects.toThrow('The scaled score must be a finite number');
    });

    describe('a score outside the range the maximum allows', () => {
      const withMaximum = (maximum: string | null) =>
        humanScored(maximum === null ? '' : `normal-maximum="${maximum}"`);
      const scoreWith = async (xml: string, score: number) => {
        const { state } = await submit(xml);
        return setScore(score, '', state, xml);
      };

      test('is refused, naming both numbers, and leaves the state unchanged', async () => {
        const xml = withMaximum('2');
        const { state } = await submit(xml);
        const before = structuredClone(state);
        await expect(setScore(3, '', state, xml)).rejects.toThrow('The score 3 is above the maximum score 2');
        await expect(setScore(-2.5, '', state, xml)).rejects.toThrow('The score -2.5 is below the minimum score -2');
        expect(state).toEqual(before);
      });

      test('is fine when equal to the maximum, including after rounding', async () => {
        expect((await scoreWith(withMaximum('2'), 2)).state.score).toMatchObject({ raw: 2, max: 2, scaled: 1 });
        expect((await scoreWith(withMaximum('0.3'), 0.1 + 0.2)).state.score).toMatchObject({ raw: 0.3, max: 0.3, scaled: 1 });
      });

      test('is fine when negative but not below the negative of the maximum, including after rounding', async () => {
        expect((await scoreWith(withMaximum('2'), -1)).state.score).toMatchObject({ raw: -1, max: 2, scaled: -0.5 });
        expect((await scoreWith(withMaximum('2'), -2)).state.score).toMatchObject({ raw: -2, max: 2, scaled: -1 });
        expect((await scoreWith(withMaximum('0.3'), -(0.1 + 0.2))).state.score).toMatchObject({ raw: -0.3, max: 0.3, scaled: -1 });
      });

      test('has no limits when no maximum is known', async () => {
        expect((await scoreWith(withMaximum(null), 1000)).state.variables.SCORE).toEqual({ base: { float: 1000 } });
        expect((await scoreWith(withMaximum(null), -1000)).state.variables.SCORE).toEqual({ base: { float: -1000 } });
      });

      test('only 0 is fine for a maximum of 0', async () => {
        const xml = item(response('string') + outcome('SCORE', 'float', undefined, 'external-scored="human"') + outcome('MAXSCORE', 'float', '0'), '');
        expect((await scoreWith(xml, 0)).state.score).toEqual({ raw: 0, min: 0, max: 0, scaled: 0 });
        await expect(scoreWith(xml, 1)).rejects.toThrow('The score 1 is above the maximum score 0');
        await expect(scoreWith(xml, -1)).rejects.toThrow('The score -1 is below the minimum score 0');
      });

      test('only limits setScore, not a SCORE response processing sets', async () => {
        for (const raw of [5, -5]) {
          const xml = item(response('string') + outcome('SCORE', 'float') + outcome('MAXSCORE', 'float', '1'), setScoreTo(String(raw)));
          expect((await submit(xml)).state.score).toMatchObject({ raw, max: 1 });
        }
      });
    });

    test('throws when the maximum isn\'t finite', async () => {
      const xml = item(response('string') + outcome('SCORE', 'float', undefined, 'external-scored="human"') + outcome('MAXSCORE', 'float', '2'), '');
      const { state } = await submit(xml);
      await expect(setScore(1, '', { ...state, variables: { ...state.variables, MAXSCORE: { base: { float: 'INF' } } } }, xml)).rejects.toThrow('MAXSCORE must be a finite number');
    });
  });
});

describe('an item a person scores, with no maximum', () => {
  const humanScored = item(response('string') + outcome('SCORE', 'float', undefined, 'external-scored="human"'), '');

  test('awaits scoring, with no score and no maximum', async () => {
    const { state } = await submit(humanScored);
    expect(state).toMatchObject({ completionStatus: 'completed', score: null, pendingManualScoring: { maxScore: null } });
  });

  test('takes the score setScore gives, and leaves the score null', async () => {
    const { state } = await submit(humanScored);
    const scoredState = (await setScore(3, 'Good', state, humanScored)).state;
    expect(scoredState).toMatchObject({ score: null, comments: 'Good', variables: { SCORE: { base: { float: 3 } } } });
    expect(scoredState.pendingManualScoring).toBeUndefined();
  });

  test('ends its attempt at the first completed try, however many tries are allowed', async () => {
    const { state, tryConsumed } = await submit(humanScored, { maxTries: 3 });
    expect(tryConsumed).toBe(true);
    expect(state).toMatchObject({ triesUsed: 1, triesRemaining: 0, pendingManualScoring: { maxScore: null } });
    expect(state.retryVerdict).toBeUndefined();
  });

  test('is not judged as a whole once scored, by the choice alone', async () => {
    const mixed = item(
      response('identifier', correct) + '<qti-response-declaration identifier="ESSAY" cardinality="single" base-type="string"/>'
        + outcome('SCORE', 'float', undefined, 'external-scored="human"'),
      '',
      `<qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
         <qti-simple-choice identifier="A">A</qti-simple-choice><qti-simple-choice identifier="B">B</qti-simple-choice>
       </qti-choice-interaction>
       <qti-extended-text-interaction response-identifier="ESSAY"/>`
    );
    const options = { showEvaluation: 'correctness' } as const;
    const { state } = await beginAttempt(mixed, undefined, options);
    const submitted = await submitValues({ RESPONSE: 'B', ESSAY: 'x' }, state, mixed);
    const final = await setScore(2, '', submitted.state, mixed);
    expect(itemBodyOf(final.template)).not.toContain('data-cutie-evaluation');
  });

  test('setScore throws for an item that declares no SCORE', async () => {
    const xml = item(response('string'), '');
    const { state } = await submit(xml);
    await expect(setScore(1, '', state, xml)).rejects.toThrow('The item doesn\'t declare the variable "SCORE"');
  });

  test('an item that sets no SCORE completes with no score and no flag', async () => {
    const { state } = await submit(item(response('string'), ''));
    expect(state).toMatchObject({ completionStatus: 'completed', score: null });
    expect(state.pendingManualScoring).toBeUndefined();
  });

  test('an automatically scored item with no known maximum has no score and no flag', async () => {
    const { state } = await submit(item(response('string') + outcome('SCORE', 'float'), setScoreTo('1')));
    expect(state.score).toBeNull();
    expect(state.pendingManualScoring).toBeUndefined();
  });
});
