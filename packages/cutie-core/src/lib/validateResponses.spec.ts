import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { typedResponses } from '../testing/plainValues.js';
import type { ResponseData } from '../types.js';
import { initializeState } from './initializeState.js';
import { readSubmission, ResponseValidationError } from './validateResponses.js';

/** Validates a first submission, made as an attempt at the item begins */
function validateSubmission(values: Record<string, unknown>, itemDoc: Document): void {
  readSubmission(typedResponses(itemDoc, values), itemDoc, initializeState(itemDoc));
}

function parseItem(xml: string): Document {
  return new DOMParser().parseFromString(xml.trim(), 'text/xml');
}

const NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const declare = (cardinality: string) =>
  `<qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="identifier"/>`;

const makeItem = (interactionAttrs: string, cardinality = 'multiple') => `
  <qti-assessment-item xmlns="${NS}">
    ${declare(cardinality)}
    <qti-item-body>
      <qti-choice-interaction response-identifier="RESPONSE" ${interactionAttrs}>
        <qti-simple-choice identifier="A">A</qti-simple-choice>
        <qti-simple-choice identifier="B">B</qti-simple-choice>
        <qti-simple-choice identifier="C">C</qti-simple-choice>
      </qti-choice-interaction>
    </qti-item-body>
  </qti-assessment-item>
`;

// spell-checker: ignore hottext
const makeHottextItem = (attrs: string, cardinality = 'multiple') => `
  <qti-assessment-item xmlns="${NS}">
    ${declare(cardinality)}
    <qti-item-body>
      <qti-hottext-interaction response-identifier="RESPONSE" ${attrs}>
        <p>
          Alpha <qti-hottext identifier="A">Item A</qti-hottext>
          beta <qti-hottext identifier="B">Item B</qti-hottext>
          gamma <qti-hottext identifier="C">Item C</qti-hottext>.
        </p>
      </qti-hottext-interaction>
    </qti-item-body>
  </qti-assessment-item>
`;

const makeHotspotItem = (attrs: string, cardinality = 'multiple') => `
  <qti-assessment-item xmlns="${NS}">
    ${declare(cardinality)}
    <qti-item-body>
      <qti-hotspot-interaction response-identifier="RESPONSE" ${attrs}>
        <object type="image/png" data="map.png" width="300" height="100"></object>
        <qti-hotspot-choice identifier="A" shape="circle" coords="50,50,20"/>
        <qti-hotspot-choice identifier="B" shape="circle" coords="150,50,20"/>
        <qti-hotspot-choice identifier="C" shape="circle" coords="250,50,20"/>
      </qti-hotspot-interaction>
    </qti-item-body>
  </qti-assessment-item>
`;

const makeTextEntryItem = (attrs: string, cardinality = 'single') => `
  <qti-assessment-item xmlns="${NS}">
    ${declare(cardinality)}
    <qti-item-body>
      <qti-text-entry-interaction response-identifier="RESPONSE" ${attrs} />
    </qti-item-body>
  </qti-assessment-item>
`;

const makeExtendedTextItem = (attrs: string, cardinality = 'single') => `
  <qti-assessment-item xmlns="${NS}">
    ${declare(cardinality)}
    <qti-item-body>
      <qti-extended-text-interaction response-identifier="RESPONSE" ${attrs} />
    </qti-item-body>
  </qti-assessment-item>
`;

const makeInlineChoiceItem = (attrs: string, cardinality = 'single') => `
  <qti-assessment-item xmlns="${NS}">
    ${declare(cardinality)}
    <qti-item-body>
      <p>
        <qti-inline-choice-interaction response-identifier="RESPONSE" ${attrs}>
          <qti-inline-choice identifier="A">A</qti-inline-choice>
          <qti-inline-choice identifier="B">B</qti-inline-choice>
        </qti-inline-choice-interaction>
      </p>
    </qti-item-body>
  </qti-assessment-item>
`;

const makeGapMatchItem = (attrs: string, cardinality = 'multiple') => `
  <qti-assessment-item xmlns="${NS}">
    ${declare(cardinality)}
    <qti-item-body>
      <qti-gap-match-interaction response-identifier="RESPONSE" ${attrs}>
        <qti-gap-text identifier="G1" match-max="1">Word1</qti-gap-text>
        <qti-gap-text identifier="G2" match-max="1">Word2</qti-gap-text>
        <p><qti-gap identifier="gap1"/> <qti-gap identifier="gap2"/></p>
      </qti-gap-match-interaction>
    </qti-item-body>
  </qti-assessment-item>
`;

const makeMatchItem = (attrs: string, cardinality = 'multiple') => `
  <qti-assessment-item xmlns="${NS}">
    ${declare(cardinality)}
    <qti-item-body>
      <qti-match-interaction response-identifier="RESPONSE" ${attrs}>
        <qti-simple-match-set>
          <qti-simple-associable-choice identifier="S1" match-max="1">S1</qti-simple-associable-choice>
        </qti-simple-match-set>
        <qti-simple-match-set>
          <qti-simple-associable-choice identifier="T1" match-max="1">T1</qti-simple-associable-choice>
          <qti-simple-associable-choice identifier="T2" match-max="1">T2</qti-simple-associable-choice>
        </qti-simple-match-set>
      </qti-match-interaction>
    </qti-item-body>
  </qti-assessment-item>
`;

