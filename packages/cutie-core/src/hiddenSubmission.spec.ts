import { describe, expect, test } from 'vitest';
import { plainValues, submitValues } from './testing/plainValues.js';
import { beginAttempt, type DeliveryOptions, ResponseValidationError } from './index.js';

const NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const item = (body: string, { declarations = '', processing = '', adaptive = false } = {}) => `
  <qti-assessment-item xmlns="${NS}" identifier="hidden" title="Hidden" adaptive="${adaptive}" time-dependent="false">
    <qti-response-declaration identifier="FIRST" cardinality="single" base-type="identifier"/>
    <qti-response-declaration identifier="SECOND" cardinality="single" base-type="identifier"/>
    ${declarations}
    <qti-item-body>${body}</qti-item-body>
    ${processing}
  </qti-assessment-item>`;

/** A choice interaction that needs a response */
const choice = (responseIdentifier: string) => `
  <qti-choice-interaction response-identifier="${responseIdentifier}" min-choices="1" max-choices="1">
    <qti-simple-choice identifier="A">A</qti-simple-choice>
    <qti-simple-choice identifier="B">B</qti-simple-choice>
  </qti-choice-interaction>`;

const block = (tag: string, attributes: string, content: string) =>
  `<${tag} ${attributes}><qti-content-body>${content}</qti-content-body></${tag}>`;

const feedback = (identifier: string, content: string) =>
  block('qti-feedback-block', `outcome-identifier="STEP" show-hide="show" identifier="${identifier}"`, content);

const templateBlock = (identifier: string, content: string) =>
  block('qti-template-block', `template-identifier="SHOWN" show-hide="show" identifier="${identifier}"`, content);

/** The template variable template-controlled content is shown by, holding "on" */
const SHOWN = `
  <qti-template-declaration identifier="SHOWN" cardinality="single" base-type="identifier">
    <qti-default-value><qti-value>on</qti-value></qti-default-value>
  </qti-template-declaration>`;

/**
 * An adaptive item of two steps, each asking its own question: the first
 * submission shows the second step in place of the first, and the next
 * completes the item
 */
const twoSteps = item(feedback('one', choice('FIRST')) + feedback('two', choice('SECOND')), {
  adaptive: true,
  declarations: `
    <qti-outcome-declaration identifier="STEP" cardinality="single" base-type="identifier">
      <qti-default-value><qti-value>one</qti-value></qti-default-value>
    </qti-outcome-declaration>
    <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
    <qti-outcome-declaration identifier="MAXSCORE" cardinality="single" base-type="float">
      <qti-default-value><qti-value>1</qti-value></qti-default-value>
    </qti-outcome-declaration>`,
  processing: `
    <qti-response-processing>
      <qti-response-condition>
        <qti-response-if>
          <qti-match><qti-variable identifier="STEP"/><qti-base-value base-type="identifier">one</qti-base-value></qti-match>
          <qti-set-outcome-value identifier="STEP"><qti-base-value base-type="identifier">two</qti-base-value></qti-set-outcome-value>
        </qti-response-if>
        <qti-response-else>
          <qti-set-outcome-value identifier="completionStatus">
            <qti-base-value base-type="identifier">completed</qti-base-value>
          </qti-set-outcome-value>
        </qti-response-else>
      </qti-response-condition>
    </qti-response-processing>`,
});

/** The item with A as the correct response of each question */
const withCorrectResponses = (itemXml: string) => itemXml.replace(
  /(<qti-response-declaration[^>]*)\/>/g,
  '$1><qti-correct-response><qti-value>A</qti-value></qti-correct-response></qti-response-declaration>'
);

/** Submits each response in turn to a new attempt */
async function submitAll(itemXml: string, submissions: Record<string, unknown>[], options?: DeliveryOptions) {
  let result = await beginAttempt(itemXml, undefined, options);
  for (const submission of submissions) {
    result = await submitValues(submission, result.state, itemXml);
  }
  return result;
}

const rejects = (submitted: Promise<unknown>) => expect(submitted).rejects.toThrow(ResponseValidationError);

