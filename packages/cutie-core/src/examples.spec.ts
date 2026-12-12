import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
// Test fixtures only: the example app's items exercise every supported feature
import { examples } from '../../cutie-example/src/example-items/index.js';
import {
  type AttemptResult,
  type AttemptState,
  beginAttempt,
  type DeliveryOptions,
  ResponseValidationError,
  resumeAttempt,
  setScore,
  submitResponse,
} from './index.js';

const MAX_TURNS = 3;

/**
 * The example items whose own correct response breaks a constraint their
 * interaction declares, by item name and response identifier. Every other
 * example's correct response must pass validation.
 */
const KEYS_THAT_FAIL_VALIDATION: Record<string, string[]> = {
  // The upstream spec example leaves out max-associations, so RESPONSE4 takes
  // one pair (QTI 3 default) and its 3-pair key breaks it
  'Multi-Input - Legend': ['RESPONSE4'],
};

/**
 * The violations of an item's correct responses that aren't allow-listed.
 * Responses without a correct response are left out: the generic submission
 * can't satisfy their constraints.
 */
function unexpectedViolations(name: string, submission: CorrectSubmission, error: ResponseValidationError): string[] {
  const allowed = KEYS_THAT_FAIL_VALIDATION[name] ?? [];
  return error.errors
    .filter(({ responseIdentifier }) => submission.keyed.has(responseIdentifier) && !allowed.includes(responseIdentifier))
    .map(({ responseIdentifier, message }) => `${responseIdentifier}: ${message}`);
}

const optionSets: DeliveryOptions[] = [
  {},
  { showFeedback: false, showEvaluation: 'correctness', shuffleOverride: 'shuffle' },
  { showFeedback: true, showEvaluation: 'correctResponse', shuffleOverride: 'shuffle' },
];

interface CorrectSubmission {
  responses: Record<string, unknown>;
  /** The responses that hold a correct response, not filler */
  keyed: Set<string>;
}

/**
 * A submission of every correct response (as template processing set it, or as
 * declared), which drives most items to completion and so to their feedback
 * and evaluation. Text responses with no correct response get filler text long
 * enough to pass length constraints.
 */
function correctSubmission(itemXml: string, state: AttemptState): CorrectSubmission {
  const doc = new DOMParser().parseFromString(itemXml.trim(), 'text/xml');
  const responses: Record<string, unknown> = {};
  const keyed = new Set<string>();

  for (const declaration of Array.from(doc.getElementsByTagName('qti-response-declaration'))) {
    const identifier = declaration.getAttribute('identifier');
    if (!identifier) continue;

    const templated = state.correctResponses?.[identifier];
    const correct = declaration.getElementsByTagName('qti-correct-response')[0];
    if (templated !== undefined) {
      responses[identifier] = templated;
      keyed.add(identifier);
    } else if (correct) {
      const values = Array.from(correct.getElementsByTagName('qti-value')).map((el) => el.textContent ?? '');
      const cardinality = declaration.getAttribute('cardinality') || 'single';
      responses[identifier] = cardinality === 'single' ? values[0] : values;
      keyed.add(identifier);
    } else if (declaration.getAttribute('base-type') === 'string') {
      responses[identifier] = 'filler '.repeat(20).trim();
    }
  }

  return { responses, keyed };
}

async function expectResumable(result: AttemptResult, itemXml: string): Promise<void> {
  const resumed = await resumeAttempt(structuredClone(result.state), itemXml);
  expect(resumed.template).toBe(result.template);
  expect(resumed.state).toEqual(result.state);
  expect(resumed.hasNewFeedback).toBe(false);
}

describe('every example item\'s correct response passes validation', () => {
  test.each(examples.map(({ name, item }) => ({ name, item })))('$name', async ({ name, item }) => {
    const begun = await beginAttempt(item);
    const submission = correctSubmission(item, begun.state);
    const failed: string[] = [];
    try {
      await submitResponse(submission.responses, begun.state, item);
    } catch (error) {
      if (!(error instanceof ResponseValidationError)) throw error;
      expect(unexpectedViolations(name, submission, error)).toEqual([]);
      failed.push(...error.errors
        .map(({ responseIdentifier }) => responseIdentifier)
        .filter((identifier) => submission.keyed.has(identifier)));
    }
    // An allow-listed key that now validates should come off the list
    expect([...new Set(failed)]).toEqual(KEYS_THAT_FAIL_VALIDATION[name] ?? []);
  });
});

describe('resumeAttempt reproduces every result across the example items', () => {
  const cases = examples.flatMap((example) =>
    optionSets.map((options) => ({ name: example.name, item: example.item, options }))
  );

  test.each(cases)('$name with $options', async ({ name, item, options }) => {
    let result = await beginAttempt(item, undefined, options);
    await expectResumable(result, item);

    const submission = correctSubmission(item, result.state);
    for (let turn = 0; turn < MAX_TURNS && result.state.completionStatus !== 'completed'; turn++) {
      try {
        result = await submitResponse(submission.responses, result.state, item);
      } catch (error) {
        // An allow-listed key, or filler for a response without one, can't be
        // submitted; the states reached so far have been checked
        if (error instanceof ResponseValidationError && unexpectedViolations(name, submission, error).length === 0) return;
        throw error;
      }
      await expectResumable(result, item);
    }

    if (result.state.pendingManualScoring) {
      result = await setScore(result.state.pendingManualScoring.maxScore, 'Scored', result.state, item);
      await expectResumable(result, item);
    }
  });
});
