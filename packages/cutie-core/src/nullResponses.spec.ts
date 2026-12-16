// spell-checker: ignore FIRSTDOOR PRIZEDOOR hottext
import { afterEach, describe, expect, test, vi } from 'vitest';
// Test fixtures only: example app items that exercise NULL handling
import * as hottextHighlightFindings from '../../cutie-example/src/example-items/hottext-highlight-findings.js';
import * as adaptiveMontyHall from '../../cutie-example/src/example-items/spec-adaptive-monty-hall.js';
import { plainValues, submitValues } from './testing/plainValues.js';
import { type AttemptResult, beginAttempt, setScore } from './index.js';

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
    expect(plainValues(result.state.variables).PRIZEDOOR).toBe('DoorA');
    return result;
  }

  test('switching doors wins the prize and the right strategy scores 3', async () => {
    let result = await begin();

    result = await submitValues({ DOOR: 'DoorB' }, result.state, item);
    expect(plainValues(result.state.variables)).toMatchObject({
      STORY: 'tempter',
      FIRSTDOOR: 'DoorB',
      REVEALED: 'DoorC',
      GOATS: ['DoorC'],
      CLOSED: ['DoorA', 'DoorB'],
    });
    expect(result.state.completionStatus).toBe('incomplete');

    result = await submitValues({ DOOR: 'DoorA' }, result.state, item);
    expect(plainValues(result.state.variables)).toMatchObject({
      STORY: 'prize',
      PRIZE: 'DoorA',
      CLOSED: ['DoorB'],
      FEEDBACK: 'poser',
      SCORE: 1,
    });
    expect(result.state.completionStatus).toBe('incomplete');

    result = await submitValues({ RESPONSE: 'switchStrategy' }, result.state, item);
    expect(plainValues(result.state.variables)).toMatchObject({ FEEDBACK: 'switchStrategy', SCORE: 3 });
    expect(result.state.completionStatus).toBe('completed');
    expect(result.state.score?.raw).toBe(3);
  });

  test('sticking with the first door finds a goat and the wrong strategy scores 0', async () => {
    let result = await begin();

    result = await submitValues({ DOOR: 'DoorB' }, result.state, item);
    result = await submitValues({ DOOR: 'DoorB' }, result.state, item);
    expect(plainValues(result.state.variables)).toMatchObject({
      STORY: 'goat',
      GOATS: ['DoorC', 'DoorB'],
      CLOSED: ['DoorA'],
      FEEDBACK: 'poser',
      SCORE: 0,
    });
    expect(result.state.completionStatus).toBe('incomplete');

    result = await submitValues({ RESPONSE: 'stickStrategy' }, result.state, item);
    expect(plainValues(result.state.variables)).toMatchObject({ FEEDBACK: 'stickStrategy', SCORE: 0 });
    expect(result.state.completionStatus).toBe('completed');
    expect(result.state.score?.raw).toBe(0);
  });

  test('choosing the prize door first reveals one of the other doors at random', async () => {
    let result = await begin();

    result = await submitValues({ DOOR: 'DoorA' }, result.state, item);
    expect(plainValues(result.state.variables)).toMatchObject({
      STORY: 'tempter',
      REVEALED: 'DoorB',
      GOATS: ['DoorB'],
      CLOSED: ['DoorA', 'DoorC'],
    });
  });

  test('a blank first turn leaves the story where it was', async () => {
    let result = await begin();

    result = await submitValues({}, result.state, item);
    expect(plainValues(result.state.variables).STORY).toBe('openingGambit');
    expect(result.state.completionStatus).toBe('incomplete');
  });
});

describe('blank submissions score 0 instead of failing', () => {
  test('Hottext Interaction - Highlight Critical Findings (qti-container-size of a NULL response)', async () => {
    const item = hottextHighlightFindings.item;
    const result = await submitValues({}, (await beginAttempt(item)).state, item);

    expect(plainValues(result.state.variables).SCORE).toBe(0);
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
    const result = await submitValues({}, (await beginAttempt(item)).state, item);

    expect(plainValues(result.state.variables).SCORE).toBe(0);
    expect(plainValues(result.state.variables).FEEDBACK).toBeUndefined();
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
    const result = await submitValues({}, (await beginAttempt(item)).state, item);

    expect(plainValues(result.state.variables).BRANCH).toBe('else');
  });

  test('a blank float text entry is NULL, and so is qti-lt of it', async () => {
    const item = itemWith(
      '<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>',
      '<qti-lt><qti-variable identifier="RESPONSE"/><qti-base-value base-type="float">1</qti-base-value></qti-lt>'
    );
    const result = await submitValues({ RESPONSE: '' }, (await beginAttempt(item)).state, item);

    expect(result.state.variables.RESPONSE).toEqual({ base: null });
    expect(plainValues(result.state.variables).BRANCH).toBe('else');
  });
});

/**
 * QTI 3 Information Model §2.2.2.3: an outcome with no default value starts
 * as NULL, unless it is numeric, in which case it starts at 0.
 */
