import { getChildElements } from './dom.js';
import { parseValue } from './typeParser.js';

/**
 * Creates a value container (e.g. qti-default-value, qti-correct-response)
 * holding one qti-value per value: one for single cardinality, one per member
 * for multiple or ordered.
 */
export function createValueContainer(doc: Document, tagName: string, value: unknown): Element {
  const container = doc.createElement(tagName);
  const values = Array.isArray(value) ? value : [value];

  for (const val of values) {
    const valueElement = doc.createElement('qti-value');
    valueElement.textContent = String(val);
    container.appendChild(valueElement);
  }

  return container;
}

/**
 * Reads a declaration's value container (e.g. qti-default-value,
 * qti-correct-response) using the declaration's cardinality and base-type:
 * one value for single, an array for multiple or ordered, and for record an
 * object keyed by each qti-value's field-identifier, parsed with its own
 * base-type (QTI 3 Information Model §5.41, §7.46). Returns undefined when
 * the declaration has no such container.
 */
export function readValueContainer(declaration: Element, containerTag: string): unknown | undefined {
  const container = childrenNamed(declaration, containerTag)[0];
  if (!container) return undefined;

  const cardinality = declaration.getAttribute('cardinality') || 'single';
  const baseType = declaration.getAttribute('base-type');
  const valueElements = childrenNamed(container, 'qti-value');

  switch (cardinality) {
    case 'single':
      return valueElements[0] && baseType ? parseValue(valueElements[0].textContent || '', baseType) : undefined;
    case 'multiple':
    case 'ordered':
      return baseType ? valueElements.map((element) => parseValue(element.textContent || '', baseType)) : [];
    case 'record': {
      const record: Record<string, unknown> = {};
      for (const element of valueElements) {
        const fieldIdentifier = element.getAttribute('field-identifier');
        const fieldBaseType = element.getAttribute('base-type');
        if (fieldIdentifier && fieldBaseType) {
          record[fieldIdentifier] = parseValue(element.textContent || '', fieldBaseType);
        }
      }
      return record;
    }
    default:
      return undefined;
  }
}

function childrenNamed(element: Element, localName: string): Element[] {
  return [...getChildElements(element)].filter((child) => child.localName === localName);
}
