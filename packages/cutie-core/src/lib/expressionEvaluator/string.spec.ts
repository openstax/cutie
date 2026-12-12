import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { evaluateExpression, type SubEvaluate } from './index.js';

const QTI_NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const subEvaluate: SubEvaluate = (element, itemDoc, variables) =>
  evaluateExpression(element, itemDoc, variables, subEvaluate);

/** Evaluates a qti-substring of two string base values */
function substring(first: string, second: string, caseSensitive: 'true' | 'false'): unknown {
  const doc = new DOMParser().parseFromString(
    `<qti-assessment-item xmlns="${QTI_NS}">
      <qti-substring case-sensitive="${caseSensitive}">
        <qti-base-value base-type="string">${first}</qti-base-value>
        <qti-base-value base-type="string">${second}</qti-base-value>
      </qti-substring>
    </qti-assessment-item>`,
    'text/xml'
  );
  const element = doc.documentElement.getElementsByTagName('qti-substring')[0];
  return subEvaluate(element, doc, {});
}

// QTI 3 Information Model §2.11.3.46: true if the first expression is a
// substring of the second
describe('qti-substring', () => {
  test('is true when the first expression is in the second', () => {
    expect(substring('king', 'the wicked king', 'true')).toBe(true);
  });

  test('is false when only the second expression is in the first', () => {
    expect(substring('the wicked king', 'king', 'true')).toBe(false);
  });

  // The spec's own case-sensitive examples (§5.139.1)
  test('case-sensitive="true" matches case exactly', () => {
    expect(substring('Hell', 'Shell', 'true')).toBe(false);
    expect(substring('hell', 'Shell', 'true')).toBe(true);
  });

  test('case-sensitive="false" ignores case in both expressions', () => {
    expect(substring('Hell', 'Shell', 'false')).toBe(true);
    expect(substring('king', 'The KING', 'false')).toBe(true);
    expect(substring('Shell', 'Hell', 'false')).toBe(false);
  });
});
