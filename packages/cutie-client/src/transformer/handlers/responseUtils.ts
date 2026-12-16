/**
 * Utility functions for working with QTI response declarations
 */

/** Value containers a response declaration can hold, each wrapping qti-value children */
type DeclarationValueContainer = 'qti-default-value' | 'qti-correct-response';

function getResponseDeclaration(doc: Document | null, responseIdentifier: string): Element | null {
  return doc?.querySelector(`qti-response-declaration[identifier="${responseIdentifier}"]`) ?? null;
}

/** Whether a response of this cardinality holds a list of values */
function isContainer(cardinality: string): boolean {
  return cardinality === 'multiple' || cardinality === 'ordered';
}

/**
 * Reads the values held by one value container (qti-default-value or
 * qti-correct-response) of a response declaration.
 *
 * @param doc - The document containing the response declaration
 * @param responseIdentifier - The identifier of the response declaration
 * @param containerTag - Which value container to read
 * @returns Single value string, array of strings for multiple/ordered cardinality,
 *   or null if the declaration or container is absent or holds no values
 */
function getDeclarationValue(
  doc: Document | null,
  responseIdentifier: string,
  containerTag: DeclarationValueContainer
): string | string[] | null {
  const valueContainer = getResponseDeclaration(doc, responseIdentifier)?.querySelector(containerTag);
  if (!valueContainer) return null;

  const valueElements = valueContainer.querySelectorAll('qti-value');
  if (valueElements.length === 0) return null;

  const values = Array.from(valueElements).map((el) => el.textContent ?? '');

  return isContainer(getResponseCardinality(doc, responseIdentifier)) ? values : values[0] ?? null;
}

/**
 * Extracts default value(s) from a response declaration.
 * Looks for qti-default-value > qti-value elements and returns the values.
 *
 * @param doc - The document containing the response declaration
 * @param responseIdentifier - The identifier of the response declaration
 * @returns Single value string, array of strings for multiple cardinality, or null if no default
 */
export function getDefaultValue(
  doc: Document | null,
  responseIdentifier: string
): string | string[] | null {
  return getDeclarationValue(doc, responseIdentifier, 'qti-default-value');
}

/**
 * Extracts the correct response from a response declaration.
 * cutie-core only includes qti-correct-response in the template once an
 * attempt is finished and the delivery options allow showing it.
 *
 * @param doc - The document containing the response declaration
 * @param responseIdentifier - The identifier of the response declaration
 * @returns Single value string, array of strings for multiple cardinality, or null if absent
 */
export function getCorrectResponse(
  doc: Document | null,
  responseIdentifier: string
): string | string[] | null {
  return getDeclarationValue(doc, responseIdentifier, 'qti-correct-response');
}

/**
 * Reads the cardinality of a response declaration, defaulting to 'single' when
 * the declaration or its attribute is absent, as cutie-core does.
 */
export function getResponseCardinality(doc: Document | null, responseIdentifier: string): string {
  return getResponseDeclaration(doc, responseIdentifier)?.getAttribute('cardinality') || 'single';
}

/**
 * Shapes an interaction's values as its response declaration holds them, for
 * submission: null for no values, the array for multiple or ordered
 * cardinality, otherwise the one value. Several values for a single response,
 * which only an invalid item allows, stay an array, so cutie-core rejects them
 * rather than the client dropping a selection.
 */
export function toDeclaredShape(
  doc: Document | null,
  responseIdentifier: string,
  values: string[]
): string | string[] | null {
  if (values.length === 0) return null;
  if (isContainer(getResponseCardinality(doc, responseIdentifier))) return values;
  return values.length === 1 ? values[0]! : values;
}

/**
 * Normalizes a declaration value to an array of values (empty when null).
 */
export function toValueList(value: string | string[] | null): string[] {
  if (value === null) return [];
  return Array.isArray(value) ? value : [value];
}
