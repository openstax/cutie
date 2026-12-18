import { describe, expect, test } from 'vitest';
// Test fixture only: the spec's Legend item scores RESPONSE3 with qti-substring
import * as multiInput from '../../cutie-example/src/example-items/multi-input.js';
import { plainValues, submitValues } from './testing/plainValues.js';
import { beginAttempt } from './index.js';

/** Submits a RESPONSE3 answer to a fresh attempt and returns its outcomes */
async function submitResponse3(answer: string): Promise<Record<string, unknown>> {
  const { state } = await beginAttempt(multiInput.item);
  const result = await submitValues({ RESPONSE3: answer }, state, multiInput.item);
  return plainValues(result.state.variables);
}

describe('Multi-Input - Legend RESPONSE3', () => {
  test('an answer containing "king" earns partial credit', async () => {
    const variables = await submitResponse3('the wicked king');
    expect(variables.SCORE3).toBe(0.2);
    expect(variables.FEEDBACK).toContain('BaddyNo');
  });

  test('an answer that is only part of "king" earns nothing', async () => {
    const variables = await submitResponse3('k');
    expect(variables.SCORE3).toBe(0);
    expect(variables.FEEDBACK).toContain('BaddyBad');
  });
});
