/**
 * Container cardinality of expressions
 *
 * Multiple and ordered containers are both arrays at run time, so which one an
 * expression gives comes from its markup and the item's declarations.
 */

import { byIdentifier } from '../../utils/dom.js';
import { operandElements } from './operands.js';

const DECLARATIONS = ['qti-response-declaration', 'qti-outcome-declaration', 'qti-template-declaration'];

/**
 * The declaration of a variable, of any kind; undefined for a variable the
 * item doesn't declare, such as a built-in one
 */
function declarationOf(itemDoc: Document, identifier: string): Element | undefined {
  const declarations = DECLARATIONS.flatMap((name) => Array.from(itemDoc.getElementsByTagName(name)));
  return byIdentifier(declarations, identifier)[0];
}

/**
 * Whether a sub-expression gives a multiple or an ordered container, from its
 * markup and the item's declarations; undefined when it can't tell
 */
export function expressionCardinality(element: Element, itemDoc: Document): 'multiple' | 'ordered' | undefined {
  switch (element.localName) {
    case 'qti-multiple':
      return 'multiple';
    case 'qti-ordered':
    case 'qti-repeat': // always gives an ordered container (QTI 3 Information Model §2.11.3.42)
      return 'ordered';
    case 'qti-delete': // gives a container like its second operand
      return expressionCardinality(operandElements(element, 2)[1], itemDoc);
    case 'qti-variable':
    case 'qti-correct': { // has its declared cardinality
      const cardinality = declarationOf(itemDoc, element.getAttribute('identifier') ?? '')?.getAttribute('cardinality');
      return cardinality === 'multiple' || cardinality === 'ordered' ? cardinality : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * The container cardinality two sub-expressions share: undefined when neither
 * can be told, and the known one's when only one can
 *
 * Operators that compare containers require both of the same cardinality
 * (QTI 3 Information Model §2.11.3.17 contains, §2.11.3.28 match), so a known
 * mismatch throws.
 */
export function operandsCardinality(
  element: Element,
  operands: Element[],
  itemDoc: Document
): 'multiple' | 'ordered' | undefined {
  const [first, second] = operands.map((operand) => expressionCardinality(operand, itemDoc));
  if (first && second && first !== second) {
    throw new Error(`<${element.localName}> requires sub-expressions of the same cardinality, got ${first} and ${second}`);
  }
  return first ?? second;
}
