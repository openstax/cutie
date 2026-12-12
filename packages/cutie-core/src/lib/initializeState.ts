import { AttemptState, DeliveryOptions } from '../types.js';
import { getChildElements, getFirstChildElement } from '../utils/dom.js';
import { parseValue } from '../utils/typeParser.js';
import { resolveDeliveryOptions } from './deliveryOptions.js';
import {
  conditionHolds,
  evaluateExpression as evaluateExpressionShared,
  type SubEvaluate,
} from './expressionEvaluator/index.js';
import { shuffledOrder, shuffleOrderKey } from './interactionHelpers/shuffleGroups.js';
import { interactionsIn } from './interactions/index.js';
import { resolveMaxTries } from './maxTries.js';
import { extractStandardOutcomes } from './scoreUtils.js';

/**
 * Initializes the attempt state by processing template declarations and
 * template processing rules from a QTI assessment item.
 *
 * This function:
 * 1. Parses qti-template-declaration elements to identify template variables
 * 2. Executes qti-template-processing rules to set initial values (randomization, etc.)
 * 3. Initializes outcome variables to their default values, and the
 *    built-in numAttempts to 0
 * 4. Creates the initial AttemptState with all variables, and the tries the
 *    delivery options allow
 *
 * Template processing only runs once at the beginning of an attempt.
 * Template variables remain constant throughout the attempt.
 *
 * @param itemDoc - Parsed QTI assessment item XML document
 * @param options - Resolved delivery options the attempt begins under
 * @returns Initial attempt state with template and outcome variables
 */
export function initializeState(
  itemDoc: Document,
  options: Required<DeliveryOptions> = resolveDeliveryOptions()
): AttemptState {
  const MAX_CONSTRAINT_RETRIES = 1000; // Prevent infinite loops

  // Execute template processing with constraint retry logic. Each run starts
  // afresh, so nothing a run that failed its constraint set carries over.
  let variables = initialVariables(itemDoc);
  let results: TemplateResults = { correctResponses: {}, defaultValues: {} };
  let retryCount = 0;
  while (retryCount < MAX_CONSTRAINT_RETRIES) {
    try {
      executeTemplateProcessing(itemDoc, variables, results);
      break; // Success, exit retry loop
    } catch (error) {
      if (error instanceof ConstraintViolationError) {
        retryCount++;
        variables = initialVariables(itemDoc);
        results = { correctResponses: {}, defaultValues: {} };
      } else {
        throw error;
      }
    }
  }

  const score = extractStandardOutcomes(variables, itemDoc);

  // Generate shuffle orders for interactions that are shuffled
  const shuffleOrders = initializeShuffleOrders(itemDoc, options.shuffleOverride);
  const triesAllowed = resolveMaxTries(itemDoc, options.maxTries, variables);

  return {
    variables,
    completionStatus: 'not_attempted',
    score,
    options,
    triesAllowed,
    triesUsed: 0,
    triesRemaining: triesAllowed,
    ...(shuffleOrders && { shuffleOrders }),
    ...(Object.keys(results.correctResponses).length > 0 && { correctResponses: results.correctResponses }),
    ...(Object.keys(results.defaultValues).length > 0 && { defaultValues: results.defaultValues }),
  };
}

/**
 * The correct responses and default values template processing sets, which
 * belong to the attempt's state rather than its variables (see
 * AttemptState.correctResponses and AttemptState.defaultValues).
 */
interface TemplateResults {
  correctResponses: Record<string, unknown>;
  defaultValues: Record<string, unknown>;
}

/**
 * Custom error thrown when a template constraint is violated
 */
class ConstraintViolationError extends Error {
  constructor() {
    super('Template constraint violated');
    this.name = 'ConstraintViolationError';
  }
}

/**
 * Custom error thrown when exit-template is encountered
 */
class ExitTemplateError extends Error {
  constructor() {
    super('Exit template');
    this.name = 'ExitTemplateError';
  }
}

/**
 * Resets outcome variables to their default values, for a fresh try: the
 * declared ones, or those template processing set (see AttemptState.defaultValues).
 */
export function resetOutcomeVariables(
  itemDoc: Document,
  variables: Record<string, unknown>,
  defaultValues: Record<string, unknown> = {}
): void {
  const outcomeDeclarations = itemDoc.getElementsByTagName('qti-outcome-declaration');
  const outcomeIdentifiers: string[] = [];

  for (let i = 0; i < outcomeDeclarations.length; i++) {
    const identifier = outcomeDeclarations[i].getAttribute('identifier');
    if (identifier) {
      outcomeIdentifiers.push(identifier);
      delete variables[identifier];
    }
  }

  initializeOutcomeVariables(itemDoc, variables);

  for (const identifier of outcomeIdentifiers) {
    if (identifier in defaultValues) variables[identifier] = defaultValues[identifier];
  }
}

