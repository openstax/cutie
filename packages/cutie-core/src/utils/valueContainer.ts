import { childElementsNamed } from './dom.js';
import { formatFloatLexical, parseValue } from './typeParser.js';

/**
 * Creates a value container (e.g. qti-default-value, qti-correct-response)
 * holding one qti-value per value: one for single cardinality, one per member
 * for multiple or ordered. Numbers are written in XSD lexical form, so
 * readValueContainer reads them back.
 */
export function createValueContainer(doc: Document, tagName: string, value: unknown): Element {
  const container = doc.createElement(tagName);
  const values = Array.isArray(value) ? value : [value];

  for (const val of values) {
    const valueElement = doc.createElement('qti-value');
    valueElement.textContent = typeof val === 'number' ? formatFloatLexical(val) : String(val);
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
  const container = childElementsNamed(declaration, containerTag)[0];
  if (!container) return undefined;

  const cardinality = declaration.getAttribute('cardinality') || 'single';
  const baseType = declaration.getAttribute('base-type');
  const valueElements = childElementsNamed(container, 'qti-value');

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
