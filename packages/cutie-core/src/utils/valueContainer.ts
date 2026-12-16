import { childElementsNamed } from './dom.js';
import { isNullValue } from './nullValue.js';
import { canonicalValue, formatValue, parseValue } from './typeParser.js';
import type { RecordField } from './typedValue.js';

/**
 * Creates a value container (e.g. qti-default-value, qti-correct-response)
 * holding one qti-value per value: one for single cardinality, one per member
 * for multiple or ordered. Numbers are written in XSD lexical form and NULL as
 * empty text, so readValueContainer reads them back.
 */
export function createValueContainer(doc: Document, tagName: string, value: unknown): Element {
  const container = doc.createElement(tagName);
  const values = Array.isArray(value) ? value : [value];

  for (const val of values) {
    const valueElement = doc.createElement('qti-value');
    valueElement.textContent = isNullValue(val) ? '' : formatValue(val);
    container.appendChild(valueElement);
  }

  return container;
}

/**
 * Rewrites the text of a declaration's value container in place, in canonical
 * form (see canonicalValue), as everything else the client compares it with is.
 * The base-type of each qti-value is the one readValueContainer reads it with.
 * Types canonicalValue leaves alone stay as written: reading and rewriting
 * would trim strings, turn 1.50 into 1.5 and break records.
 */
export function normalizeValueContainer(declaration: Element, containerTag: string): void {
  const container = childElementsNamed(declaration, containerTag)[0];
  if (!container) return;

  const isRecord = declaration.getAttribute('cardinality') === 'record';
  const declaredBaseType = declaration.getAttribute('base-type');
  for (const value of childElementsNamed(container, 'qti-value')) {
    const baseType = isRecord ? value.getAttribute('base-type') : declaredBaseType;
    if (baseType) value.textContent = canonicalValue(value.textContent ?? '', baseType);
  }
}

/**
 * Reads a declaration's value container (e.g. qti-default-value,
 * qti-correct-response) using the declaration's cardinality and base-type:
 * one value for single, an array for multiple or ordered, and for record an
 * object of fields keyed by each qti-value's field-identifier, parsed with its
 * own base-type (QTI 3 Information Model §5.41, §7.46) and keeping it, since
 * nothing else declares a field's type. Returns undefined when
 * the declaration has no such container, or no base-type.
 */
export function readValueContainer(
  declaration: Element,
  containerTag: string
): unknown | undefined {
  const container = childElementsNamed(declaration, containerTag)[0];
  if (!container) return undefined;

  const cardinality = declaration.getAttribute('cardinality') || 'single';
  const baseType = declaration.getAttribute('base-type');
  const valueElements = childElementsNamed(container, 'qti-value');

  const parse = (element: Element, type: string) => parseValue(element.textContent || '', type, element);

  switch (cardinality) {
    case 'single':
      return valueElements[0] && baseType ? parse(valueElements[0], baseType) : undefined;
    case 'multiple':
    case 'ordered':
      // A container holds no NULL members
      return baseType
        ? valueElements.map((element) => parse(element, baseType)).filter((member) => !isNullValue(member))
        : [];
    case 'record': {
      const record: Record<string, RecordField | null> = {};
      for (const element of valueElements) {
        const fieldIdentifier = element.getAttribute('field-identifier');
        const fieldBaseType = element.getAttribute('base-type');
        if (fieldIdentifier && fieldBaseType) {
          const value = parse(element, fieldBaseType);
          record[fieldIdentifier] = isNullValue(value) ? null : { baseType: fieldBaseType, value };
        }
      }
      return record;
    }
    default:
      return undefined;
  }
}

/**
 * An outcome variable's value before any processing: its qti-default-value
 * (see readValueContainer), else 0 for a single integer or float outcome,
 * else undefined (NULL) (QTI 3 Information Model §2.2.2.3)
 */
export function initialOutcomeValue(declaration: Element): unknown | undefined {
  const defaultValue = readValueContainer(declaration, 'qti-default-value');
  if (defaultValue !== undefined) return defaultValue;

  const cardinality = declaration.getAttribute('cardinality') || 'single';
  const baseType = declaration.getAttribute('base-type');
  return cardinality === 'single' && (baseType === 'integer' || baseType === 'float') ? 0 : undefined;
}