/**
 * Initialize outcome variables with their default values. Numeric outcomes
 * without one start at 0, others stay NULL (QTI 3 Information Model §2.2.2.3).
 */
function initializeOutcomeVariables(itemDoc: Document, variables: Record<string, unknown>): void {
  const outcomeDeclarations = itemDoc.getElementsByTagName('qti-outcome-declaration');

  for (let i = 0; i < outcomeDeclarations.length; i++) {
    const declaration = outcomeDeclarations[i];
    const identifier = declaration.getAttribute('identifier');
    if (!identifier) continue;

    const defaultValueElement = declaration.getElementsByTagName('qti-default-value')[0];
    const cardinality = declaration.getAttribute('cardinality') || 'single';
    const baseType = declaration.getAttribute('base-type');

    if (!defaultValueElement) {
      if (cardinality === 'single' && (baseType === 'integer' || baseType === 'float')) {
        variables[identifier] = 0;
      }
    } else {
      if (cardinality === 'single') {
        const valueElement = defaultValueElement.getElementsByTagName('qti-value')[0];
        if (valueElement && baseType) {
          variables[identifier] = parseValue(valueElement.textContent || '', baseType);
        }
      } else if (cardinality === 'multiple' || cardinality === 'ordered') {
        const valueElements = defaultValueElement.getElementsByTagName('qti-value');
        const values: unknown[] = [];
        for (let j = 0; j < valueElements.length; j++) {
          if (baseType) {
            values.push(parseValue(valueElements[j].textContent || '', baseType));
          }
        }
        variables[identifier] = values;
      } else if (cardinality === 'record') {
        const fieldElements = defaultValueElement.getElementsByTagName('qti-field-value');
        const record: Record<string, unknown> = {};
        for (let j = 0; j < fieldElements.length; j++) {
          const fieldIdentifier = fieldElements[j].getAttribute('field-identifier');
          const valueElement = fieldElements[j].getElementsByTagName('qti-value')[0];
          if (fieldIdentifier && valueElement) {
            const fieldBaseType = fieldElements[j].getAttribute('base-type');
            if (fieldBaseType) {
              record[fieldIdentifier] = parseValue(valueElement.textContent || '', fieldBaseType);
            }
          }
        }
        variables[identifier] = record;
      }
    }
  }
}

/**
 * The variables before template processing: outcome defaults, and the
 * built-in numAttempts at 0
 */
function initialVariables(itemDoc: Document): Record<string, unknown> {
  const variables: Record<string, unknown> = {};
  initializeOutcomeVariables(itemDoc, variables);
  variables.numAttempts = 0;
  return variables;
}

/**
 * Execute template processing rules
 */
function executeTemplateProcessing(
  itemDoc: Document,
  variables: Record<string, unknown>,
  results: TemplateResults
): void {
  const templateProcessing = itemDoc.getElementsByTagName('qti-template-processing')[0];

  if (!templateProcessing) {
    return; // No template processing to execute
  }

  try {
    // Execute each child rule in order
    for (const child of getChildElements(templateProcessing)) {
      executeTemplateRule(child, itemDoc, variables, results);
    }
  } catch (error) {
    if (error instanceof ExitTemplateError) {
      // Normal exit, just return
      return;
    }
    throw error;
  }
}

/**
 * Execute a single template rule
 */
function executeTemplateRule(
  rule: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  results: TemplateResults
): void {
  const localName = rule.localName;

  switch (localName) {
    case 'qti-set-template-value':
      executeSetTemplateValue(rule, itemDoc, variables);
      break;
    case 'qti-template-condition':
      executeTemplateCondition(rule, itemDoc, variables, results);
      break;
    case 'qti-template-constraint':
      executeTemplateConstraint(rule, itemDoc, variables);
      break;
    case 'qti-exit-template':
      throw new ExitTemplateError();
    case 'qti-set-correct-response':
      executeSetCorrectResponse(rule, itemDoc, variables, results);
      break;
    case 'qti-set-default-value':
      executeSetDefaultValue(rule, itemDoc, variables, results);
      break;
  }
}

/**
 * Execute qti-set-template-value rule
 */
function executeSetTemplateValue(rule: Element, itemDoc: Document, variables: Record<string, unknown>): void {
  const identifier = rule.getAttribute('identifier');
  if (!identifier) return;

  // Evaluate the expression (first child element)
  const child = getFirstChildElement(rule);
  if (!child) {
    throw new Error('Expected child element in <qti-set-template-value>');
  }
  const value = evaluateExpression(child, itemDoc, variables);
  variables[identifier] = value;
}

/**
 * Execute qti-template-condition rule
 */
