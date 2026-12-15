/* spell-checker: ignore hotspot hotspots */
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { AttemptState } from '../types.js';
import { resolveDeliveryOptions } from './deliveryOptions.js';
import { initializeState } from './initializeState.js';
import { processResponse } from './responseProcessing.js';
import { instantiateTemplate } from './templateInstance.js';

const parser = new DOMParser();

describe('processResponse - Basic Response Processing', () => {
  test('scores correct response and updates state', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="choice-item"
                     title="Simple Choice Item"
                     adaptive="false"
                     time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>What is 2 + 2?</p>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="false" max-choices="1">
      <qti-simple-choice identifier="choiceA">4</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">3</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">5</qti-simple-choice>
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
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const submission = { RESPONSE: 'choiceA' };

    const newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.RESPONSE).toBe('choiceA');
    expect(newState.variables.SCORE).toBe(1);
    expect(newState.completionStatus).toBe('completed');
  });

  // X is undeclared, so only the qti-correct operand says the containers are ordered
  test.each([
    { x: ['B', 'C'], score: 1 },
    { x: ['C', 'A'], score: 0 },
  ])('qti-contains reads the cardinality of qti-correct: $x scores $score', ({ x, score }) => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="contains-correct">
  <qti-response-declaration identifier="RESPONSE" cardinality="ordered" base-type="identifier">
    <qti-correct-response>
      <qti-value>A</qti-value>
      <qti-value>B</qti-value>
      <qti-value>C</qti-value>
    </qti-correct-response>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>
  <qti-item-body><p>Test</p></qti-item-body>
  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-contains>
          <qti-correct identifier="RESPONSE"/>
          <qti-variable identifier="X"/>
        </qti-contains>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState = {
      variables: { SCORE: 0, X: x },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };

    const newState = processResponse(itemDoc, { RESPONSE: ['A', 'B', 'C'] }, currentState);

    expect(newState.variables.SCORE).toBe(score);
  });

  test('scores incorrect response', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="choice-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>What is 2 + 2?</p>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="false" max-choices="1">
      <qti-simple-choice identifier="choiceA">4</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">3</qti-simple-choice>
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
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const submission = { RESPONSE: 'choiceB' };

    const newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.RESPONSE).toBe('choiceB');
    expect(newState.variables.SCORE).toBe(0);
    expect(newState.completionStatus).toBe('completed');
  });

  test('handles null response submission', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="choice-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="false" max-choices="1">
      <qti-simple-choice identifier="choiceA">4</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-is-null>
          <qti-variable identifier="RESPONSE"/>
        </qti-is-null>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">0</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const submission = {}; // No response submitted

    const newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.RESPONSE).toBeUndefined();
    expect(newState.variables.SCORE).toBe(0);
    expect(newState.completionStatus).toBe('completed');
  });

  test('handles multiple response variables', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="multi-response-item">
  <qti-response-declaration identifier="RESPONSE1" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-response-declaration identifier="RESPONSE2" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceX</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE1" max-choices="1">
      <qti-simple-choice identifier="choiceA">Answer A</qti-simple-choice>
    </qti-choice-interaction>
    <qti-choice-interaction response-identifier="RESPONSE2" max-choices="1">
      <qti-simple-choice identifier="choiceX">Answer X</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-and>
          <qti-match>
            <qti-variable identifier="RESPONSE1"/>
            <qti-correct identifier="RESPONSE1"/>
          </qti-match>
          <qti-match>
            <qti-variable identifier="RESPONSE2"/>
            <qti-correct identifier="RESPONSE2"/>
          </qti-match>
        </qti-and>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">2</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const submission = { RESPONSE1: 'choiceA', RESPONSE2: 'choiceX' };

    const newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.RESPONSE1).toBe('choiceA');
    expect(newState.variables.RESPONSE2).toBe('choiceX');
    expect(newState.variables.SCORE).toBe(2);
  });

  test('handles response-else-if branches', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="conditional-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Perfect answer</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Partial answer</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">Wrong answer</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="identifier">choiceA</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
      <qti-response-else-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="identifier">choiceB</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">0.5</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-else-if>
      <qti-response-else>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">0</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-else>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const submission = { RESPONSE: 'choiceB' };

    const newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.SCORE).toBe(0.5);
  });
});

