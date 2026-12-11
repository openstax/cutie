// spell-checker: ignore FIRSTDOOR PRIZEDOOR hottext
import { afterEach, describe, expect, test, vi } from 'vitest';
// Test fixtures only: example app items that exercise NULL handling
import * as hottextHighlightFindings from '../../cutie-example/src/example-items/hottext-highlight-findings.js';
import * as adaptiveMontyHall from '../../cutie-example/src/example-items/spec-adaptive-monty-hall.js';
import { type AttemptResult, beginAttempt, submitResponse } from './index.js';

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * The spec's Monty Hall item uses multiple, delete, member, random, not,
 * is-null, and and match over outcomes that start out NULL, so playing it
 * through guards how those operators treat NULL.
 */
describe('Adaptive - Monty Hall plays through', () => {
  const item = adaptiveMontyHall.item;

  /** Begins an attempt with the prize behind DoorA (qti-random picks the first door) */
  async function begin(): Promise<AttemptResult> {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const result = await beginAttempt(item);
    expect(result.state.variables.PRIZEDOOR).toBe('DoorA');
    return result;
  }

  test('switching doors wins the prize and the right strategy scores 3', async () => {
    let result = await begin();

    result = await submitResponse({ DOOR: 'DoorB' }, result.state, item);
    expect(result.state.variables).toMatchObject({
      STORY: 'tempter',
      FIRSTDOOR: 'DoorB',
      REVEALED: 'DoorC',
      GOATS: ['DoorC'],
      CLOSED: ['DoorA', 'DoorB'],
    });
    expect(result.state.completionStatus).toBe('incomplete');

    result = await submitResponse({ DOOR: 'DoorA' }, result.state, item);
    expect(result.state.variables).toMatchObject({
      STORY: 'prize',
      PRIZE: 'DoorA',
      CLOSED: ['DoorB'],
      FEEDBACK: 'poser',
      SCORE: 1,
    });
    expect(result.state.completionStatus).toBe('incomplete');

    result = await submitResponse({ RESPONSE: 'switchStrategy' }, result.state, item);
    expect(result.state.variables).toMatchObject({ FEEDBACK: 'switchStrategy', SCORE: 3 });
    expect(result.state.completionStatus).toBe('completed');
    expect(result.state.score?.raw).toBe(3);
  });

  test('sticking with the first door finds a goat and the wrong strategy scores 0', async () => {
    let result = await begin();

    result = await submitResponse({ DOOR: 'DoorB' }, result.state, item);
    result = await submitResponse({ DOOR: 'DoorB' }, result.state, item);
    expect(result.state.variables).toMatchObject({
      STORY: 'goat',
      GOATS: ['DoorC', 'DoorB'],
      CLOSED: ['DoorA'],
      FEEDBACK: 'poser',
      SCORE: 0,
    });
    expect(result.state.completionStatus).toBe('incomplete');

    result = await submitResponse({ RESPONSE: 'stickStrategy' }, result.state, item);
    expect(result.state.variables).toMatchObject({ FEEDBACK: 'stickStrategy', SCORE: 0 });
    expect(result.state.completionStatus).toBe('completed');
    expect(result.state.score?.raw).toBe(0);
  });

  test('choosing the prize door first reveals one of the other doors at random', async () => {
    let result = await begin();

    result = await submitResponse({ DOOR: 'DoorA' }, result.state, item);
    expect(result.state.variables).toMatchObject({
      STORY: 'tempter',
      REVEALED: 'DoorB',
      GOATS: ['DoorB'],
      CLOSED: ['DoorA', 'DoorC'],
    });
  });

  test('a blank first turn leaves the story where it was', async () => {
    let result = await begin();

    result = await submitResponse({}, result.state, item);
    expect(result.state.variables.STORY).toBe('openingGambit');
    expect(result.state.completionStatus).toBe('incomplete');
  });
});

describe('blank submissions score 0 instead of failing', () => {
  test('Hottext Interaction - Highlight Critical Findings (qti-container-size of a NULL response)', async () => {
    const item = hottextHighlightFindings.item;
    const result = await submitResponse({}, (await beginAttempt(item)).state, item);

    expect(result.state.variables.SCORE).toBe(0);
    expect(result.state.completionStatus).toBe('completed');
  });

  test('per-choice feedback on a multiple response (qti-member of a NULL response)', async () => {
    // The response processing the editor generates for a multiple-response
    // choice interaction with feedback on each choice
    const item = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  identifier="per-choice-feedback" title="Per-choice feedback" adaptive="false" time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>choice_A</qti-value>
      <qti-value>choice_B</qti-value>
    </qti-correct-response>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-outcome-declaration identifier="MAXSCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>1</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="multiple" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
      <qti-simple-choice identifier="choice_A">A</qti-simple-choice>
      <qti-simple-choice identifier="choice_B">B</qti-simple-choice>
      <qti-simple-choice identifier="choice_C">C</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-correct identifier="RESPONSE"/>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
      <qti-response-else>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">0</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-else>
    </qti-response-condition>
    <qti-response-condition>
      <qti-response-if>
        <qti-member>
          <qti-base-value base-type="identifier">choice_C</qti-base-value>
          <qti-variable identifier="RESPONSE"/>
        </qti-member>
        <qti-set-outcome-value identifier="FEEDBACK">
          <qti-multiple>
            <qti-variable identifier="FEEDBACK"/>
            <qti-base-value base-type="identifier">feedback_C</qti-base-value>
          </qti-multiple>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;
    const result = await submitResponse({}, (await beginAttempt(item)).state, item);

    expect(result.state.variables.SCORE).toBe(0);
    expect(result.state.variables.FEEDBACK).toBeUndefined();
    expect(result.state.completionStatus).toBe('completed');
  });
});

describe('NULL conditions in response processing', () => {
  function itemWith(declaration: string, condition: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  identifier="null-condition" title="NULL condition" adaptive="false" time-dependent="false">
  ${declaration}
  <qti-outcome-declaration identifier="BRANCH" cardinality="single" base-type="identifier"/>
  <qti-item-body><p>Item</p></qti-item-body>
  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        ${condition}
        <qti-set-outcome-value identifier="BRANCH"><qti-base-value base-type="identifier">if</qti-base-value></qti-set-outcome-value>
      </qti-response-if>
      <qti-response-else>
        <qti-set-outcome-value identifier="BRANCH"><qti-base-value base-type="identifier">else</qti-base-value></qti-set-outcome-value>
      </qti-response-else>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;
  }

  test('a NULL qti-response-if condition falls through to qti-response-else', async () => {
    const item = itemWith(
      '<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="boolean"/>',
      '<qti-variable identifier="RESPONSE"/>'
    );
    const result = await submitResponse({}, (await beginAttempt(item)).state, item);

    expect(result.state.variables.BRANCH).toBe('else');
  });

  test('a blank float text entry stays an empty string, and qti-lt of it is NULL', async () => {
    const item = itemWith(
      '<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>',
      '<qti-lt><qti-variable identifier="RESPONSE"/><qti-base-value base-type="float">1</qti-base-value></qti-lt>'
    );
    const result = await submitResponse({ RESPONSE: '' }, (await beginAttempt(item)).state, item);

    expect(result.state.variables.RESPONSE).toBe('');
    expect(result.state.variables.BRANCH).toBe('else');
  });
});
