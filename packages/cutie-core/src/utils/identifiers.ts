import { trimXmlWhitespace, xmlTokens } from './typeParser.js';

/**
 * Attributes of qti-* elements typed IdentifierDType (xs:NCName),
 * UniqueIdentifierDType (xs:ID) or UniqueIdentifierRefDType (xs:IDREF) in the
 * QTI 3 ASI XSD; all collapse whitespace. Leaves out `class`
 * (qti-custom-operator), which qti-* elements also use as an HTML class list.
 * `id` (xs:ID on several qti-* elements) is left as written: it's an HTML id,
 * which core never compares.
 */
const IDENTIFIER_ATTRIBUTES = [
  'identifier',
  'response-identifier',
  'outcome-identifier',
  'template-identifier',
  'field-identifier',
  'string-identifier',
  'variable-identifier-ref',
  'variable-identifier',
  'weight-identifier',
  'section-identifier',
  'source-identifier',
  'target-identifier',
  'target',
];

/** Attributes of qti-* elements typed as an xs:list of IdentifierListDType */
const IDENTIFIER_LIST_ATTRIBUTES = ['match-group', 'category', 'include-category', 'exclude-category'];

/**
 * Attributes on any element (docks are usually HTML) that reference an
 * identifier: data-stimulus-idref (Implementation Guide §3.7.7)
 */
const IDENTIFIER_REFERENCE_ATTRIBUTES = ['data-stimulus-idref'];

/**
 * Puts the identifier attributes of an element and its descendants in canonical
 * form (see the lists above), so they can be compared as strings: identifiers
 * without XML whitespace padding, and lists of them joined by single spaces.
 */
export function normalizeIdentifierAttributes(root: Element): void {
  for (const element of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    if (element.localName.startsWith('qti-')) {
      rewriteAttributes(element, IDENTIFIER_ATTRIBUTES, trimXmlWhitespace);
      rewriteAttributes(element, IDENTIFIER_LIST_ATTRIBUTES, (value) => xmlTokens(value).join(' '));
    }
    rewriteAttributes(element, IDENTIFIER_REFERENCE_ATTRIBUTES, trimXmlWhitespace);
  }
}

function rewriteAttributes(element: Element, names: string[], toCanonical: (value: string) => string): void {
  for (const name of names) {
    // xmldom's getAttribute gives "" for a missing attribute
    if (!element.hasAttribute(name)) continue;
    const value = element.getAttribute(name) ?? '';
    const canonical = toCanonical(value);
    if (canonical !== value) element.setAttribute(name, canonical);
  }
}