describe('Standard Response Processing Templates', () => {
  describe('MATCH CORRECT Template', () => {
    test('uses match_correct template with single identifier response', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Correct</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'choiceB' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
      expect(newState.completionStatus).toBe('completed');
    });

    test('match_correct template scores 0 for incorrect response', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Correct</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'choiceA' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(0);
    });

    test('match_correct template scores 0 for null response', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Correct</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = {}; // No response

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(0);
    });

    test('match_correct template with multiple cardinality (all correct)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-multiple">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
      <qti-value>choiceC</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="3">
      <qti-simple-choice identifier="choiceA">Correct 1</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">Correct 2</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: ['choiceA', 'choiceC'] };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('match_correct template with multiple cardinality (all correct, different order)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-multiple">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
      <qti-value>choiceC</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="3">
      <qti-simple-choice identifier="choiceA">Correct 1</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">Correct 2</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Same correct choices but in reverse order
      const submission = { RESPONSE: ['choiceC', 'choiceA'] };

      const newState = processResponse(itemDoc, submission, currentState);

      // Order should not matter for multiple cardinality
      expect(newState.variables.SCORE).toBe(1);
    });

    test('match_correct template with multiple cardinality (partially correct)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-multiple">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
      <qti-value>choiceC</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="3">
      <qti-simple-choice identifier="choiceA">Correct 1</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">Correct 2</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Only selecting one of the two correct choices
      const submission = { RESPONSE: ['choiceA'] };

      const newState = processResponse(itemDoc, submission, currentState);

      // match_correct is all-or-nothing, so partial should score 0
      expect(newState.variables.SCORE).toBe(0);
    });

    test('match_correct template with ordered cardinality', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-ordered">
  <qti-response-declaration identifier="RESPONSE" cardinality="ordered" base-type="identifier">
    <qti-correct-response>
      <qti-value>step1</qti-value>
      <qti-value>step2</qti-value>
      <qti-value>step3</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-order-interaction response-identifier="RESPONSE">
      <qti-simple-choice identifier="step1">First step</qti-simple-choice>
      <qti-simple-choice identifier="step2">Second step</qti-simple-choice>
      <qti-simple-choice identifier="step3">Third step</qti-simple-choice>
    </qti-order-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: ['step1', 'step2', 'step3'] };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('match_correct template with string base-type', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-string">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
    <qti-correct-response>
      <qti-value>Paris</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'Paris' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('match_correct template uses Common Cartridge variant (CC2_match_basic.xml)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="cc2-match-basic">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Correct</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/CC2_match_basic.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'choiceB' };

      const newState = processResponse(itemDoc, submission, currentState);

      // CC2_match_basic should work the same as match_correct
      expect(newState.variables.SCORE).toBe(1);
    });

    test('match_correct template uses Common Cartridge variant (CC2_match.xml)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="cc2-match">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Correct</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/CC2_match.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'choiceB' };

      const newState = processResponse(itemDoc, submission, currentState);

      // CC2_match should work the same as match_correct
      expect(newState.variables.SCORE).toBe(1);
    });
  });

  describe('MAP RESPONSE Template', () => {
    test('uses map_response template with single identifier mapping', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="choiceA" mapped-value="0.25"/>
      <qti-map-entry map-key="choiceB" mapped-value="1.0"/>
      <qti-map-entry map-key="choiceC" mapped-value="0.5"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Partially correct</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Fully correct</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">Half credit</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'choiceC' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(0.5);
    });

    test('map_response template sets score to 0.0 for null response', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-null">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="choiceB" mapped-value="1.0"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Wrong</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Correct</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = {}; // No response

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(0.0);
    });

    test('map_response template with multiple cardinality sums values', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-multiple">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
      <qti-value>choiceC</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="choiceA" mapped-value="0.5"/>
      <qti-map-entry map-key="choiceB" mapped-value="-0.25"/>
      <qti-map-entry map-key="choiceC" mapped-value="0.5"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="3">
      <qti-simple-choice identifier="choiceA">Correct 1 (0.5)</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Wrong (-0.25)</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">Correct 2 (0.5)</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Select both correct choices
      const submission = { RESPONSE: ['choiceA', 'choiceC'] };

      const newState = processResponse(itemDoc, submission, currentState);

      // Should sum: 0.5 + 0.5 = 1.0
      expect(newState.variables.SCORE).toBe(1.0);
    });

    test('map_response template with negative scoring for wrong choices', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-negative">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="choiceA" mapped-value="1.0"/>
      <qti-map-entry map-key="choiceB" mapped-value="-0.5"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="2">
      <qti-simple-choice identifier="choiceA">Correct</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Wrong (penalty)</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Select correct but also select wrong
      const submission = { RESPONSE: ['choiceA', 'choiceB'] };

      const newState = processResponse(itemDoc, submission, currentState);

      // Should sum: 1.0 + (-0.5) = 0.5
      expect(newState.variables.SCORE).toBe(0.5);
    });

    test('map_response template with lower-bound limit', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-lower-bound">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0" lower-bound="0">
      <qti-map-entry map-key="choiceA" mapped-value="1.0"/>
      <qti-map-entry map-key="choiceB" mapped-value="-2.0"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="2">
      <qti-simple-choice identifier="choiceA">Correct</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Wrong (big penalty)</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Only select the wrong answer with big penalty
      const submission = { RESPONSE: ['choiceB'] };

      const newState = processResponse(itemDoc, submission, currentState);

      // Would be -2.0, but lower-bound="0" should limit it to 0
      expect(newState.variables.SCORE).toBe(0);
    });

    test('map_response template with upper-bound limit', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-upper-bound">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0" upper-bound="1">
      <qti-map-entry map-key="choiceA" mapped-value="0.8"/>
      <qti-map-entry map-key="choiceB" mapped-value="0.8"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="2">
      <qti-simple-choice identifier="choiceA">Correct 1</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Correct 2</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: ['choiceA', 'choiceB'] };

      const newState = processResponse(itemDoc, submission, currentState);

      // Would be 1.6, but upper-bound="1" should limit it to 1
      expect(newState.variables.SCORE).toBe(1);
    });

    test('map_response template uses Common Cartridge variant (CC2_map_response.xml)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="cc2-map-response">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceB</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="choiceA" mapped-value="0.5"/>
      <qti-map-entry map-key="choiceB" mapped-value="1.0"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Partial</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Full</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/CC2_map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'choiceA' };

      const newState = processResponse(itemDoc, submission, currentState);

      // CC2_map_response should work the same as map_response
      expect(newState.variables.SCORE).toBe(0.5);
    });

    test('map_response uses case-insensitive matching by default', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="case-insensitive-default">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
    <qti-mapping default-value="0">
      <qti-map-entry map-key="york" mapped-value="1.0"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // "York" should match "york" (case-insensitive by default)
      const newState = processResponse(itemDoc, { RESPONSE: 'York' }, currentState);
      expect(newState.variables.SCORE).toBe(1.0);
    });

    test('map_response case-insensitive matching works with all uppercase', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="case-insensitive-uppercase">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
    <qti-mapping default-value="0">
      <qti-map-entry map-key="York" mapped-value="1.0"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // "YORK" should match "York" (case-insensitive by default)
      const newState = processResponse(itemDoc, { RESPONSE: 'YORK' }, currentState);
      expect(newState.variables.SCORE).toBe(1.0);
    });

    test('map_response respects case-sensitive="true" on map-entry', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="case-sensitive-explicit">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
    <qti-mapping default-value="0">
      <qti-map-entry map-key="York" mapped-value="1.0" case-sensitive="true"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // "york" should NOT match "York" when case-sensitive="true"
      const newState = processResponse(itemDoc, { RESPONSE: 'york' }, currentState);
      expect(newState.variables.SCORE).toBe(0);
    });

    test('map_response case-sensitive="true" matches exact case', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="case-sensitive-exact">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
    <qti-mapping default-value="0">
      <qti-map-entry map-key="York" mapped-value="1.0" case-sensitive="true"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // "York" should match "York" exactly when case-sensitive="true"
      const newState = processResponse(itemDoc, { RESPONSE: 'York' }, currentState);
      expect(newState.variables.SCORE).toBe(1.0);
    });

    test('map_response with mixed case-sensitive and case-insensitive entries', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="mixed-case-sensitivity">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
    <qti-mapping default-value="0">
      <qti-map-entry map-key="York" mapped-value="1.0" case-sensitive="true"/>
      <qti-map-entry map-key="london" mapped-value="0.5"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // "york" should not match "York" (case-sensitive entry)
      let newState = processResponse(itemDoc, { RESPONSE: 'york' }, currentState);
      expect(newState.variables.SCORE).toBe(0);

      // "LONDON" should match "london" (case-insensitive entry)
      newState = processResponse(itemDoc, { RESPONSE: 'LONDON' }, currentState);
      expect(newState.variables.SCORE).toBe(0.5);

      // "York" should match exactly (case-sensitive entry)
      newState = processResponse(itemDoc, { RESPONSE: 'York' }, currentState);
      expect(newState.variables.SCORE).toBe(1.0);
    });

    describe('counts each distinct value once', () => {
      const scoreFor = (cardinality: string, baseType: string, entries: string, response: unknown) => {
        const itemDoc = parser.parseFromString(`<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="map-response-distinct">
  <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="${baseType}">
    <qti-mapping default-value="0">${entries}</qti-mapping>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`, 'text/xml');
        const currentState: AttemptState = {
          variables: { SCORE: 0 },
          completionStatus: 'not_attempted',
          options: resolveDeliveryOptions(),
          triesAllowed: 1,
          triesUsed: 0,
          triesRemaining: 1,
          score: null,
        };
        return processResponse(itemDoc, { RESPONSE: response }, currentState).variables.SCORE;
      };
      const entriesABC = `
        <qti-map-entry map-key="A" mapped-value="0"/>
        <qti-map-entry map-key="B" mapped-value="1"/>
        <qti-map-entry map-key="C" mapped-value="0.5"/>`;

      test('maps a repeated value once', () => {
        expect(scoreFor('multiple', 'identifier', entriesABC, ['B', 'B', 'B'])).toBe(1);
      });

      test('maps {B,B,C} to 1.5, the spec example', () => {
        expect(scoreFor('multiple', 'identifier', entriesABC, ['B', 'B', 'C'])).toBe(1.5);
      });

      test('counts ordered values once too', () => {
        expect(scoreFor('ordered', 'identifier', entriesABC, ['C', 'B', 'C', 'B'])).toBe(1.5);
      });

      test('keeps values that differ by case apart under case-sensitive entries', () => {
        const entries = `
          <qti-map-entry map-key="Dog" mapped-value="1" case-sensitive="true"/>
          <qti-map-entry map-key="dog" mapped-value="0.5" case-sensitive="true"/>`;
        expect(scoreFor('multiple', 'string', entries, ['Dog', 'dog', 'Dog'])).toBe(1.5);
      });
    });
  });

  describe('MAP RESPONSE POINT Template', () => {
    test('uses map_response_point template with point base-type', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-point-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="point">
    <qti-area-mapping default-value="0">
      <qti-area-map-entry shape="circle" coords="100,100,50" mapped-value="1.0"/>
      <qti-area-map-entry shape="rect" coords="200,200,250,250" mapped-value="0.5"/>
    </qti-area-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-hotspot-interaction response-identifier="RESPONSE">
      <object data="image.png" type="image/png"/>
    </qti-hotspot-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response_point.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Click inside the circle (center at 100,100 with radius 50)
      const submission = { RESPONSE: '100 100' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1.0);
    });

    test('map_response_point template sets score to 0 for null response', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-point-null">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="point">
    <qti-area-mapping default-value="0">
      <qti-area-map-entry shape="circle" coords="100,100,50" mapped-value="1.0"/>
    </qti-area-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-hotspot-interaction response-identifier="RESPONSE">
      <object data="image.png" type="image/png"/>
    </qti-hotspot-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response_point.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = {}; // No click

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(0);
    });

    test('map_response_point template with multiple cardinality (multiple clicks)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-point-multiple">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="point">
    <qti-area-mapping default-value="0">
      <qti-area-map-entry shape="circle" coords="100,100,30" mapped-value="0.5"/>
      <qti-area-map-entry shape="circle" coords="200,200,30" mapped-value="0.5"/>
    </qti-area-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-select-point-interaction response-identifier="RESPONSE" max-choices="2">
      <object data="image.png" type="image/png"/>
    </qti-select-point-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response_point.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Click both hotspots
      const submission = { RESPONSE: ['100 100', '200 200'] };

      const newState = processResponse(itemDoc, submission, currentState);

      // Should sum: 0.5 + 0.5 = 1.0
      expect(newState.variables.SCORE).toBe(1.0);
    });

    describe('map_response_point with multiple points', () => {
      const pointItem = (mappingAttrs: string) => `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="points">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="point">
    <qti-area-mapping${mappingAttrs}>
      <qti-area-map-entry shape="circle" coords="100,100,30" mapped-value="2"/>
      <qti-area-map-entry shape="circle" coords="200,200,30" mapped-value="3"/>
    </qti-area-mapping>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-item-body>
    <qti-select-point-interaction response-identifier="RESPONSE" max-choices="0">
      <object data="image.png" type="image/png"/>
    </qti-select-point-interaction>
  </qti-item-body>
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response_point.xml"/>
</qti-assessment-item>`;

      const score = (mappingAttrs: string, points: string[]) => {
        const itemDoc = parser.parseFromString(pointItem(mappingAttrs), 'text/xml');
        const currentState = {
          variables: {},
          completionStatus: 'not_attempted' as const,
          options: resolveDeliveryOptions(),
          triesAllowed: 1,
          triesUsed: 0,
          triesRemaining: 1,
          score: null,
        };
        return processResponse(itemDoc, { RESPONSE: points }, currentState).variables.SCORE;
      };

      test('maps each area once, however many points fall in it', () => {
        expect(score('', ['100 100', '105 95', '98 102'])).toBe(2);
        expect(score('', ['100 100', '105 95', '200 200'])).toBe(5);
      });

      test('adds the default value for each point in no area', () => {
        expect(score(' default-value="-1"', ['100 100', '500 500', '600 600'])).toBe(0);
      });

      test('clamps the total to upper-bound', () => {
        expect(score(' upper-bound="4"', ['100 100', '200 200'])).toBe(4);
      });

      test('clamps the total to lower-bound', () => {
        expect(score(' default-value="-1" lower-bound="0"', ['500 500', '600 600'])).toBe(0);
      });
    });

    test('map_response_point template with rect shape', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-point-rect">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="point">
    <qti-area-mapping default-value="0">
      <qti-area-map-entry shape="rect" coords="50,50,150,150" mapped-value="1.0"/>
    </qti-area-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-hotspot-interaction response-identifier="RESPONSE">
      <object data="image.png" type="image/png"/>
    </qti-hotspot-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response_point.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Click inside rectangle (x between 50-150, y between 50-150)
      const submission = { RESPONSE: '100 100' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1.0);
    });

    test('map_response_point template with click outside any area', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="map-response-point-outside">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="point">
    <qti-area-mapping default-value="-0.5">
      <qti-area-map-entry shape="circle" coords="100,100,30" mapped-value="1.0"/>
    </qti-area-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-hotspot-interaction response-identifier="RESPONSE">
      <object data="image.png" type="image/png"/>
    </qti-hotspot-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response_point.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Click far outside the circle
      const submission = { RESPONSE: '500 500' };

      const newState = processResponse(itemDoc, submission, currentState);

      // Should use default-value
      expect(newState.variables.SCORE).toBe(-0.5);
    });
  });
});