describe('numeric outcomes without a default start at 0', () => {
  // Each submission adds 1 to COUNT, and a correct one adds 1 to SCORE
  const item = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  identifier="zero-start" title="Zero start" adaptive="false" time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-outcome-declaration identifier="MAXSCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>1</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-outcome-declaration identifier="COUNT" cardinality="single" base-type="integer"/>
  <qti-outcome-declaration identifier="LABEL" cardinality="single" base-type="identifier"/>
  <qti-outcome-declaration identifier="COUNTS" cardinality="multiple" base-type="integer"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
  <qti-response-processing>
    <qti-set-outcome-value identifier="COUNT">
      <qti-sum><qti-variable identifier="COUNT"/><qti-base-value base-type="integer">1</qti-base-value></qti-sum>
    </qti-set-outcome-value>
    <qti-response-condition>
      <qti-response-if>
        <qti-match><qti-variable identifier="RESPONSE"/><qti-correct identifier="RESPONSE"/></qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-sum><qti-variable identifier="SCORE"/><qti-base-value base-type="float">1</qti-base-value></qti-sum>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

  test('from the start of the attempt; other outcomes stay NULL', async () => {
    const { state } = await beginAttempt(item);

    expect(plainValues(state.variables).SCORE).toBe(0);
    expect(plainValues(state.variables).COUNT).toBe(0);
    expect(plainValues(state.variables).LABEL).toBeUndefined();
    expect(plainValues(state.variables).COUNTS).toBeUndefined();
    expect(state.score).toMatchObject({ raw: 0, max: 1 });
  });

  test('so qti-sum of one and a number is that number', async () => {
    const result = await submitValues({ RESPONSE: 'A' }, (await beginAttempt(item)).state, item);

    expect(plainValues(result.state.variables).COUNT).toBe(1);
    expect(plainValues(result.state.variables).SCORE).toBe(1);
    expect(result.state.score).toMatchObject({ raw: 1, max: 1 });
  });

  test('again for a fresh try', async () => {
    const begun = await beginAttempt(item, undefined, { maxTries: 2 });

    const retry = await submitValues({ RESPONSE: 'B' }, begun.state, item);
    expect(retry.state.retryVerdict).toBe('incorrect');
    expect(plainValues(retry.state.variables).COUNT).toBe(0);
    expect(plainValues(retry.state.variables).SCORE).toBe(0);

    const result = await submitValues({ RESPONSE: 'A' }, retry.state, item);
    expect(plainValues(result.state.variables).COUNT).toBe(1);
    expect(plainValues(result.state.variables).SCORE).toBe(1);
  });

  test('when human scored, with the score pending until it is set; and again for each submission', async () => {
    // Resubmitting while the score is pending edits the same try, so COUNT
    // starts over only because a non-adaptive item's outcomes reset on each submission
    const essay = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  identifier="essay" title="Essay" adaptive="false" time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"/>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"
    external-scored="human" normal-maximum="5"/>
  <qti-outcome-declaration identifier="COUNT" cardinality="single" base-type="integer"/>
  <qti-item-body><qti-extended-text-interaction response-identifier="RESPONSE"/></qti-item-body>
  <qti-response-processing>
    <qti-set-outcome-value identifier="COUNT">
      <qti-sum><qti-variable identifier="COUNT"/><qti-base-value base-type="integer">1</qti-base-value></qti-sum>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;
    const begun = await beginAttempt(essay);
    expect(plainValues(begun.state.variables).SCORE).toBe(0);

    const first = await submitValues({ RESPONSE: 'An answer' }, begun.state, essay);
    expect(plainValues(first.state.variables).SCORE).toBe(0);
    expect(plainValues(first.state.variables).COUNT).toBe(1);
    expect(first.state.pendingManualScoring).toEqual({ maxScore: 5 });

    const result = await submitValues({ RESPONSE: 'A better answer' }, first.state, essay);
    expect(plainValues(result.state.variables).COUNT).toBe(1);
    expect(result.state.pendingManualScoring).toEqual({ maxScore: 5 });

    const scored = await setScore(4, '', result.state, essay);
    expect(plainValues(scored.state.variables).SCORE).toBe(4);
    expect(scored.state.pendingManualScoring).toBeUndefined();
  });
});

describe('a summed score with a blank response keeps its partial credit', () => {
  // The shape of the response processing the editor generates for summed
  // scores: an unmapped response scores through R1_SCORE (set on every
  // submission), and a mapped one through qti-map-response, which is 0 for a
  // NULL response
  const item = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  identifier="summed" title="Summed" adaptive="false" time-dependent="false">
  <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="R2" cardinality="multiple" base-type="identifier">
    <qti-correct-response><qti-value>C</qti-value></qti-correct-response>
    <qti-mapping default-value="0"><qti-map-entry map-key="C" mapped-value="2"/></qti-mapping>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-outcome-declaration identifier="R1_SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-item-body>
    <qti-choice-interaction response-identifier="R1" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
    <qti-choice-interaction response-identifier="R2" max-choices="0">
      <qti-simple-choice identifier="C">C</qti-simple-choice>
      <qti-simple-choice identifier="D">D</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match><qti-variable identifier="R1"/><qti-correct identifier="R1"/></qti-match>
        <qti-set-outcome-value identifier="R1_SCORE"><qti-base-value base-type="float">1</qti-base-value></qti-set-outcome-value>
      </qti-response-if>
      <qti-response-else>
        <qti-set-outcome-value identifier="R1_SCORE"><qti-base-value base-type="float">0</qti-base-value></qti-set-outcome-value>
      </qti-response-else>
    </qti-response-condition>
    <qti-set-outcome-value identifier="SCORE">
      <qti-sum><qti-variable identifier="R1_SCORE"/><qti-map-response identifier="R2"/></qti-sum>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

  test.each([
    [{ R1: 'A' }, 1],
    [{ R2: ['C'] }, 2],
    [{}, 0],
  ])('%o scores %d', async (submission, expected) => {
    const result = await submitValues(submission, (await beginAttempt(item)).state, item);
    expect(plainValues(result.state.variables).SCORE).toBe(expected);
  });
});
