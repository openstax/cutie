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
    case 'qti-correct': { // has its response declaration's cardinality, as in qti-match
      const cardinality = declarationOf(itemDoc, element.getAttribute('identifier') ?? '')?.getAttribute('cardinality');
      return cardinality === 'multiple' || cardinality === 'ordered' ? cardinality : undefined;
    }
    default:
      return undefined;
  }
}