describe('an interaction in feedback', () => {
  test('needs no response while it is hidden', async () => {
    const { state } = await submitAll(twoSteps, [{ FIRST: 'A' }]);
    expect(plainValues(state.variables).STEP).toBe('two');
  });

  test('is held to its constraints once it is shown', async () => {
    await rejects(submitAll(twoSteps, [{ FIRST: 'A' }, {}]));
    const { state } = await submitAll(twoSteps, [{ FIRST: 'A' }, { SECOND: 'B' }]);
    expect(state.completionStatus).toBe('completed');
  });

  test('takes no response before it is shown', async () => {
    await rejects(submitAll(twoSteps, [{ FIRST: 'A', SECOND: 'B' }]));
  });

  test('keeps the response given before it was hidden', async () => {
    const { state } = await submitAll(twoSteps, [{ FIRST: 'A' }, { SECOND: 'B' }]);
    expect(plainValues(state.variables).FIRST).toBe('A');
    await rejects(submitAll(twoSteps, [{ FIRST: 'A' }, { FIRST: 'B', SECOND: 'B' }]));
    await rejects(submitAll(twoSteps, [{ FIRST: 'A' }, { FIRST: 'A', SECOND: 'B' }]));
    await rejects(submitAll(twoSteps, [{ FIRST: 'A' }, { FIRST: null, SECOND: 'B' }]));
  });

  test.each([null, '', []])('takes no response of %j while it is hidden, though it holds none', async (empty) => {
    await rejects(submitAll(twoSteps, [{ FIRST: 'A', SECOND: empty }]));
  });

  test('keeps its declared default until it is shown', async () => {
    const withDefault = twoSteps.replace(
      '<qti-response-declaration identifier="SECOND" cardinality="single" base-type="identifier"/>',
      `<qti-response-declaration identifier="SECOND" cardinality="single" base-type="identifier">
        <qti-default-value><qti-value>B</qti-value></qti-default-value>
      </qti-response-declaration>`
    );
    const { template } = await submitAll(withDefault, [{ FIRST: 'A' }]);
    expect(template).toMatch(/<qti-default-value[^>]*>\s*<qti-value[^>]*>B</);
  });

  test('is hidden again on a fresh try', async () => {
    const firstTry = [{ FIRST: 'A' }, { SECOND: 'B' }];
    const { state } = await submitAll(twoSteps, [...firstTry, { FIRST: 'B' }], { maxTries: 2 });
    expect(state.triesUsed).toBe(1);
    expect(plainValues(state.variables)).toMatchObject({ FIRST: 'B', STEP: 'two' });
    await rejects(submitAll(twoSteps, [...firstTry, { FIRST: 'B', SECOND: 'B' }], { maxTries: 2 }));
  });
});

describe('an interaction in withheld feedback', () => {
  const appearsWhenDone = (scoring: string) => item(choice('FIRST') + feedback('done', choice('SECOND')), {
    declarations: `
      <qti-outcome-declaration identifier="STEP" cardinality="single" base-type="identifier"/>
      ${scoring}`,
    processing: `
      <qti-response-processing>
        <qti-set-outcome-value identifier="STEP"><qti-base-value base-type="identifier">done</qti-base-value></qti-set-outcome-value>
      </qti-response-processing>`,
  });

  test('needs no response when editing one that awaits manual scoring', async () => {
    const essay = appearsWhenDone(
      '<qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float" external-scored="human" normal-maximum="1"/>'
    );
    const edit = [{ FIRST: 'A' }, { FIRST: 'B' }];
    const { state } = await submitAll(essay, edit, { showFeedback: false });
    expect(state.pendingManualScoring).toEqual({ maxScore: 1 });
    expect(plainValues(state.variables)).toMatchObject({ FIRST: 'B' });
    await rejects(submitAll(essay, edit, { showFeedback: true }));
  });

  test('counts the same in the verdicts of a retry and of the finished attempt', async () => {
    const judged = withCorrectResponses(appearsWhenDone(''));
    const options = { showFeedback: false, showEvaluation: 'correctness', maxTries: 2 } as const;
    const retry = await submitAll(judged, [{ FIRST: 'A' }], options);
    expect(retry.state.retryVerdict).toBe('partial');
    const finished = await submitAll(judged, [{ FIRST: 'A' }, { FIRST: 'A' }], options);
    expect(finished.state.withheldFeedback).toHaveLength(1);
    expect(finished.template).toContain('data-cutie-evaluation="partial"');
  });
});