describe('validateSubmission', () => {
  it('does not throw when no constraints are set', () => {
    const doc = parseItem(makeItem('max-choices="0"', 'single'));
    expect(() => validateSubmission({ RESPONSE: 'A' }, doc)).not.toThrow();
  });

  it('does not throw when min-choices is satisfied', () => {
    const doc = parseItem(makeItem('max-choices="3" min-choices="2"'));
    expect(() => validateSubmission({ RESPONSE: ['A', 'B'] }, doc)).not.toThrow();
  });

  it('throws ResponseValidationError when too few choices selected', () => {
    const doc = parseItem(makeItem('max-choices="3" min-choices="2"'));
    expect(() => validateSubmission({ RESPONSE: ['A'] }, doc)).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: ['A'] }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(1);
      expect(err.errors[0]!.responseIdentifier).toBe('RESPONSE');
      expect(err.errors[0]!.constraint).toBe('min-choices');
    }
  });

  it('throws when null response violates min-choices', () => {
    const doc = parseItem(makeItem('max-choices="3" min-choices="1"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
  });

  it('throws when response is missing for min-choices', () => {
    const doc = parseItem(makeItem('max-choices="3" min-choices="1"'));
    expect(() => validateSubmission({}, doc)).toThrow(ResponseValidationError);
  });

  it('throws when too many choices selected (server guard)', () => {
    const doc = parseItem(makeItem('max-choices="2"'));
    expect(() => validateSubmission({ RESPONSE: ['A', 'B', 'C'] }, doc)).toThrow(
      ResponseValidationError
    );

    try {
      validateSubmission({ RESPONSE: ['A', 'B', 'C'] }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors[0]!.constraint).toBe('max-choices');
    }
  });

  it('validates multiple interactions independently', () => {
    const xml = `
      <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0">
        <qti-response-declaration identifier="R1" cardinality="multiple" base-type="identifier"/>
        <qti-response-declaration identifier="R2" cardinality="single" base-type="identifier"/>
        <qti-item-body>
          <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2">
            <qti-simple-choice identifier="A">A</qti-simple-choice>
            <qti-simple-choice identifier="B">B</qti-simple-choice>
          </qti-choice-interaction>
          <qti-choice-interaction response-identifier="R2" max-choices="1" min-choices="1">
            <qti-simple-choice identifier="X">X</qti-simple-choice>
            <qti-simple-choice identifier="Y">Y</qti-simple-choice>
          </qti-choice-interaction>
        </qti-item-body>
      </qti-assessment-item>
    `;
    const doc = parseItem(xml);

    // Both invalid
    try {
      validateSubmission({ R1: ['A'], R2: null }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(2);
      expect(err.errors[0]!.responseIdentifier).toBe('R1');
      expect(err.errors[1]!.responseIdentifier).toBe('R2');
    }
  });

  it('passes when single-select max-choices="1" with one selection', () => {
    const doc = parseItem(makeItem('max-choices="1"', 'single'));
    expect(() => validateSubmission({ RESPONSE: 'A' }, doc)).not.toThrow();
  });
});

describe('validateHottextInteractions', () => {
  it('passes when min-choices and max-choices are satisfied', () => {
    const doc = parseItem(makeHottextItem('min-choices="1" max-choices="2"'));
    expect(() => validateSubmission({ RESPONSE: ['B', 'C'] }, doc)).not.toThrow();
  });

  it('fails when too few selected', () => {
    const doc = parseItem(makeHottextItem('min-choices="2" max-choices="3"'));
    expect(() => validateSubmission({ RESPONSE: ['B'] }, doc)).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: ['B'] }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(1);
      expect(err.errors[0]!.constraint).toBe('min-choices');
    }
  });

  it('fails when too many selected (server guard)', () => {
    const doc = parseItem(makeHottextItem('max-choices="2"'));
    expect(() => validateSubmission({ RESPONSE: ['A', 'B', 'C'] }, doc)).toThrow(
      ResponseValidationError
    );

    try {
      validateSubmission({ RESPONSE: ['A', 'B', 'C'] }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors[0]!.constraint).toBe('max-choices');
    }
  });

  it('fails when null response violates min-choices', () => {
    const doc = parseItem(makeHottextItem('min-choices="1"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
  });

  it('passes for single-select scalar response within max-choices="1"', () => {
    const doc = parseItem(makeHottextItem('max-choices="1"', 'single'));
    expect(() => validateSubmission({ RESPONSE: 'B' }, doc)).not.toThrow();
  });

  it('passes with no constraints', () => {
    const doc = parseItem(makeHottextItem('max-choices="0"'));
    expect(() => validateSubmission({ RESPONSE: [] }, doc)).not.toThrow();
  });
});

describe('validateHotspotInteractions', () => {
  it('passes when min-choices and max-choices are satisfied', () => {
    const doc = parseItem(makeHotspotItem('min-choices="1" max-choices="2"'));
    expect(() => validateSubmission({ RESPONSE: ['A', 'B'] }, doc)).not.toThrow();
  });

  it('passes a single scalar response with no attributes', () => {
    const doc = parseItem(makeHotspotItem('', 'single'));
    expect(() => validateSubmission({ RESPONSE: 'A' }, doc)).not.toThrow();
  });

  it('fails when too few selected', () => {
    expect(violatedConstraints(makeHotspotItem('min-choices="2" max-choices="3"'), ['A'])).toEqual(['min-choices']);
  });

  it('fails when null response violates min-choices', () => {
    const doc = parseItem(makeHotspotItem('min-choices="1"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
  });

  it('defaults min-choices to 0', () => {
    const doc = parseItem(makeHotspotItem(''));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).not.toThrow();
  });
});

describe('validateTextEntryInteractions', () => {
  it('passes when value matches pattern-mask', () => {
    const doc = parseItem(makeTextEntryItem('pattern-mask="\\d{3}"'));
    expect(() => validateSubmission({ RESPONSE: '123' }, doc)).not.toThrow();
  });

  it('fails when value does not match pattern-mask', () => {
    const doc = parseItem(makeTextEntryItem('pattern-mask="\\d{3}"'));
    expect(() => validateSubmission({ RESPONSE: 'abc' }, doc)).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: 'abc' }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(1);
      expect(err.errors[0]!.constraint).toBe('pattern-mask');
    }
  });

  it('fails when null response does not match pattern-mask', () => {
    const doc = parseItem(makeTextEntryItem('pattern-mask="\\d{3}"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
  });

  it('fails when pattern-mask matches only part of the value', () => {
    const doc = parseItem(makeTextEntryItem('pattern-mask="[0-9]+"'));
    expect(() => validateSubmission({ RESPONSE: 'abc1' }, doc)).toThrow(ResponseValidationError);
    expect(() => validateSubmission({ RESPONSE: '123' }, doc)).not.toThrow();
  });

  it('matches each alternative of pattern-mask against the whole value', () => {
    const doc = parseItem(makeTextEntryItem('pattern-mask="yes|no"'));
    expect(() => validateSubmission({ RESPONSE: 'no' }, doc)).not.toThrow();
    expect(() => validateSubmission({ RESPONSE: 'yesterday' }, doc)).toThrow(ResponseValidationError);
  });

  it('passes when no pattern-mask is set', () => {
    const doc = parseItem(makeTextEntryItem(''));
    expect(() => validateSubmission({ RESPONSE: 'anything' }, doc)).not.toThrow();
  });
});

describe('validateExtendedTextInteractions', () => {
  it('passes when min-strings is satisfied', () => {
    const doc = parseItem(makeExtendedTextItem('min-strings="1"'));
    expect(() => validateSubmission({ RESPONSE: 'Some text' }, doc)).not.toThrow();
  });

  it('fails when value is empty and min-strings requires input', () => {
    const doc = parseItem(makeExtendedTextItem('min-strings="1"'));
    expect(() => validateSubmission({ RESPONSE: '' }, doc)).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: '' }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(1);
      expect(err.errors[0]!.constraint).toBe('min-strings');
    }
  });

  it('fails when value is whitespace only', () => {
    const doc = parseItem(makeExtendedTextItem('min-strings="1"'));
    expect(() => validateSubmission({ RESPONSE: '   ' }, doc)).toThrow(ResponseValidationError);
  });

  it('fails when response is null', () => {
    const doc = parseItem(makeExtendedTextItem('min-strings="1"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
  });

  it('passes when no min-strings is set', () => {
    const doc = parseItem(makeExtendedTextItem(''));
    expect(() => validateSubmission({ RESPONSE: '' }, doc)).not.toThrow();
  });

  it('fails when pattern-mask matches only part of the value', () => {
    const doc = parseItem(makeExtendedTextItem('pattern-mask="[0-9]+"'));
    expect(() => validateSubmission({ RESPONSE: 'abc1' }, doc)).toThrow(ResponseValidationError);
  });

  it('passes when value matches pattern-mask', () => {
    const doc = parseItem(makeExtendedTextItem('pattern-mask="\\d{3}"'));
    expect(() => validateSubmission({ RESPONSE: '123' }, doc)).not.toThrow();
  });

  it('fails when value does not match pattern-mask', () => {
    const doc = parseItem(makeExtendedTextItem('pattern-mask="\\d{3}"'));
    expect(() => validateSubmission({ RESPONSE: 'abc' }, doc)).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: 'abc' }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(1);
      expect(err.errors[0]!.constraint).toBe('pattern-mask');
    }
  });

  it('fails when null response does not match pattern-mask', () => {
    const doc = parseItem(makeExtendedTextItem('pattern-mask="\\d{3}"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
  });

  it('passes when no pattern-mask is set', () => {
    const doc = parseItem(makeExtendedTextItem(''));
    expect(() => validateSubmission({ RESPONSE: 'anything' }, doc)).not.toThrow();
  });

  it('reports both min-strings and pattern-mask errors independently', () => {
    const doc = parseItem(makeExtendedTextItem('min-strings="1" pattern-mask="\\d+"'));
    try {
      validateSubmission({ RESPONSE: '' }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(2);
      expect(err.errors[0]!.constraint).toBe('min-strings');
      expect(err.errors[1]!.constraint).toBe('pattern-mask');
    }
  });

  describe('data-min-characters', () => {
    it('passes when text meets minimum', () => {
      const doc = parseItem(makeExtendedTextItem('data-min-characters="5"'));
      expect(() => validateSubmission({ RESPONSE: 'hello' }, doc)).not.toThrow();
    });

    it('passes when text exceeds minimum', () => {
      const doc = parseItem(makeExtendedTextItem('data-min-characters="5"'));
      expect(() => validateSubmission({ RESPONSE: 'hello world' }, doc)).not.toThrow();
    });

    it('fails when text is under minimum', () => {
      const doc = parseItem(makeExtendedTextItem('data-min-characters="10"'));
      expect(() => validateSubmission({ RESPONSE: 'short' }, doc)).toThrow(ResponseValidationError);

      try {
        validateSubmission({ RESPONSE: 'short' }, doc);
      } catch (e) {
        const err = e as ResponseValidationError;
        expect(err.errors).toHaveLength(1);
        expect(err.errors[0]!.constraint).toBe('data-min-characters');
      }
    });

    it('fails when response is empty (implies required)', () => {
      const doc = parseItem(makeExtendedTextItem('data-min-characters="5"'));
      expect(() => validateSubmission({ RESPONSE: '' }, doc)).toThrow(ResponseValidationError);
    });

    it('fails when response is null', () => {
      const doc = parseItem(makeExtendedTextItem('data-min-characters="5"'));
      expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
    });

    it('trims whitespace before checking length', () => {
      const doc = parseItem(makeExtendedTextItem('data-min-characters="5"'));
      expect(() => validateSubmission({ RESPONSE: '  hi  ' }, doc)).toThrow(ResponseValidationError);
    });

    it('strips HTML tags for xhtml format', () => {
      const doc = parseItem(makeExtendedTextItem('format="xhtml" data-min-characters="10"'));
      // "Short" is only 5 chars of text content
      expect(() => validateSubmission({ RESPONSE: '<p>Short</p>' }, doc)).toThrow(
        ResponseValidationError
      );
    });

    it('passes for xhtml when text content meets minimum', () => {
      const doc = parseItem(makeExtendedTextItem('format="xhtml" data-min-characters="5"'));
      expect(() =>
        validateSubmission({ RESPONSE: '<p>Hello world</p>' }, doc)
      ).not.toThrow();
    });
  });

  describe('data-max-characters', () => {
    it('passes when text is under limit', () => {
      const doc = parseItem(makeExtendedTextItem('data-max-characters="20"'));
      expect(() => validateSubmission({ RESPONSE: 'short' }, doc)).not.toThrow();
    });

    it('passes when text is at exactly the limit', () => {
      const doc = parseItem(makeExtendedTextItem('data-max-characters="5"'));
      expect(() => validateSubmission({ RESPONSE: 'hello' }, doc)).not.toThrow();
    });

    it('fails when text exceeds limit', () => {
      const doc = parseItem(makeExtendedTextItem('data-max-characters="5"'));
      expect(() => validateSubmission({ RESPONSE: 'hello world' }, doc)).toThrow(
        ResponseValidationError
      );

      try {
        validateSubmission({ RESPONSE: 'hello world' }, doc);
      } catch (e) {
        const err = e as ResponseValidationError;
        expect(err.errors).toHaveLength(1);
        expect(err.errors[0]!.constraint).toBe('data-max-characters');
      }
    });

    it('passes when response is empty', () => {
      const doc = parseItem(makeExtendedTextItem('data-max-characters="5"'));
      expect(() => validateSubmission({ RESPONSE: '' }, doc)).not.toThrow();
    });

    it('trims whitespace before checking length', () => {
      const doc = parseItem(makeExtendedTextItem('data-max-characters="5"'));
      // "hello" is 5 chars, padding shouldn't cause failure
      expect(() => validateSubmission({ RESPONSE: '  hello  ' }, doc)).not.toThrow();
    });

    it('strips HTML tags for xhtml format', () => {
      const doc = parseItem(makeExtendedTextItem('format="xhtml" data-max-characters="5"'));
      // "Hello world" is 11 chars of text content
      expect(() => validateSubmission({ RESPONSE: '<p>Hello world</p>' }, doc)).toThrow(
        ResponseValidationError
      );
    });

    it('passes for xhtml when text content is under limit', () => {
      const doc = parseItem(makeExtendedTextItem('format="xhtml" data-max-characters="20"'));
      expect(() =>
        validateSubmission({ RESPONSE: '<p>Short</p>' }, doc)
      ).not.toThrow();
    });
  });

  describe('combined data-min-characters + data-max-characters', () => {
    it('passes when text is in range', () => {
      const doc = parseItem(
        makeExtendedTextItem('data-min-characters="5" data-max-characters="20"')
      );
      expect(() => validateSubmission({ RESPONSE: 'hello world' }, doc)).not.toThrow();
    });

    it('reports both errors when empty (under min, but max passes since 0 <= max)', () => {
      const doc = parseItem(
        makeExtendedTextItem('data-min-characters="5" data-max-characters="20"')
      );
      try {
        validateSubmission({ RESPONSE: '' }, doc);
      } catch (e) {
        const err = e as ResponseValidationError;
        // Only min-characters fails (0 < 5), max-characters passes (0 <= 20)
        expect(err.errors).toHaveLength(1);
        expect(err.errors[0]!.constraint).toBe('data-min-characters');
      }
    });
  });

  describe('xhtml format', () => {
    it('strips HTML tags for min-strings empty check', () => {
      const doc = parseItem(makeExtendedTextItem('format="xhtml" min-strings="1"'));
      // HTML with only tags and whitespace should be treated as empty
      expect(() => validateSubmission({ RESPONSE: '<p><br></p>' }, doc)).toThrow(
        ResponseValidationError
      );
    });

    it('passes min-strings when HTML contains text content', () => {
      const doc = parseItem(makeExtendedTextItem('format="xhtml" min-strings="1"'));
      expect(() =>
        validateSubmission({ RESPONSE: '<p>Some text</p>' }, doc)
      ).not.toThrow();
    });

    it('skips pattern-mask validation for xhtml format', () => {
      const doc = parseItem(makeExtendedTextItem('format="xhtml" pattern-mask="\\d+"'));
      // This would fail pattern-mask for plain text, but xhtml skips it
      expect(() =>
        validateSubmission({ RESPONSE: '<p>not digits</p>' }, doc)
      ).not.toThrow();
    });

    it('reports only min-strings error (not pattern-mask) for empty xhtml', () => {
      const doc = parseItem(
        makeExtendedTextItem('format="xhtml" min-strings="1" pattern-mask="\\d+"')
      );
      try {
        validateSubmission({ RESPONSE: '<p></p>' }, doc);
      } catch (e) {
        const err = e as ResponseValidationError;
        // Only min-strings error, pattern-mask is skipped for xhtml
        expect(err.errors).toHaveLength(1);
        expect(err.errors[0]!.constraint).toBe('min-strings');
      }
    });
  });
});

describe('validateInlineChoiceInteractions', () => {
  it('passes when required and value is provided', () => {
    const doc = parseItem(makeInlineChoiceItem('required="true"'));
    expect(() => validateSubmission({ RESPONSE: 'A' }, doc)).not.toThrow();
  });

  it('fails when required and value is null', () => {
    const doc = parseItem(makeInlineChoiceItem('required="true"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: null }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(1);
      expect(err.errors[0]!.constraint).toBe('required');
    }
  });

  it('fails when required and value is empty string', () => {
    const doc = parseItem(makeInlineChoiceItem('required="true"'));
    expect(() => validateSubmission({ RESPONSE: '' }, doc)).toThrow(ResponseValidationError);
  });

  it('fails when min-choices >= 1 and no value', () => {
    const doc = parseItem(makeInlineChoiceItem('min-choices="1"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: null }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors[0]!.constraint).toBe('min-choices');
    }
  });

  it('passes when not required and no value', () => {
    const doc = parseItem(makeInlineChoiceItem(''));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).not.toThrow();
  });
});

describe('validateGapMatchInteractions', () => {
  it('passes when min-associations is satisfied', () => {
    const doc = parseItem(makeGapMatchItem('min-associations="1" max-associations="2"'));
    expect(() => validateSubmission({ RESPONSE: ['G1 gap1'] }, doc)).not.toThrow();
  });

  it('fails when too few associations', () => {
    const doc = parseItem(makeGapMatchItem('min-associations="2" max-associations="3"'));
    expect(() => validateSubmission({ RESPONSE: ['G1 gap1'] }, doc)).toThrow(
      ResponseValidationError
    );

    try {
      validateSubmission({ RESPONSE: ['G1 gap1'] }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(1);
      expect(err.errors[0]!.constraint).toBe('min-associations');
    }
  });

  it('fails when too many associations', () => {
    const doc = parseItem(makeGapMatchItem('max-associations="1"'));
    expect(() =>
      validateSubmission({ RESPONSE: ['G1 gap1', 'G2 gap2'] }, doc)
    ).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: ['G1 gap1', 'G2 gap2'] }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors[0]!.constraint).toBe('max-associations');
    }
  });

  it('fails when null response violates min-associations', () => {
    const doc = parseItem(makeGapMatchItem('min-associations="1"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
  });

  it('passes with no constraints', () => {
    const doc = parseItem(makeGapMatchItem(''));
    expect(() => validateSubmission({ RESPONSE: [] }, doc)).not.toThrow();
  });
});

describe('validateMatchInteractions', () => {
  it('passes when min-associations is satisfied', () => {
    const doc = parseItem(makeMatchItem('min-associations="1" max-associations="2"'));
    expect(() => validateSubmission({ RESPONSE: ['S1 T1'] }, doc)).not.toThrow();
  });

  it('fails when too few associations', () => {
    const doc = parseItem(makeMatchItem('min-associations="2" max-associations="3"'));
    expect(() => validateSubmission({ RESPONSE: ['S1 T1'] }, doc)).toThrow(
      ResponseValidationError
    );

    try {
      validateSubmission({ RESPONSE: ['S1 T1'] }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors).toHaveLength(1);
      expect(err.errors[0]!.constraint).toBe('min-associations');
    }
  });

  it('fails when too many associations', () => {
    const doc = parseItem(makeMatchItem('max-associations="1"'));
    expect(() =>
      validateSubmission({ RESPONSE: ['S1 T1', 'S1 T2'] }, doc)
    ).toThrow(ResponseValidationError);

    try {
      validateSubmission({ RESPONSE: ['S1 T1', 'S1 T2'] }, doc);
    } catch (e) {
      const err = e as ResponseValidationError;
      expect(err.errors[0]!.constraint).toBe('max-associations');
    }
  });

  it('fails when null response violates min-associations', () => {
    const doc = parseItem(makeMatchItem('min-associations="1"'));
    expect(() => validateSubmission({ RESPONSE: null }, doc)).toThrow(ResponseValidationError);
  });

  it('passes with no constraints', () => {
    const doc = parseItem(makeMatchItem(''));
    expect(() => validateSubmission({ RESPONSE: [] }, doc)).not.toThrow();
  });
});

/** The constraints a submission breaks, none when it is valid */
function violatedConstraints(xml: string, response: unknown): string[] {
  try {
    validateSubmission({ RESPONSE: response }, parseItem(xml));
    return [];
  } catch (e) {
    if (!(e instanceof ResponseValidationError)) throw e;
    return e.errors.map((error) => error.constraint);
  }
}

describe('validateGapMatchInteractions match-max and gap capacity', () => {
  const gapItem = (choiceTag: string, matchMax: string) => `
    <qti-assessment-item xmlns="${NS}">
      ${declare('multiple')}
      <qti-item-body>
        <qti-gap-match-interaction response-identifier="RESPONSE" max-associations="0">
          <${choiceTag} identifier="A" ${matchMax}>A</${choiceTag}>
          <${choiceTag} identifier="B" ${matchMax}>B</${choiceTag}>
          <p>x <qti-gap identifier="G1"/> y <qti-gap identifier="G2"/></p>
        </qti-gap-match-interaction>
      </qti-item-body>
    </qti-assessment-item>
  `;

  for (const choiceTag of ['qti-gap-text', 'qti-gap-img']) {
    describe(choiceTag, () => {
      it('accepts each choice in its own gap', () => {
        expect(violatedConstraints(gapItem(choiceTag, 'match-max="1"'), ['A G1', 'B G2'])).toEqual([]);
      });

      it('rejects one choice in two gaps when its match-max is 1', () => {
        expect(violatedConstraints(gapItem(choiceTag, 'match-max="1"'), ['A G1', 'A G2'])).toEqual(['match-max']);
      });

      it('accepts one choice in two gaps when its match-max is 0 or 2', () => {
        expect(violatedConstraints(gapItem(choiceTag, 'match-max="0"'), ['A G1', 'A G2'])).toEqual([]);
        expect(violatedConstraints(gapItem(choiceTag, 'match-max="2"'), ['A G1', 'A G2'])).toEqual([]);
      });

      it('rejects two choices in one gap', () => {
        expect(violatedConstraints(gapItem(choiceTag, 'match-max="0"'), ['A G1', 'B G1'])).toEqual(['match-max']);
      });

      it('rejects a duplicated pair under match-max 1', () => {
        expect(violatedConstraints(gapItem(choiceTag, 'match-max="1"'), ['A G1', 'A G1'])).toEqual(['match-max', 'match-max']);
      });

      it('allows one use when match-max is missing', () => {
        expect(violatedConstraints(gapItem(choiceTag, ''), ['A G1'])).toEqual([]);
        expect(violatedConstraints(gapItem(choiceTag, ''), ['A G1', 'A G2'])).toEqual(['match-max']);
      });
    });
  }

  it('doesn\'t count a value with extra tokens as a use of its choice', () => {
    expect(violatedConstraints(gapItem('qti-gap-text', 'match-max="1"'), ['A G1', 'A G1 junk'])).toEqual(['pairing']);
  });

  it('names the choice and the gap in its messages', () => {
    try {
      validateSubmission({ RESPONSE: ['A G1', 'A G1'] }, parseItem(gapItem('qti-gap-text', 'match-max="1"')));
      expect.unreachable();
    } catch (e) {
      expect((e as ResponseValidationError).errors.map((error) => error.message)).toEqual([
        'Choice A is used 2 times, at most 1',
        'Gap G1 holds 2 choices, at most 1',
      ]);
    }
  });
});

describe('validateMatchInteractions match-max', () => {
  const matchItem = (sourceMax: string, targetMax: string) => `
    <qti-assessment-item xmlns="${NS}">
      ${declare('multiple')}
      <qti-item-body>
        <qti-match-interaction response-identifier="RESPONSE" max-associations="0">
          <qti-simple-match-set>
            <qti-simple-associable-choice identifier="S1" match-max="${sourceMax}">S1</qti-simple-associable-choice>
            <qti-simple-associable-choice identifier="S2" match-max="${sourceMax}">S2</qti-simple-associable-choice>
          </qti-simple-match-set>
          <qti-simple-match-set>
            <qti-simple-associable-choice identifier="T1" match-max="${targetMax}">T1</qti-simple-associable-choice>
            <qti-simple-associable-choice identifier="T2" match-max="${targetMax}">T2</qti-simple-associable-choice>
          </qti-simple-match-set>
        </qti-match-interaction>
      </qti-item-body>
    </qti-assessment-item>
  `;

  it('rejects a source past its match-max', () => {
    expect(violatedConstraints(matchItem('1', '0'), ['S1 T1', 'S1 T2'])).toEqual(['match-max']);
  });

  it('rejects a target past its match-max', () => {
    expect(violatedConstraints(matchItem('0', '1'), ['S1 T1', 'S2 T1'])).toEqual(['match-max']);
  });

  it('accepts unlimited uses when match-max is 0', () => {
    expect(violatedConstraints(matchItem('0', '0'), ['S1 T1', 'S1 T2', 'S2 T1', 'S2 T2'])).toEqual([]);
  });
});

/**
 * Each pair must pair a source with a target of the interaction ("The choices
 * represent the source of the pairing and gaps the targets", QTI 3 Information
 * Model, GapMatchInteraction; match pairs a first-set choice with a second-set
 * one), and match-group, when a side declares one, must name the other side
 */
describe('validateGapMatchInteractions and validateMatchInteractions pairings', () => {
  describe('gap match', () => {
    const gapItem = (choiceTag: string, { choiceGroups = ['', ''], gapGroups = ['', ''] } = {}) => `
      <qti-assessment-item xmlns="${NS}">
        ${declare('multiple')}
        <qti-item-body>
          <qti-gap-match-interaction response-identifier="RESPONSE" max-associations="0">
            <${choiceTag} identifier="A" match-max="0" ${choiceGroups[0]}>A</${choiceTag}>
            <${choiceTag} identifier="B" match-max="0" ${choiceGroups[1]}>B</${choiceTag}>
            <p>x <qti-gap identifier="G1" ${gapGroups[0]}/> y <qti-gap identifier="G2" ${gapGroups[1]}/></p>
          </qti-gap-match-interaction>
        </qti-item-body>
      </qti-assessment-item>
    `;

    for (const choiceTag of ['qti-gap-text', 'qti-gap-img']) {
      describe(choiceTag, () => {
        const choiceGrouped = gapItem(choiceTag, { choiceGroups: ['match-group="G1"', 'match-group="G2"'] });

        it('accepts a pair the choice\'s match-group allows and rejects one it excludes', () => {
          expect(violatedConstraints(choiceGrouped, ['A G1', 'B G2'])).toEqual([]);
          expect(violatedConstraints(choiceGrouped, ['A G2'])).toEqual(['match-group']);
        });

        it('rejects a choice the gap\'s match-group excludes', () => {
          const gapGrouped = gapItem(choiceTag, { gapGroups: ['match-group="A"', ''] });
          expect(violatedConstraints(gapGrouped, ['A G1', 'B G2'])).toEqual([]);
          expect(violatedConstraints(gapGrouped, ['B G1'])).toEqual(['match-group']);
        });
      });
    }

    it('rejects an unknown choice, an unknown gap and a reversed pair', () => {
      const item = gapItem('qti-gap-text');
      expect(violatedConstraints(item, ['C G1'])).toEqual(['pairing']);
      expect(violatedConstraints(item, ['A G3'])).toEqual(['pairing']);
      expect(violatedConstraints(item, ['G1 A'])).toEqual(['pairing']);
    });

    it('accepts an allowed pair padded with whitespace', () => {
      expect(violatedConstraints(gapItem('qti-gap-text'), [' A  G1 '])).toEqual([]);
    });

    // XML whitespace doesn't include no-break space, so "A\u00a0G1" is one token
    it('rejects a pair separated by a no-break space', () => {
      expect(violatedConstraints(gapItem('qti-gap-text'), ['A\u00a0G1'])).toEqual(['pairing']);
    });

    it('rejects a value with no gap, quoting it without trailing space', () => {
      try {
        validateSubmission({ RESPONSE: ['A'] }, parseItem(gapItem('qti-gap-text')));
        expect.unreachable();
      } catch (e) {
        expect((e as ResponseValidationError).errors).toEqual([{
          responseIdentifier: 'RESPONSE',
          constraint: 'pairing',
          message: '"A" doesn\'t pair a choice with a target of the interaction',
        }]);
      }
    });

    it('rejects a value with extra tokens, quoting it', () => {
      try {
        validateSubmission({ RESPONSE: ['A G1 junk'] }, parseItem(gapItem('qti-gap-text')));
        expect.unreachable();
      } catch (e) {
        expect((e as ResponseValidationError).errors).toEqual([{
          responseIdentifier: 'RESPONSE',
          constraint: 'pairing',
          message: '"A G1 junk" doesn\'t pair a choice with a target of the interaction',
        }]);
      }
    });

    it('names the choice and the gap in its messages', () => {
      const item = gapItem('qti-gap-text', { choiceGroups: ['match-group="G1"', ''] });
      try {
        validateSubmission({ RESPONSE: ['A G2', 'C G1'] }, parseItem(item));
        expect.unreachable();
      } catch (e) {
        expect((e as ResponseValidationError).errors.map((error) => error.message)).toEqual([
          'Choice A can\'t be paired with Gap G2',
          '"C G1" doesn\'t pair a choice with a gap of the interaction',
        ]);
      }
    });
  });

  describe('match', () => {
    const matchItem = ({ sourceGroups = ['', ''], targetGroups = ['', ''] } = {}) => `
      <qti-assessment-item xmlns="${NS}">
        ${declare('multiple')}
        <qti-item-body>
          <qti-match-interaction response-identifier="RESPONSE" max-associations="0">
            <qti-simple-match-set>
              <qti-simple-associable-choice identifier="S1" match-max="0" ${sourceGroups[0]}>S1</qti-simple-associable-choice>
              <qti-simple-associable-choice identifier="S2" match-max="0" ${sourceGroups[1]}>S2</qti-simple-associable-choice>
            </qti-simple-match-set>
            <qti-simple-match-set>
              <qti-simple-associable-choice identifier="T1" match-max="0" ${targetGroups[0]}>T1</qti-simple-associable-choice>
              <qti-simple-associable-choice identifier="T2" match-max="0" ${targetGroups[1]}>T2</qti-simple-associable-choice>
            </qti-simple-match-set>
          </qti-match-interaction>
        </qti-item-body>
      </qti-assessment-item>
    `;

    it('accepts a pair both match-groups allow and rejects one either side excludes', () => {
      const item = matchItem({
        sourceGroups: ['match-group="T1"', 'match-group="T1 T2"'],
        targetGroups: ['match-group="S1 S2"', 'match-group="S1"'],
      });
      expect(violatedConstraints(item, ['S1 T1', 'S2 T1'])).toEqual([]);
      // S1's match-group excludes T2
      expect(violatedConstraints(item, ['S1 T2'])).toEqual(['match-group']);
      // T2's match-group excludes S2
      expect(violatedConstraints(item, ['S2 T2'])).toEqual(['match-group']);
    });

    // A match target with match-max 0 takes the pair twice, so only match-group is broken
    it('reports a duplicated excluded pair every time', () => {
      const item = matchItem({ sourceGroups: ['match-group="T1"', ''] });
      expect(violatedConstraints(item, ['S1 T2', 'S1 T2'])).toEqual(['match-group', 'match-group']);
    });

    it('rejects a reversed pair and a pair within one set', () => {
      expect(violatedConstraints(matchItem(), ['T1 S1'])).toEqual(['pairing']);
      expect(violatedConstraints(matchItem(), ['S1 S2'])).toEqual(['pairing']);
    });

    it('rejects a value with extra tokens, quoting it', () => {
      try {
        validateSubmission({ RESPONSE: ['S1 T1 junk'] }, parseItem(matchItem()));
        expect.unreachable();
      } catch (e) {
        expect((e as ResponseValidationError).errors).toEqual([{
          responseIdentifier: 'RESPONSE',
          constraint: 'pairing',
          message: '"S1 T1 junk" doesn\'t pair a choice with a target of the interaction',
        }]);
      }
    });

    it('names the choice and the target in its messages', () => {
      const item = matchItem({ sourceGroups: ['match-group="T1"', ''] });
      try {
        validateSubmission({ RESPONSE: ['S1 T2', 'S1 S2'] }, parseItem(item));
        expect.unreachable();
      } catch (e) {
        expect((e as ResponseValidationError).errors.map((error) => error.message)).toEqual([
          'Choice S1 can\'t be paired with Target T2',
          '"S1 S2" doesn\'t pair a choice with a target of the interaction',
        ]);
      }
    });
  });
});

/**
 * max-choices and max-associations default to 1 when missing; only 0 means no
 * limit (QTI 3 Information Model, ChoiceInteraction, HotTextInteraction,
 * HotspotInteraction, MatchInteraction and GapMatchInteraction)
 */
describe('a missing max-choices or max-associations defaults to 1', () => {
  const cases = [
    { name: 'choice', make: makeItem, attribute: 'max-choices', one: ['A'], two: ['A', 'B'] },
    { name: 'hottext', make: makeHottextItem, attribute: 'max-choices', one: ['A'], two: ['A', 'B'] },
    { name: 'hotspot', make: makeHotspotItem, attribute: 'max-choices', one: ['A'], two: ['A', 'B'] },
    { name: 'gap match', make: makeGapMatchItem, attribute: 'max-associations', one: ['G1 gap1'], two: ['G1 gap1', 'G2 gap2'] },
    {
      name: 'match',
      make: (attrs: string) => makeMatchItem(attrs).replace(/match-max="1"/g, 'match-max="0"'),
      attribute: 'max-associations',
      one: ['S1 T1'],
      two: ['S1 T1', 'S1 T1'],
    },
  ];

  for (const { name, make, attribute, one, two } of cases) {
    describe(name, () => {
      it(`accepts one value and rejects two without ${attribute}`, () => {
        expect(violatedConstraints(make(''), one)).toEqual([]);
        expect(violatedConstraints(make(''), two)).toEqual([attribute]);
      });

      it(`accepts any number when ${attribute} is 0`, () => {
        expect(violatedConstraints(make(`${attribute}="0"`), two)).toEqual([]);
      });

      it(`treats a non-numeric or negative ${attribute} as the default`, () => {
        expect(violatedConstraints(make(`${attribute}="abc"`), two)).toEqual([attribute]);
        expect(violatedConstraints(make(`${attribute}="-1"`), two)).toEqual([attribute]);
        expect(violatedConstraints(make(`${attribute}="-1"`), one)).toEqual([]);
      });
    });
  }
});

/**
 * Empty strings and empty containers are NULL (QTI 3 Information Model
 * §2.2.2), so a blank answer is validated as no answer
 */
describe('blank responses count as unanswered', () => {
  function violations(doc: Document, response: unknown): ResponseValidationError['errors'] {
    try {
      validateSubmission({ RESPONSE: response as null }, doc);
    } catch (e) {
      return (e as ResponseValidationError).errors;
    }
    return [];
  }

  it('rejects an empty string for a required single choice, the same as null', () => {
    const doc = parseItem(makeItem('min-choices="1" max-choices="1"'));
    const blank = violations(doc, '');
    expect(blank).toEqual(violations(doc, null));
    expect(blank).toEqual([
      { responseIdentifier: 'RESPONSE', constraint: 'min-choices', message: 'Expected at least 1 choice(s), got 0' },
    ]);
  });

  it('counts only the real choices of a multiple response', () => {
    const doc = parseItem(makeItem('min-choices="3" max-choices="2"'));
    expect(violations(doc, ['A', '', 'B'])).toEqual([
      { responseIdentifier: 'RESPONSE', constraint: 'min-choices', message: 'Expected at least 3 choice(s), got 2' },
    ]);
  });

  it('counts only the real associations of a gap match response', () => {
    const doc = parseItem(makeGapMatchItem('max-associations="1"'));
    expect(violations(doc, ['G1 gap1', ''])).toEqual([]);
  });

  it('checks a blank text entry against its pattern-mask the same as null', () => {
    const doc = parseItem(makeTextEntryItem('pattern-mask="\\d{3}"'));
    expect(violations(doc, '')).toEqual(violations(doc, null));
    expect(violations(doc, '')).toHaveLength(1);
  });

  it('checks a blank extended text against its constraints the same as null', () => {
    const doc = parseItem(makeExtendedTextItem('min-strings="1" data-min-characters="5"'));
    expect(violations(doc, '')).toEqual(violations(doc, null));
    expect(violations(doc, '')).toHaveLength(2);
  });
});

describe('response type', () => {
  const declared = (cardinality: string) =>
    parseItem(`<qti-assessment-item xmlns="${NS}">${declare(cardinality)}<qti-item-body/></qti-assessment-item>`);

  function errors(doc: Document, submission: Record<string, unknown>): string[] {
    try {
      readSubmission(submission as ResponseData, doc, initializeState(doc));
    } catch (e) {
      if (!(e instanceof ResponseValidationError)) throw e;
      return e.errors.map(({ responseIdentifier, message }) => `${responseIdentifier}: ${message}`);
    }
    return [];
  }

  it('gives the values in plain form', () => {
    const doc = declared('multiple');
    expect(readSubmission({ RESPONSE: { list: { identifier: ['A', 'B'] } } }, doc, initializeState(doc)))
      .toEqual({ RESPONSE: ['A', 'B'] });
  });

  it.each(['SCORE', 'OTHER'])('rejects %s, a key that names no declared response', (key) => {
    const expected = [`${key}: names no declared response`];
    expect(errors(declared('single'), { RESPONSE: { base: { identifier: 'A' } }, [key]: { base: { float: 1 } } })).toEqual(expected);
    expect(errors(declared('single'), { [key]: { base: null } })).toEqual(expected);
  });

  it('names each response that does not have its declared type', () => {
    expect(errors(declared('single'), { RESPONSE: { base: { string: 'A' } }, OTHER: { base: null } })).toEqual([
      'RESPONSE: expected a value of base type identifier, as {"identifier": ...}',
      'OTHER: names no declared response',
    ]);
    expect(errors(declared('multiple'), { RESPONSE: { base: { identifier: 'A' } } })).toEqual([
      'RESPONSE: expected a value of multiple cardinality, as {"list": ...}',
    ]);
  });

  it.each([['a plain value', 'A'], ['a plain null', null], ['no value', undefined]])('rejects %s', (_, value) => {
    expect(errors(declared('single'), { RESPONSE: value })).toHaveLength(1);
  });

  it('treats a response without a cardinality as single', () => {
    const doc = parseItem(`<qti-assessment-item xmlns="${NS}"><qti-response-declaration identifier="RESPONSE" base-type="identifier"/></qti-assessment-item>`);
    expect(errors(doc, { RESPONSE: { base: { identifier: 'A' } } })).toEqual([]);
    expect(errors(doc, { RESPONSE: { list: { identifier: ['A'] } } })).toHaveLength(1);
  });

  it('doesn\'t check a value of the wrong type against its interaction\'s constraints', () => {
    const doc = parseItem(makeExtendedTextItem('min-strings="2" pattern-mask="\\d+"', 'multiple'));
    expect(errors(doc, { RESPONSE: { base: { string: 'ab' } } })).toHaveLength(1);
  });
});

describe('a numeric response', () => {
  const MASK = '[0-9]\\.[0-9]{2}';
  const check = (interaction: string, typed: unknown, baseType = 'float', cardinality = 'single') => {
    const doc = parseItem(`<qti-assessment-item xmlns="${NS}">
      <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="${baseType}"/>
      <qti-item-body>${interaction}</qti-item-body>
    </qti-assessment-item>`);
    return () => readSubmission({ RESPONSE: typed } as ResponseData, doc, initializeState(doc));
  };
  const textEntry = `<p><qti-text-entry-interaction response-identifier="RESPONSE" pattern-mask="${MASK}"/></p>`;
  const extendedText = `<qti-extended-text-interaction response-identifier="RESPONSE" min-strings="1" data-min-characters="4" data-max-characters="2" pattern-mask="${MASK}"/>`;
  const both = [['text entry', textEntry], ['extended text', extendedText]];

  // The mask applies to the text the learner entered, which the number is
  // written as, so 1.50 and 1.5 differ
  it.each(both)('is checked against its text in %s', (_, interaction) => {
    expect(check(interaction, { base: { float: '1.50' } })()).toEqual({ RESPONSE: 1.5 });
    expect(check(interaction, { base: { float: '1.5' } })).toThrow(/does not match pattern/);
    expect(check(interaction, { base: { float: '1.500' } })).toThrow(/does not match pattern/);
  });

  // A JSON number has no text, so its canonical lexical text is checked
  it.each(both)('is checked against its canonical text when it is a JSON number in %s', (_, interaction) => {
    expect(check(interaction, { base: { float: 1.5 } })).toThrow(/does not match pattern/);
    expect(check(interaction, { base: { float: 1.25 } })).not.toThrow();
  });

  it.each(both)('has to be a number as well as match the mask in %s', (_, interaction) => {
    expect(check(interaction, { base: { float: 'one' } })).toThrow(/isn't a valid float/);
    expect(check(interaction, { base: { integer: '1.50' } })).toThrow(ResponseValidationError);
    expect(check(interaction, { base: { float: ' 1.50' } })).toThrow(/isn't a valid float/);
  });

  it.each(both)('is checked in each member of a list in %s', (_, interaction) => {
    const list = (...texts: unknown[]) => check(interaction, { list: { float: texts } }, 'float', 'multiple');
    expect(list('1.50', '2.25', 3.5)).toThrow(/does not match pattern/);
    expect(list('1.50', '2.25')).not.toThrow();
    expect(list('1.50', '2.2')).toThrow(/does not match pattern/);
  });

  it('is checked as an integer against its text', () => {
    const interaction = '<p><qti-text-entry-interaction response-identifier="RESPONSE" pattern-mask="[0-9]{1,4}"/></p>';
    expect(check(interaction, { base: { integer: '150' } }, 'integer')).not.toThrow();
    expect(check(interaction, { base: { integer: '-5' } }, 'integer')).toThrow(/does not match pattern/);
    expect(check(interaction, { base: { integer: -5 } }, 'integer')).toThrow(/does not match pattern/);
    expect(check(interaction, { base: { integer: '150.0' } }, 'integer')).toThrow(/isn't a valid integer/);
  });

  it('keeps the character limits of extended text off numbers', () => {
    const interaction = '<qti-extended-text-interaction response-identifier="RESPONSE" data-min-characters="9" data-max-characters="2"/>';
    expect(check(interaction, { base: { float: '1.50' } })).not.toThrow();
  });

  it.each(both)('still has to be given in %s', (_, interaction) => {
    expect(check(interaction, { base: null })).toThrow(ResponseValidationError);
  });
});

describe('extended text with a multiple response', () => {
  const constraints = (attrs: string, response: string[]): string[] => {
    try {
      validateSubmission({ RESPONSE: response }, parseItem(makeExtendedTextItem(attrs, 'multiple')));
    } catch (e) {
      if (!(e instanceof ResponseValidationError)) throw e;
      return e.errors.map((error) => error.constraint);
    }
    return [];
  };

  it('checks each string against pattern-mask', () => {
    expect(constraints('pattern-mask="\\d+"', ['12', '34'])).toEqual([]);
    expect(constraints('pattern-mask="\\d+"', ['12', 'ab'])).toEqual(['pattern-mask']);
  });

  it('counts the non-empty strings for min-strings', () => {
    expect(constraints('min-strings="2"', ['hello'])).toEqual(['min-strings']);
    expect(constraints('min-strings="2"', ['hello', ' '])).toEqual(['min-strings']);
    expect(constraints('min-strings="2"', ['hello', 'world'])).toEqual([]);
  });

  it('checks the length of each string', () => {
    expect(constraints('data-max-characters="3"', ['abc', 'def'])).toEqual([]);
    expect(constraints('data-max-characters="3"', ['abc', 'four'])).toEqual(['data-max-characters']);
    expect(constraints('data-min-characters="3"', ['abc', 'd'])).toEqual(['data-min-characters']);
  });
});