describe('Response Processing Operators and Expressions', () => {
  describe('qti-match operator', () => {
    test('matches single identifier values', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-identifier">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="identifier">A</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'A' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('matches multiple identifier values (unordered)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-multiple">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="2">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
      <qti-simple-choice identifier="C">C</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-multiple>
            <qti-base-value base-type="identifier">B</qti-base-value>
            <qti-base-value base-type="identifier">A</qti-base-value>
          </qti-multiple>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Order doesn't matter for multiple cardinality
      const submission = { RESPONSE: ['A', 'B'] };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('matches multiple cardinality via qti-correct (order-independent)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-multiple-correct">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response>
      <qti-value>A</qti-value>
      <qti-value>C</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
      <qti-simple-choice identifier="C">C</qti-simple-choice>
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
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // Submit in reverse order — should still match since cardinality="multiple" is unordered
      const newState = processResponse(itemDoc, { RESPONSE: ['C', 'A'] }, currentState);
      expect(newState.variables.SCORE).toBe(1);
    });

    test('does not match ordered when order is wrong', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-ordered">
  <qti-response-declaration identifier="RESPONSE" cardinality="ordered" base-type="identifier"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-order-interaction response-identifier="RESPONSE">
      <qti-simple-choice identifier="A">First</qti-simple-choice>
      <qti-simple-choice identifier="B">Second</qti-simple-choice>
    </qti-order-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-ordered>
            <qti-base-value base-type="identifier">A</qti-base-value>
            <qti-base-value base-type="identifier">B</qti-base-value>
          </qti-ordered>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Wrong order
      const submission = { RESPONSE: ['B', 'A'] };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(0);
    });

    test('matches string values (case-sensitive)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-string">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="string">Paris</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'paris' }; // lowercase

      const newState = processResponse(itemDoc, submission, currentState);

      // Should not match due to case difference
      expect(newState.variables.SCORE).toBe(0);
    });

    test('matches integer values', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-integer">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="integer"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="integer">42</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 42 };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('matches integer values submitted as strings', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-integer-string">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="integer"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="integer">42</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Submit as string (as would come from a text input)
      const submission = { RESPONSE: '42' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('matches float values submitted as numbers', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-float">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="float">3.14</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 3.14 };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('matches float values submitted as strings', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-float-string">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-text-entry-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="float">3.14</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Submit as string (as would come from a text input)
      const submission = { RESPONSE: '3.14' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    describe('float lexical forms', () => {
      const submitFloat = (response: string, template: string, declarationContent = '') => {
        const itemDoc = parser.parseFromString(`<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="float-lexical-forms">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float">${declarationContent}</qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/${template}.xml"/>
</qti-assessment-item>`, 'text/xml');
        const currentState: AttemptState = {
          variables: { SCORE: 0 },
          completionStatus: 'not_attempted',
          options: resolveDeliveryOptions(),
          triesAllowed: 1,
          triesUsed: 0,
          triesRemaining: 1,
          score: null,
        };
        return processResponse(itemDoc, { RESPONSE: response }, currentState).variables;
      };

      test('matches a float response of INF', () => {
        const correctResponse = '<qti-correct-response><qti-value>INF</qti-value></qti-correct-response>';
        expect(submitFloat('INF', 'match_correct', correctResponse).SCORE).toBe(1);
      });

      test.each([
        ['NaN', NaN],
        ['-INF', -Infinity],
        [' 2.5 ', 2.5],
        ['1.5abc', '1.5abc'],
        ['Infinity', 'Infinity'],
      ])('coerces only float lexical forms: %j', (response, expected) => {
        expect(submitFloat(response, 'match_correct').RESPONSE).toBe(expected);
      });

      test.each([
        ['INF', 'INF'],
        ['1.50', '1.50'],
        ['NaN', 'NaN'],
        // Neither is a float, so they match as text
        ['abc', 'abc'],
      ])('map-key %j matches a submitted %j', (mapKey, response) => {
        const mapping = `<qti-mapping default-value="0"><qti-map-entry map-key="${mapKey}" mapped-value="3"/></qti-mapping>`;
        expect(submitFloat(response, 'map_response', mapping).SCORE).toBe(3);
      });
    });
  });

  describe('qti-correct operator', () => {
    test('retrieves correct response for single cardinality', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="correct-operator">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceC</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">A</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">B</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">C</qti-simple-choice>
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
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'choiceC' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });
  });

  describe('qti-is-null operator', () => {
    test('returns true when variable is null/undefined', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="is-null-true">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="WAS_NULL" cardinality="single" base-type="boolean">
    <qti-default-value>
      <qti-value>false</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-is-null>
          <qti-variable identifier="RESPONSE"/>
        </qti-is-null>
        <qti-set-outcome-value identifier="WAS_NULL">
          <qti-base-value base-type="boolean">true</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0, WAS_NULL: false },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = {}; // No response

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.WAS_NULL).toBe(true);
    });

    test('returns false when variable has a value', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="is-null-false">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>

  <qti-outcome-declaration identifier="WAS_NULL" cardinality="single" base-type="boolean">
    <qti-default-value>
      <qti-value>true</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-is-null>
          <qti-variable identifier="RESPONSE"/>
        </qti-is-null>
        <qti-set-outcome-value identifier="WAS_NULL">
          <qti-base-value base-type="boolean">true</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
      <qti-response-else>
        <qti-set-outcome-value identifier="WAS_NULL">
          <qti-base-value base-type="boolean">false</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-else>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { WAS_NULL: true },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'A' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.WAS_NULL).toBe(false);
    });
  });

  describe('Boolean operators (qti-and, qti-or, qti-not)', () => {
    test('qti-and requires all conditions to be true', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="and-operator">
  <qti-response-declaration identifier="RESPONSE1" cardinality="single" base-type="identifier"/>
  <qti-response-declaration identifier="RESPONSE2" cardinality="single" base-type="identifier"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE1" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
    </qti-choice-interaction>
    <qti-choice-interaction response-identifier="RESPONSE2" max-choices="1">
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-and>
          <qti-match>
            <qti-variable identifier="RESPONSE1"/>
            <qti-base-value base-type="identifier">A</qti-base-value>
          </qti-match>
          <qti-match>
            <qti-variable identifier="RESPONSE2"/>
            <qti-base-value base-type="identifier">B</qti-base-value>
          </qti-match>
        </qti-and>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE1: 'A', RESPONSE2: 'B' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('qti-or requires at least one condition to be true', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="or-operator">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-or>
          <qti-match>
            <qti-variable identifier="RESPONSE"/>
            <qti-base-value base-type="identifier">A</qti-base-value>
          </qti-match>
          <qti-match>
            <qti-variable identifier="RESPONSE"/>
            <qti-base-value base-type="identifier">B</qti-base-value>
          </qti-match>
        </qti-or>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">0.5</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'B' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(0.5);
    });

    test('qti-not inverts boolean value', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="not-operator">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-not>
          <qti-match>
            <qti-variable identifier="RESPONSE"/>
            <qti-base-value base-type="identifier">A</qti-base-value>
          </qti-match>
        </qti-not>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      // Response is B, which is NOT A, so condition should be true
      const submission = { RESPONSE: 'B' };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });
  });

  describe('Arithmetic operators', () => {
    test('qti-sum adds numeric values', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="sum-operator">
  <qti-outcome-declaration identifier="PARTIAL1" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0.3</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="PARTIAL2" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0.7</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>Question</p>
  </qti-item-body>

  <qti-response-processing>
    <qti-set-outcome-value identifier="SCORE">
      <qti-sum>
        <qti-variable identifier="PARTIAL1"/>
        <qti-variable identifier="PARTIAL2"/>
      </qti-sum>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { PARTIAL1: 0.3, PARTIAL2: 0.7, SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = {};

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1.0);
    });

    test('qti-sum converts boolean values to numbers (common scoring pattern)', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="sum-boolean">
  <qti-response-declaration identifier="RESPONSE1" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>A</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-response-declaration identifier="RESPONSE2" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>B</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-response-declaration identifier="RESPONSE3" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>C</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>Question</p>
  </qti-item-body>

  <qti-response-processing>
    <qti-set-outcome-value identifier="SCORE">
      <qti-sum>
        <qti-match>
          <qti-variable identifier="RESPONSE1"/>
          <qti-correct identifier="RESPONSE1"/>
        </qti-match>
        <qti-match>
          <qti-variable identifier="RESPONSE2"/>
          <qti-correct identifier="RESPONSE2"/>
        </qti-match>
        <qti-match>
          <qti-variable identifier="RESPONSE3"/>
          <qti-correct identifier="RESPONSE3"/>
        </qti-match>
      </qti-sum>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // 2 correct, 1 incorrect
      const submission = { RESPONSE1: 'A', RESPONSE2: 'B', RESPONSE3: 'wrong' };
      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(2);
    });

    test('qti-product multiplies numeric values', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="product-operator">
  <qti-outcome-declaration identifier="RAW_SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>5</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="MULTIPLIER" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>2</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>Question</p>
  </qti-item-body>

  <qti-response-processing>
    <qti-set-outcome-value identifier="SCORE">
      <qti-product>
        <qti-variable identifier="RAW_SCORE"/>
        <qti-variable identifier="MULTIPLIER"/>
      </qti-product>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { RAW_SCORE: 5, MULTIPLIER: 2, SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = {};

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(10);
    });
  });

  describe('Container operators', () => {
    test('qti-member checks if value is in container', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="member-operator">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier"/>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="3">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
      <qti-simple-choice identifier="C">C</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-member>
          <qti-base-value base-type="identifier">B</qti-base-value>
          <qti-variable identifier="RESPONSE"/>
        </qti-member>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: ['A', 'B'] };

      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.variables.SCORE).toBe(1);
    });

    test('qti-multiple flattens array values when appending to multiple-cardinality variable', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="multiple-flatten">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>A</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="FEEDBACK" cardinality="multiple" base-type="identifier"/>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <!-- First: set FEEDBACK to ["First"] -->
    <qti-set-outcome-value identifier="FEEDBACK">
      <qti-multiple>
        <qti-base-value base-type="identifier">First</qti-base-value>
      </qti-multiple>
    </qti-set-outcome-value>
    <!-- Second: append "Second" - should result in ["First", "Second"], not [["First"], "Second"] -->
    <qti-set-outcome-value identifier="FEEDBACK">
      <qti-multiple>
        <qti-variable identifier="FEEDBACK"/>
        <qti-base-value base-type="identifier">Second</qti-base-value>
      </qti-multiple>
    </qti-set-outcome-value>
    <!-- Third: append "Third" - should result in ["First", "Second", "Third"] -->
    <qti-set-outcome-value identifier="FEEDBACK">
      <qti-multiple>
        <qti-variable identifier="FEEDBACK"/>
        <qti-base-value base-type="identifier">Third</qti-base-value>
      </qti-multiple>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState = {
        variables: {},
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };
      const submission = { RESPONSE: 'A' };

      const newState = processResponse(itemDoc, submission, currentState);

      // Should be flat array, not nested
      expect(newState.variables.FEEDBACK).toEqual(['First', 'Second', 'Third']);
    });
  });
});

