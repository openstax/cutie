import { byIdentifier } from '../utils/dom.js';
import { isBaseType, type VariableType } from '../utils/typedValue.js';

const DECLARATIONS = ['qti-response-declaration', 'qti-outcome-declaration', 'qti-template-declaration'];

/**
 * The built-in variables core keeps, "which are declared implicitly and must
 * not be declared" (QTI 3 Information Model §2.2.2): numAttempts "is a single
 * integer" (§2.2.2.2) and completionStatus "a single identifier" (§2.2.2.3)
 */
const BUILT_IN_TYPES = new Map<string, VariableType>([
  ['numAttempts', { cardinality: 'single', baseType: 'integer' }],
  ['completionStatus', { cardinality: 'single', baseType: 'identifier' }],
]);

/**
 * The declaration of a variable, of any kind; undefined for a variable the
 * item doesn't declare, such as a built-in one
 */
export function declarationOf(itemDoc: Document, identifier: string): Element | undefined {
  const declarations = DECLARATIONS.flatMap((name) => Array.from(itemDoc.getElementsByTagName(name)));
  return byIdentifier(declarations, identifier)[0];
}

/**
 * The type of a variable, from its declaration. Throws for one whose
 * declaration gives no QTI base type, and for one that isn't declared or built in:
 * "All variables must be declared except for the built-in session variables"
 * (QTI 3 Information Model §2.2.2).
 */
export function getVariableType(itemDoc: Document, identifier: string): VariableType {
  const declaration = declarationOf(itemDoc, identifier);
  if (declaration) {
    const cardinality = declaration.getAttribute('cardinality') || 'single';
    const baseType = declaration.getAttribute('base-type');
    if (cardinality !== 'record' && !isBaseType(baseType)) {
      const problem = baseType ? `the base-type "${baseType}", which isn't a QTI base type` : 'no base-type';
      throw new Error(`The declaration of the variable "${identifier}" has ${problem}`);
    }
    return { cardinality, baseType };
  }

  const builtIn = BUILT_IN_TYPES.get(identifier);
  if (!builtIn) throw new Error(`The item doesn't declare the variable "${identifier}"`);
  return builtIn;
}