describe('an interaction in a template block', () => {
  const withBlock = (identifier: string) =>
    item(choice('FIRST') + templateBlock(identifier, choice('SECOND')), { declarations: SHOWN });

  test('needs and takes no response when hidden', async () => {
    const { state } = await submitAll(withBlock('off'), [{ FIRST: 'A' }]);
    expect(state.completionStatus).toBe('completed');
    await rejects(submitAll(withBlock('off'), [{ FIRST: 'A', SECOND: 'A' }]));
    await rejects(submitAll(withBlock('off'), [{ FIRST: 'A', SECOND: null }]));
  });

  test('is held to its constraints when shown', async () => {
    await rejects(submitAll(withBlock('on'), [{ FIRST: 'A' }]));
    const { state } = await submitAll(withBlock('on'), [{ FIRST: 'A', SECOND: 'A' }]);
    expect(state.completionStatus).toBe('completed');
  });
});

test('an interaction in a rubric block for scorers needs no response, and is not judged', async () => {
  const rubric = block('qti-rubric-block', 'view="scorer" use="scoring"', choice('SECOND'));
  const judged = withCorrectResponses(item(choice('FIRST') + rubric));
  const { template } = await submitAll(judged, [{ FIRST: 'A' }], { showEvaluation: 'correctness' });
  expect(template).toContain('data-cutie-evaluation="correct"');
});

test('where a template shows one of two interactions bound to a response, its constraints apply', async () => {
  const shared = item(
    templateBlock('off', choice('FIRST')) + templateBlock('on', choice('FIRST').replace('min-choices="1"', '')),
    { declarations: SHOWN }
  );
  const { state } = await submitAll(shared, [{ FIRST: null }]);
  expect(state.completionStatus).toBe('completed');
  const answered = await submitAll(shared, [{ FIRST: 'A' }]);
  expect(plainValues(answered.state.variables).FIRST).toBe('A');
});

describe('a response core does not check', () => {
  test('is accepted when no interaction collects it', async () => {
    const { state } = await submitAll(item(choice('FIRST')), [{ FIRST: 'A', SECOND: 'A' }]);
    expect(plainValues(state.variables).SECOND).toBe('A');
  });

  test.each(['on', 'off'])('is accepted from an interaction core does not know, in a template block that is %s', async (identifier) => {
    const ended = templateBlock(identifier, '<qti-end-attempt-interaction response-identifier="HINT" title="Hint"/>');
    const hint = '<qti-response-declaration identifier="HINT" cardinality="single" base-type="boolean"/>';
    const { state } = await submitAll(item(choice('FIRST') + ended, { declarations: SHOWN + hint }), [{ FIRST: 'A', HINT: false }]);
    expect(plainValues(state.variables).HINT).toBe(false);
  });
});

describe('a pair naming a choice or target hidden by template processing', () => {
  const PAIRS = `${SHOWN}<qti-response-declaration identifier="PAIRS" cardinality="multiple" base-type="directedPair"/>`;
  const hidden = 'template-identifier="SHOWN" show-hide="show"';

  const gapMatch = item(`
    <qti-gap-match-interaction response-identifier="PAIRS" max-associations="0">
      <qti-gap-text identifier="on" match-max="0" ${hidden}>on</qti-gap-text>
      <qti-gap-text identifier="off" match-max="0" ${hidden}>off</qti-gap-text>
      <p><qti-gap identifier="G1"/><qti-gap identifier="G2" ${hidden}/></p>
    </qti-gap-match-interaction>`, { declarations: PAIRS });

  const match = item(`
    <qti-match-interaction response-identifier="PAIRS" max-associations="0">
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="on" match-max="0" ${hidden}>on</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="off" match-max="0" ${hidden}>off</qti-simple-associable-choice>
      </qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="G1" match-max="0">G1</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="G2" match-max="0" ${hidden}>G2</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>`, { declarations: PAIRS });

  test.each([['gap match', gapMatch], ['match', match]])('is rejected for %s', async (_name, itemXml) => {
    const { state } = await submitAll(itemXml, [{ PAIRS: ['on G1'] }]);
    expect(plainValues(state.variables).PAIRS).toEqual(['on G1']);
    await rejects(submitAll(itemXml, [{ PAIRS: ['off G1'] }]));
    await rejects(submitAll(itemXml, [{ PAIRS: ['on G2'] }]));
  });
});