describe('Complex Response Processing Scenarios', () => {
  test('composite item with multiple interactions scored independently', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="composite-item">
  <qti-response-declaration identifier="RESPONSE_PART1" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>A</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="A" mapped-value="1.0"/>
      <qti-map-entry map-key="B" mapped-value="0.5"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-response-declaration identifier="RESPONSE_PART2" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>X</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="X" mapped-value="1.0"/>
      <qti-map-entry map-key="Y" mapped-value="0.5"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="SCORE_PART1" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="SCORE_PART2" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE_PART1" max-choices="1">
      <qti-simple-choice identifier="A">Part 1 Full</qti-simple-choice>
      <qti-simple-choice identifier="B">Part 1 Partial</qti-simple-choice>
    </qti-choice-interaction>
    <qti-choice-interaction response-identifier="RESPONSE_PART2" max-choices="1">
      <qti-simple-choice identifier="X">Part 2 Full</qti-simple-choice>
      <qti-simple-choice identifier="Y">Part 2 Partial</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-set-outcome-value identifier="SCORE_PART1">
      <qti-map-response identifier="RESPONSE_PART1"/>
    </qti-set-outcome-value>
    <qti-set-outcome-value identifier="SCORE_PART2">
      <qti-map-response identifier="RESPONSE_PART2"/>
    </qti-set-outcome-value>
    <qti-set-outcome-value identifier="SCORE">
      <qti-sum>
        <qti-variable identifier="SCORE_PART1"/>
        <qti-variable identifier="SCORE_PART2"/>
      </qti-sum>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState = {
      variables: { SCORE: 0, SCORE_PART1: 0, SCORE_PART2: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const submission = { RESPONSE_PART1: 'B', RESPONSE_PART2: 'X' };

    const newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.SCORE_PART1).toBe(0.5);
    expect(newState.variables.SCORE_PART2).toBe(1.0);
    expect(newState.variables.SCORE).toBe(1.5);
  });

  test('adaptive item with custom feedback based on response', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="adaptive-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceC</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="FEEDBACK_ID" cardinality="single" base-type="identifier">
    <qti-default-value>
      <qti-value>none</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Too low</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Close</qti-simple-choice>
      <qti-simple-choice identifier="choiceC">Correct</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="identifier">choiceC</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">1</qti-base-value>
        </qti-set-outcome-value>
        <qti-set-outcome-value identifier="FEEDBACK_ID">
          <qti-base-value base-type="identifier">correct</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
      <qti-response-else-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-base-value base-type="identifier">choiceB</qti-base-value>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">0</qti-base-value>
        </qti-set-outcome-value>
        <qti-set-outcome-value identifier="FEEDBACK_ID">
          <qti-base-value base-type="identifier">close</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-else-if>
      <qti-response-else>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">0</qti-base-value>
        </qti-set-outcome-value>
        <qti-set-outcome-value identifier="FEEDBACK_ID">
          <qti-base-value base-type="identifier">wrong</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-else>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState = {
      variables: { SCORE: 0, FEEDBACK_ID: 'none' },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const submission = { RESPONSE: 'choiceB' };

    const newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.SCORE).toBe(0);
    expect(newState.variables.FEEDBACK_ID).toBe('close');
  });

  test('counts submissions in the built-in numAttempts', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="attempts-item"
                     adaptive="true">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="numAttempts" cardinality="single" base-type="integer">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="choiceA">Right</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">Wrong</qti-simple-choice>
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
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');

    // First attempt
    let currentState: AttemptState = {
      variables: { SCORE: 0, numAttempts: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    let submission = { RESPONSE: 'choiceB' };

    let newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.numAttempts).toBe(1);
    expect(newState.variables.SCORE).toBe(0);

    // Second attempt
    currentState = newState;
    submission = { RESPONSE: 'choiceA' };

    newState = processResponse(itemDoc, submission, currentState);

    expect(newState.variables.numAttempts).toBe(2);
    expect(newState.variables.SCORE).toBe(1);
  });

  describe('Standard Outcome Extraction After Response Processing', () => {
    test('updates score after match_correct template execution', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="choice-item"
                     title="Simple Choice Item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>What is 2 + 2?</p>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="false" max-choices="1">
      <qti-simple-choice identifier="choiceA">4</qti-simple-choice>
      <qti-simple-choice identifier="choiceB">3</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');

      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: { raw: 0, min: 0, max: 1, scaled: 0 },
      };

      // Submit correct response
      const submission = { RESPONSE: 'choiceA' };
      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.score?.raw).toBe(1);
      expect(newState.variables.SCORE).toBe(1);
      expect(newState.completionStatus).toBe('completed');
    });

    test('exposes maxScore derived from upper-bound after response processing', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="mapping-item"
                     title="Mapping Item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-mapping default-value="0" upper-bound="10">
      <qti-map-entry map-key="A" mapped-value="12"/>
      <qti-map-entry map-key="B" mapped-value="5"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>Test question</p>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');

      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: { raw: 0, min: 0, max: 10, scaled: 0 },
      };

      const submission = { RESPONSE: 'B' };
      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.score?.raw).toBe(5);
      expect(newState.score?.max).toBe(10);
      expect(newState.completionStatus).toBe('completed');
    });

    test('maintains null score for non-scored items after response processing', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="survey-item"
                     title="Survey Item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"/>

  <qti-item-body>
    <p>What is your opinion?</p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');

      const currentState: AttemptState = {
        variables: {},
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      const submission = { RESPONSE: 'My opinion' };
      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.score).toBe(null);
      expect(newState.completionStatus).toBe('completed');
    });

    test('exposes explicit MAXSCORE after response processing', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="explicit-max-item"
                     title="Explicit Max Item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>choiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-outcome-declaration identifier="MAXSCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>100</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>Test question</p>
  </qti-item-body>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-correct identifier="RESPONSE"/>
        </qti-match>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">100</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');

      const currentState: AttemptState = {
        variables: { SCORE: 0, MAXSCORE: 100 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: { raw: 0, min: 0, max: 100, scaled: 0 },
      };

      const submission = { RESPONSE: 'choiceA' };
      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.score?.raw).toBe(100);
      expect(newState.score?.max).toBe(100);
      expect(newState.completionStatus).toBe('completed');
    });

    test('derives maxScore of 1 for match_correct template after response processing', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-correct-item"
                     title="Match Correct Item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>ChoiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <p>Test question</p>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');

      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted' as const,
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: { raw: 0, min: 0, max: 1, scaled: 0 },
      };

      const submission = { RESPONSE: 'ChoiceA' };
      const newState = processResponse(itemDoc, submission, currentState);

      expect(newState.score?.raw).toBe(1);
      expect(newState.score?.max).toBe(1);
      expect(newState.completionStatus).toBe('completed');
    });
  });
});

