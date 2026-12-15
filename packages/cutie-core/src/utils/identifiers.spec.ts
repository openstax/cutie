import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { normalizeIdentifierAttributes } from './identifiers.js';

/** A normalized element, the child of a root so descendants are covered */
function normalized(tagName: string, attributes: Record<string, string>): Element {
  const doc = new DOMParser().parseFromString('<qti-item-body/>', 'text/xml');
  const element = doc.createElementNS(null, tagName);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  doc.documentElement.appendChild(element);
  normalizeIdentifierAttributes(doc.documentElement);
  return element;
}

describe('normalizeIdentifierAttributes', () => {
  it.each([
    'identifier',
    'response-identifier',
    'outcome-identifier',
    'template-identifier',
    'field-identifier',
  ])('trims %s', (name) => {
    expect(normalized('qti-x', { [name]: '\t\r\n A \n' }).getAttribute(name)).toBe('A');
  });

  it('normalizes the root itself', () => {
    const root = new DOMParser().parseFromString('<qti-x identifier=" A "/>', 'text/xml').documentElement;
    normalizeIdentifierAttributes(root);
    expect(root.getAttribute('identifier')).toBe('A');
  });

  it.each(['match-group', 'category'])('joins the identifiers in %s with single spaces', (name) => {
    expect(normalized('qti-x', { [name]: '  A \t B\n ' }).getAttribute(name)).toBe('A B');
  });

  it('trims data-stimulus-idref on an HTML element', () => {
    expect(normalized('div', { 'data-stimulus-idref': ' S ' }).getAttribute('data-stimulus-idref')).toBe('S');
  });

  it.each(['class', 'id', 'n', 'title', 'data-other'])('leaves %s as written', (name) => {
    expect(normalized('qti-x', { [name]: ' 2 ' }).getAttribute(name)).toBe(' 2 ');
  });

  it('leaves identifier on an HTML element as written', () => {
    expect(normalized('span', { identifier: ' A ' }).getAttribute('identifier')).toBe(' A ');
  });

  it('keeps a no-break space, which is not XML whitespace', () => {
    expect(normalized('qti-x', { identifier: '\u00a0A\u00a0' }).getAttribute('identifier')).toBe('\u00a0A\u00a0');
  });

  it('adds no attribute that is absent', () => {
    expect(normalized('qti-x', { title: 't' }).attributes).toHaveLength(1);
  });
});
