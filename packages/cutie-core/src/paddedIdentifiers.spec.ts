// spell-checker: ignore HIDEME
import { describe, expect, test } from 'vitest';
import { plainValues, submitValues } from './testing/plainValues.js';
import type { StimulusResolver } from './types.js';
import { beginAttempt, listItemDependencies } from './index.js';

/**
 * Identifier attributes are NCNames, which collapse whitespace, so " A " is a
 * valid spelling of "A". Each item here pads one or both sides of a comparison,
 * which fails unless both sides are read in the same form.
 */

const item = (content: string) => `
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  identifier="item" title="Item" adaptive="false" time-dependent="false">
  ${content}
</qti-assessment-item>`;

describe('scoring and feedback', () => {
  const scored = item(`
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-mapping default-value="0"><qti-map-entry map-key="A" mapped-value="2"/></qti-mapping>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-outcome-declaration identifier="MAPPED" cardinality="single" base-type="float"/>
  <qti-outcome-declaration identifier="ECHO" cardinality="single" base-type="identifier"/>
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier=" A ">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
    <qti-feedback-block outcome-identifier=" FEEDBACK " identifier="HIDEME" show-hide="hide">
      <qti-content-body><p>Hidden once answered</p></qti-content-body>
    </qti-feedback-block>
  </qti-item-body>
  <qti-response-processing>
    <qti-set-outcome-value identifier="FEEDBACK">
      <qti-base-value base-type="identifier">HIDEME</qti-base-value>
    </qti-set-outcome-value>
    <qti-set-outcome-value identifier=" SCORE ">
      <qti-base-value base-type="float">1</qti-base-value>
    </qti-set-outcome-value>
    <qti-set-outcome-value identifier="MAPPED"><qti-map-response identifier=" RESPONSE "/></qti-set-outcome-value>
    <qti-set-outcome-value identifier="ECHO"><qti-variable identifier=" RESPONSE "/></qti-set-outcome-value>
  </qti-response-processing>`);

  async function submitA() {
    const { state } = await beginAttempt(scored);
    return submitValues({ RESPONSE: 'A' }, state, scored);
  }

  test('a padded qti-set-outcome-value sets the declared outcome', async () => {
    const { state } = await submitA();
    expect(plainValues(state.variables).SCORE).toBe(1);
    expect(plainValues(state.variables)).not.toHaveProperty([' SCORE ']);
  });

  test('a padded qti-map-response maps the response', async () => {
    expect(plainValues((await submitA()).state.variables).MAPPED).toBe(2);
  });

  test('a padded qti-variable reads the response', async () => {
    expect(plainValues((await submitA()).state.variables).ECHO).toBe('A');
  });

  test('the template sends a padded choice identifier trimmed', async () => {
    const { template } = await beginAttempt(scored);
    expect(template).toContain('<qti-simple-choice identifier="A">');
  });

  test('feedback with a padded outcome-identifier is withheld when its outcome hides it', async () => {
    expect((await submitA()).template).not.toContain('Hidden once answered');
  });
});

describe('submission', () => {
  test.each([
    ['declaration', ' RESPONSE ', 'RESPONSE'],
    ['interaction', 'RESPONSE', ' RESPONSE '],
    ['declaration and the interaction, differently,', ' RESPONSE', 'RESPONSE  '],
  ])('a response is accepted and scored when the %s is padded', async (_, declared, bound) => {
    const bothWays = item(`
  <qti-response-declaration identifier="${declared}" cardinality="multiple" base-type="identifier">
    <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="${bound}" max-choices="0" min-choices="1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>`);

    const { state, template } = await beginAttempt(bothWays);
    // Submit under the identifier the template gives the interaction, as the client does
    const key = /<qti-choice-interaction response-identifier="([^"]*)"/.exec(template)?.[1] ?? '';
    const result = await submitValues({ [key]: ['A'] }, state, bothWays);
    expect(plainValues(result.state.variables).SCORE).toBe(1);
  });
});

describe('map keys', () => {
  test.each([
    ['a padded choice', ' A '],
    ['a choice without padding', 'A'],
  ])('a padded map-key maps %s', async (_, identifier) => {
    const mapped = item(`
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-mapping default-value="0"><qti-map-entry map-key=" A " mapped-value="2"/></qti-mapping>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="${identifier}">A</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
  <qti-response-processing>
    <qti-set-outcome-value identifier="SCORE"><qti-map-response identifier="RESPONSE"/></qti-set-outcome-value>
  </qti-response-processing>`);

    const { state, template } = await beginAttempt(mapped);
    // Submit the identifier as the template gives it, as the client does
    const sent = /<qti-simple-choice identifier="([^"]*)"/.exec(template)?.[1] ?? '';
    const result = await submitValues({ RESPONSE: sent }, state, mapped);
    expect(plainValues(result.state.variables).SCORE).toBe(2);
  });
});

describe('template processing', () => {
  const choice = (identifier: string) =>
    `<qti-simple-choice identifier="${identifier}" template-identifier=" T " show-hide="show">${identifier}</qti-simple-choice>`;

  test('a padded template-identifier shows the choice its variable names', async () => {
    const { state, template } = await beginAttempt(item(`
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-template-declaration identifier="T" cardinality="single" base-type="identifier"/>
  <qti-template-processing>
    <qti-set-template-value identifier="T"><qti-base-value base-type="identifier">A</qti-base-value></qti-set-template-value>
  </qti-template-processing>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      ${choice('A')}${choice('B')}
    </qti-choice-interaction>
  </qti-item-body>`));

    expect(plainValues(state.variables).T).toBe('A');
    expect(plainValues(state.variables)).not.toHaveProperty([' T ']);
    expect(template).toContain('identifier="A"');
    expect(template).not.toContain('identifier="B"');
  });
});

describe('match groups', () => {
  test('the template sends a padded match-group in canonical form', async () => {
    const { template } = await beginAttempt(item(`
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
  <qti-item-body>
    <qti-match-interaction response-identifier="RESPONSE" max-associations="1">
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="A" match-max="1" match-group="  X   Y ">A</qti-simple-associable-choice>
      </qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="X" match-max="1">X</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="Y" match-max="1">Y</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
  </qti-item-body>`));

    expect(template).toContain('match-group="X Y"');
  });
});

describe('stimulus docks', () => {
  const resolveStimuli: StimulusResolver = async (refs) => refs.map(() => `
<qti-assessment-stimulus xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="S" title="S">
  <qti-stimulus-body><p>The passage</p></qti-stimulus-body>
</qti-assessment-stimulus>`);

  describe.each([
    ['a padded reference and dock', ' S ', ' S '],
    ['a padded reference', ' S ', 'S'],
  ])('%s', (_, ref, dock) => {
    const docked = item(`
  <qti-assessment-stimulus-ref identifier="${ref}" href="passage.xml"/>
  <qti-item-body><div data-stimulus-idref="${dock}"></div></qti-item-body>`);

    test('fills the dock and trims its reference', async () => {
      const { template } = await beginAttempt(docked, { resolveStimuli });
      expect(template).toMatch(/<div data-stimulus-idref="S">\s*<p>The passage<\/p>/);
    });

    test('lists the stimulus as docked', () => {
      expect(listItemDependencies(docked).stimuli).toEqual([
        { identifier: 'S', href: 'passage.xml', docked: true },
      ]);
    });
  });
});