describe('processResponse - Shuffle Order Preservation', () => {
  test('preserves shuffleOrders from input state', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="shuffle-test"
                     title="Shuffle Test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>A</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1">
      <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
      <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
      <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');

    const currentState: AttemptState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: { raw: 0, min: 0, max: 1, scaled: 0 },
      shuffleOrders: {
        RESPONSE: ['C', 'A', 'B'],
      },
    };

    const submission = { RESPONSE: 'A' };
    const newState = processResponse(itemDoc, submission, currentState);

    // Verify shuffle orders are preserved
    expect(newState.shuffleOrders).toBeDefined();
    expect(newState.shuffleOrders).toEqual({ RESPONSE: ['C', 'A', 'B'] });
  });

  test('handles state without shuffleOrders', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="no-shuffle-test"
                     title="No Shuffle Test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>A</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="false" max-choices="1">
      <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
      <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');

    const currentState: AttemptState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: { raw: 0, min: 0, max: 1, scaled: 0 },
      // No shuffleOrders
    };

    const submission = { RESPONSE: 'A' };
    const newState = processResponse(itemDoc, submission, currentState);

    // Verify state doesn't have shuffleOrders
    expect(newState.shuffleOrders).toBeUndefined();
  });

  test('preserves multiple shuffle orders for match interactions', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-shuffle-test"
                     title="Match Shuffle Test">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair">
    <qti-correct-response>
      <qti-value>S1 T1</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-match-interaction response-identifier="RESPONSE" shuffle="true">
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="S1" match-max="1">Source 1</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="S2" match-max="1">Source 2</qti-simple-associable-choice>
      </qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="T1" match-max="1">Target 1</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="T2" match-max="1">Target 2</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');

    const currentState: AttemptState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: { raw: 0, min: 0, max: 1, scaled: 0 },
      shuffleOrders: {
        RESPONSE_0: ['S2', 'S1'],
        RESPONSE_1: ['T2', 'T1'],
      },
    };

    const submission = { RESPONSE: ['S1 T1'] };
    const newState = processResponse(itemDoc, submission, currentState);

    // Verify all shuffle orders are preserved
    expect(newState.shuffleOrders).toBeDefined();
    expect(newState.shuffleOrders?.RESPONSE_0).toEqual(['S2', 'S1']);
    expect(newState.shuffleOrders?.RESPONSE_1).toEqual(['T2', 'T1']);
  });

  test('credits a directedPair response padded with whitespace', () => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="match-padded-test"
                     title="Match Padded Test">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair">
    <qti-correct-response>
      <qti-value>S1 T1</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value>
      <qti-value>0</qti-value>
    </qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-match-interaction response-identifier="RESPONSE">
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="S1" match-max="1">Source 1</qti-simple-associable-choice>
      </qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="T1" match-max="1">Target 1</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState: AttemptState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted' as const,
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };

    const newState = processResponse(itemDoc, { RESPONSE: [' S1  T1 '] }, currentState);

    expect(newState.variables.SCORE).toBe(1);
  });
});