function executeTemplateCondition(
  rule: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  results: TemplateResults
): void {
  // Find template-if, template-else-if, and template-else elements
  for (const child of getChildElements(rule)) {
    const localName = child.localName;

    if (localName === 'qti-template-if') {
      if (evaluateTemplateIf(child, itemDoc, variables, results)) {
        return;
      }
    } else if (localName === 'qti-template-else-if') {
      if (evaluateTemplateIf(child, itemDoc, variables, results)) {
        return;
      }
    } else if (localName === 'qti-template-else') {
      executeTemplateBlock(child, itemDoc, variables, results);
      return;
    }
  }
}

/**
 * Evaluate a template-if or template-else-if block
 * Returns true if the condition was true and the block was executed
 */
function evaluateTemplateIf(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  results: TemplateResults
): boolean {
  // First child is the condition expression
  // Remaining children are the rules to execute
  let conditionResult = false;
  let conditionEvaluated = false;

  for (const child of getChildElements(element)) {
    if (!conditionEvaluated) {
      // This is the condition expression
      conditionResult = conditionHolds(evaluateExpression(child, itemDoc, variables), element.localName);
      conditionEvaluated = true;
    } else {
      // These are the rules to execute if condition is true
      if (conditionResult) {
        executeTemplateRule(child, itemDoc, variables, results);
      }
    }
  }

  return conditionResult;
}

/**
 * Execute all rules in a template block (used for template-else)
 */
function executeTemplateBlock(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  results: TemplateResults
): void {
  for (const child of getChildElements(element)) {
    executeTemplateRule(child, itemDoc, variables, results);
  }
}

/**
 * Execute qti-template-constraint rule
 */
function executeTemplateConstraint(rule: Element, itemDoc: Document, variables: Record<string, unknown>): void {
  // Evaluate the constraint expression (first child element)
  const child = getFirstChildElement(rule);
  if (!child) {
    throw new Error('Expected child element in <qti-template-constraint>');
  }
  // A NULL constraint counts as false, so it is retried like a false one
  if (!conditionHolds(evaluateExpression(child, itemDoc, variables), rule.localName)) {
    throw new ConstraintViolationError();
  }
}

/**
 * Execute qti-set-correct-response rule
 */
function executeSetCorrectResponse(
  rule: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  results: TemplateResults
): void {
  const identifier = rule.getAttribute('identifier');
  if (!identifier) return;

  const child = getFirstChildElement(rule);
  if (!child) {
    throw new Error('Expected child element in <qti-set-correct-response>');
  }
  results.correctResponses[identifier] = evaluateExpression(child, itemDoc, variables);
}

/**
 * Execute qti-set-default-value rule
 */
function executeSetDefaultValue(
  rule: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  results: TemplateResults
): void {
  const identifier = rule.getAttribute('identifier');
  if (!identifier) return;

  // The variable starts from its default; the default itself is kept for resets
  const child = getFirstChildElement(rule);
  if (!child) {
    throw new Error('Expected child element in <qti-set-default-value>');
  }
  const value = evaluateExpression(child, itemDoc, variables);
  variables[identifier] = value;
  results.defaultValues[identifier] = value;
}

/**
 * Evaluate an expression and return its value
 */
function evaluateExpression(element: Element, itemDoc: Document, variables: Record<string, unknown>): unknown {
  const subEvaluate: SubEvaluate = (el: Element, doc: Document, vars: Record<string, unknown>) =>
    evaluateExpression(el, doc, vars);

  return evaluateExpressionShared(element, itemDoc, variables, subEvaluate);
}

type ShuffleOverride = Required<DeliveryOptions>['shuffleOverride'];

/**
 * Whether an interaction's choices are shuffled, given its shuffle attribute
 * and the attempt's shuffle override.
 */
function shouldShuffle(interaction: Element, shuffleOverride: ShuffleOverride): boolean {
  switch (shuffleOverride) {
    case 'never':
      return false;
    case 'shuffle':
      return interaction.getAttribute('shuffle') !== 'false';
    case 'none':
      return interaction.getAttribute('shuffle') === 'true';
  }
}

/**
 * Initialize shuffle orders for interactions that are shuffled (see shouldShuffle),
 * one for each of their shuffle groups.
 * Returns a record mapping response identifiers (with each group's key) to ordered
 * arrays of choice identifiers, or undefined if no shuffled interactions are found.
 */
function initializeShuffleOrders(
  itemDoc: Document,
  shuffleOverride: ShuffleOverride
): Record<string, string[]> | undefined {
  const shuffleOrders: Record<string, string[]> = {};

  for (const { interaction, hooks, responseIdentifier } of interactionsIn(itemDoc)) {
    if (!hooks.shuffleGroups || !shouldShuffle(interaction, shuffleOverride)) continue;

    for (const group of hooks.shuffleGroups(interaction)) {
      const order = shuffledOrder(group.choices);
      if (order) shuffleOrders[shuffleOrderKey(responseIdentifier, group)] = order;
    }
  }

  // Return undefined if no shuffle orders were generated
  return Object.keys(shuffleOrders).length > 0 ? shuffleOrders : undefined;
}