describe('processResponse - Formula Response Processing', () => {
  describe('match_correct template with formula responses', () => {
    test('scores exact match correctly', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="canonical">
    <qti-correct-response>
      <qti-value>5x</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      const newState = processResponse(itemDoc, { RESPONSE: '5x' }, currentState);
      expect(newState.variables.SCORE).toBe(1);
    });

    test('scores equivalent expression in canonical mode', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="canonical">
    <qti-correct-response>
      <qti-value>5x</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // x*5 should match 5x in canonical mode
      const newState = processResponse(itemDoc, { RESPONSE: 'x*5' }, currentState);
      expect(newState.variables.SCORE).toBe(1);
    });

    test('scores algebraically equivalent expression in algebraic mode', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="algebraic">
    <qti-correct-response>
      <qti-value>5x</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // 2x+3x should match 5x in algebraic mode
      const newState = processResponse(itemDoc, { RESPONSE: '2x+3x' }, currentState);
      expect(newState.variables.SCORE).toBe(1);
    });

    test('rejects non-simplified expression in canonical mode', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="canonical">
    <qti-correct-response>
      <qti-value>5x</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // 2x+3x should NOT match 5x in canonical mode (not simplified)
      const newState = processResponse(itemDoc, { RESPONSE: '2x+3x' }, currentState);
      expect(newState.variables.SCORE).toBe(0);
    });

    test('defaults to canonical mode when no mode specified', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula">
    <qti-correct-response>
      <qti-value>5x</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // x*5 should match 5x with default canonical mode
      const newState = processResponse(itemDoc, { RESPONSE: 'x*5' }, currentState);
      expect(newState.variables.SCORE).toBe(1);
    });
  });

  describe('explicit qti-match with formula responses', () => {
    test('uses formula comparison with qti-match operator', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="algebraic">
    <qti-correct-response>
      <qti-value>x^2-1</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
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
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // (x+1)(x-1) should match x^2-1 in algebraic mode
      const newState = processResponse(itemDoc, { RESPONSE: '(x+1)(x-1)' }, currentState);
      expect(newState.variables.SCORE).toBe(1);
    });

    test('handles incorrect formula response', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="algebraic">
    <qti-correct-response>
      <qti-value>5x</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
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
  </qti-response-processing>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      // 6x is not equivalent to 5x
      const newState = processResponse(itemDoc, { RESPONSE: '6x' }, currentState);
      expect(newState.variables.SCORE).toBe(0);
    });
  });

  describe('edge cases', () => {
    test('handles empty formula response', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="canonical">
    <qti-correct-response>
      <qti-value>5x</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      const newState = processResponse(itemDoc, { RESPONSE: '' }, currentState);
      expect(newState.variables.SCORE).toBe(0);
    });

    test('handles null formula response', () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="formula-item">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="canonical">
    <qti-correct-response>
      <qti-value>5x</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body>
    <qti-extended-text-interaction response-identifier="RESPONSE"/>
  </qti-item-body>

  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const currentState: AttemptState = {
        variables: { SCORE: 0 },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      };

      const newState = processResponse(itemDoc, { RESPONSE: null }, currentState);
      expect(newState.variables.SCORE).toBe(0);
    });
  });
});

describe('processResponse - Template Variable Correct Response', () => {
  test('match_correct uses the correct response set by qti-set-correct-response', () => {
    // Minimal item with no static <qti-correct-response>: the correct answer
    // is set by template processing, and kept in state.correctResponses
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="template-item"
                     adaptive="false"
                     time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-response-processing
    template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

    const currentState: AttemptState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted',
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
      correctResponses: { RESPONSE: 20.0 },
    };
    const itemDoc = instantiateTemplate(parser.parseFromString(itemXml, 'text/xml'), currentState);

    // Correct answer
    const correct = processResponse(itemDoc, { RESPONSE: '20' }, currentState);
    expect(correct.variables.SCORE).toBe(1);

    // Incorrect answer
    const incorrect = processResponse(itemDoc, { RESPONSE: '10' }, currentState);
    expect(incorrect.variables.SCORE).toBe(0);
  });

  test('match_correct uses a correct response of INF set by qti-set-correct-response', () => {
    const itemDoc = parser.parseFromString(`<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="template-item-inf">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-template-processing>
    <qti-set-correct-response identifier="RESPONSE">
      <qti-base-value base-type="float">INF</qti-base-value>
    </qti-set-correct-response>
  </qti-template-processing>
  <qti-response-processing
    template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`, 'text/xml');
    const state = initializeState(itemDoc);

    const result = processResponse(instantiateTemplate(itemDoc, state), { RESPONSE: 'INF' }, state);
    expect(result.variables.SCORE).toBe(1);
  });

  test('qti-correct uses the correct response set by qti-set-correct-response', () => {
    // Item with inline response processing using <qti-correct>
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="template-item-inline"
                     adaptive="false"
                     time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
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
  </qti-response-processing>
</qti-assessment-item>`;

    const currentState: AttemptState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted',
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
      correctResponses: { RESPONSE: 15.0 },
    };
    const itemDoc = instantiateTemplate(parser.parseFromString(itemXml, 'text/xml'), currentState);

    const correct = processResponse(itemDoc, { RESPONSE: '15' }, currentState);
    expect(correct.variables.SCORE).toBe(1);

    const incorrect = processResponse(itemDoc, { RESPONSE: '5' }, currentState);
    expect(incorrect.variables.SCORE).toBe(0);
  });
});

describe('summed mapped scores with an offset and a floor', () => {
  // SCORE = max(0, -2 + map(A) + map(B) + map(C)). A maps its correct value to 2, which
  // cancels the offset, so B and C (1 point each) earn nothing unless A is correct.
  const offsetItemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="sum-offset-floor">
  <qti-response-declaration identifier="A" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>a_correct</qti-value></qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="a_correct" mapped-value="2"/>
    </qti-mapping>
  </qti-response-declaration>
  <qti-response-declaration identifier="B" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>b_correct</qti-value></qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="b_correct" mapped-value="1"/>
    </qti-mapping>
  </qti-response-declaration>
  <qti-response-declaration identifier="C" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>c_correct</qti-value></qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="c_correct" mapped-value="1"/>
    </qti-mapping>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"
                           normal-minimum="0" normal-maximum="2">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body/>

  <qti-response-processing>
    <qti-set-outcome-value identifier="SCORE">
      <qti-max>
        <qti-base-value base-type="float">0</qti-base-value>
        <qti-sum>
          <qti-base-value base-type="float">-2</qti-base-value>
          <qti-map-response identifier="A"/>
          <qti-map-response identifier="B"/>
          <qti-map-response identifier="C"/>
        </qti-sum>
      </qti-max>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

  const score = (submission: Record<string, string>): number => {
    const itemDoc = parser.parseFromString(offsetItemXml, 'text/xml');
    const currentState: AttemptState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted',
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const newState = processResponse(itemDoc, submission, currentState);
    return newState.variables.SCORE as number;
  };

  test('awards full credit when every response is correct', () => {
    expect(score({ A: 'a_correct', B: 'b_correct', C: 'c_correct' })).toBe(2);
  });

  test('awards partial credit once the offset is cancelled', () => {
    expect(score({ A: 'a_correct', B: 'b_correct', C: 'c_wrong' })).toBe(1);
    expect(score({ A: 'a_correct', B: 'b_wrong', C: 'c_correct' })).toBe(1);
    expect(score({ A: 'a_correct', B: 'b_wrong', C: 'c_wrong' })).toBe(0);
  });

  test('floors the score at 0 when the offset is not cancelled', () => {
    expect(score({ A: 'a_wrong', B: 'b_correct', C: 'c_correct' })).toBe(0);
    expect(score({ A: 'a_wrong', B: 'b_wrong', C: 'c_wrong' })).toBe(0);
  });

  test('floors the score at 0 when the cancelling response is left blank', () => {
    expect(score({ B: 'b_correct', C: 'c_correct' })).toBe(0);
  });
});

describe('all-or-nothing across interactions', () => {
  // Worth 1 point; both responses must be correct for credit (no partial credit)
  const allCorrectItemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="all-correct-across-interactions">
  <qti-response-declaration identifier="A" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>a_correct</qti-value>
    </qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="B" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>b_correct</qti-value>
    </qti-correct-response>
  </qti-response-declaration>

  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-outcome-declaration identifier="MAXSCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>1</qti-value></qti-default-value>
  </qti-outcome-declaration>

  <qti-item-body/>

  <qti-response-processing>
    <qti-response-condition>
      <qti-response-if>
        <qti-and>
          <qti-match>
            <qti-variable identifier="A"/>
            <qti-correct identifier="A"/>
          </qti-match>
          <qti-match>
            <qti-variable identifier="B"/>
            <qti-correct identifier="B"/>
          </qti-match>
        </qti-and>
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
  </qti-response-processing>
</qti-assessment-item>`;

  const score = (submission: Record<string, string>): number => {
    const itemDoc = parser.parseFromString(allCorrectItemXml, 'text/xml');
    const currentState: AttemptState = {
      variables: { SCORE: 0 },
      completionStatus: 'not_attempted',
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const newState = processResponse(itemDoc, submission, currentState);
    return newState.variables.SCORE as number;
  };

  test('awards full credit (1) when both responses are correct', () => {
    expect(
      score({ A: 'a_correct', B: 'b_correct' })
    ).toBe(1);
  });

  test('awards no credit when B is wrong', () => {
    expect(
      score({ A: 'a_correct', B: 'b_wrong' })
    ).toBe(0);
  });

  test('awards no credit when A is wrong', () => {
    expect(
      score({ A: 'a_wrong', B: 'b_correct' })
    ).toBe(0);
  });

  test('awards no credit when both responses are wrong', () => {
    expect(
      score({ A: 'a_wrong', B: 'b_wrong' })
    ).toBe(0);
  });
});

describe('outcomes between submissions', () => {
  // Each submission adds its response to FEEDBACK
  const itemXml = (adaptive: boolean) => `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     identifier="feedback-append" adaptive="${adaptive}">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="multiple" base-type="identifier"/>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
  <qti-response-processing>
    <qti-set-outcome-value identifier="FEEDBACK">
      <qti-multiple>
        <qti-variable identifier="FEEDBACK"/>
        <qti-variable identifier="RESPONSE"/>
      </qti-multiple>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;

  const submitTwice = (adaptive: boolean) => {
    const itemDoc = parser.parseFromString(itemXml(adaptive), 'text/xml');
    const initial: AttemptState = {
      variables: { SCORE: 0, FEEDBACK: null },
      completionStatus: 'not_attempted',
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    const first = processResponse(itemDoc, { RESPONSE: 'A' }, initial);
    return processResponse(itemDoc, { RESPONSE: 'B' }, first);
  };

  test('a non-adaptive item starts each submission from its outcome defaults', () => {
    const feedback = submitTwice(false).variables.FEEDBACK as unknown[];
    expect(feedback).not.toContain('A');
    expect(feedback).toContain('B');
  });

  test('an adaptive item keeps its outcomes from the last submission', () => {
    const feedback = submitTwice(true).variables.FEEDBACK as unknown[];
    expect(feedback).toContain('A');
    expect(feedback).toContain('B');
  });
});

describe('qti-exit-response', () => {
  const run = (rules: string, priorVariables: Record<string, unknown> = { SCORE: 0 }) => {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="exit-response">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-outcome-declaration identifier="AFTER" cardinality="single" base-type="boolean"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
  <qti-response-processing>
    ${rules}
    <qti-set-outcome-value identifier="AFTER">
      <qti-base-value base-type="boolean">true</qti-base-value>
    </qti-set-outcome-value>
  </qti-response-processing>
</qti-assessment-item>`;
    const itemDoc = parser.parseFromString(itemXml, 'text/xml');
    const currentState: AttemptState = {
      variables: priorVariables,
      completionStatus: 'not_attempted',
      options: resolveDeliveryOptions(),
      triesAllowed: 1,
      triesUsed: 0,
      triesRemaining: 1,
      score: null,
    };
    return processResponse(itemDoc, { RESPONSE: 'A' }, currentState);
  };

  const setScore = `<qti-set-outcome-value identifier="SCORE">
      <qti-base-value base-type="float">1</qti-base-value>
    </qti-set-outcome-value>`;

  test('keeps outcomes set before the exit', () => {
    const state = run(`${setScore}<qti-exit-response/>`);
    expect(state.variables.SCORE).toBe(1);
    expect(state.completionStatus).toBe('completed');
  });

  test('outcomes are reset before the rules run, so an early exit leaves the defaults', () => {
    const state = run('<qti-exit-response/>', { SCORE: 5, AFTER: true });
    expect(state.variables.SCORE).toBe(0);
    expect(state.variables.AFTER).toBeUndefined();
  });

  test('skips rules after the exit', () => {
    const state = run(`${setScore}<qti-exit-response/>`);
    expect(state.variables.AFTER).toBeUndefined();
  });

  test('an exit inside qti-response-if stops all remaining processing', () => {
    const state = run(`${setScore}
    <qti-response-condition>
      <qti-response-if>
        <qti-match>
          <qti-variable identifier="RESPONSE"/>
          <qti-correct identifier="RESPONSE"/>
        </qti-match>
        <qti-exit-response/>
        <qti-set-outcome-value identifier="SCORE">
          <qti-base-value base-type="float">2</qti-base-value>
        </qti-set-outcome-value>
      </qti-response-if>
    </qti-response-condition>`);
    expect(state.variables.SCORE).toBe(1);
    expect(state.variables.AFTER).toBeUndefined();
  });
});
