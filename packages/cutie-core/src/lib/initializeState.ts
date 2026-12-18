import { DeliveryOptions } from '../types.js';
import { getChildElements, getFirstChildElement, identifiersOf } from '../utils/dom.js';
import { initialOutcomeValue, readValueContainer } from '../utils/valueContainer.js';
import { resolveDeliveryOptions } from './deliveryOptions.js';
import {
  conditionHolds,
  evaluateExpression as evaluateExpressionShared,
  type SubEvaluate,
} from './expressionEvaluator/index.js';
import { shuffledOrder, shuffleOrderKey } from './interactionHelpers/shuffleGroups.js';
import { interactionsIn } from './interactions/index.js';
import { resolveMaxTries } from './maxTries.js';
import type { RuntimeState } from './runtimeState.js';
import { extractStandardOutcomes } from './scoreUtils.js';
import { checkVisibilityAttributes } from './visibility.js';

/**
 * Initializes the attempt state by processing template declarations and
 * template processing rules from a QTI assessment item.
 *
 * This function:
 * 1. Checks the attributes that decide what is shown (see checkVisibilityAttributes)
 * 2. Starts template variables at their declared defaults
 * 3. Executes qti-template-processing rules to set initial values (randomization, etc.),
 *    restarting from the declared defaults whenever a qti-template-constraint
 *    fails. When iterations run out, the declared defaults are used and
 *    processing continues after the constraint.
 * 4. Initializes outcome variables to their default values, and the
 *    built-in numAttempts to 0
 * 5. Creates the initial RuntimeState with all variables, and the tries the
 *    delivery options allow
 *
 * Template processing only runs once at the beginning of an attempt.
 * Template variables remain constant throughout the attempt.
 *
 * @param itemDoc - Parsed QTI assessment item XML document
 * @param options - Resolved delivery options the attempt begins under
 * @returns Initial attempt state with template and outcome variables
 * @throws When the item has an invalid `show-hide`, or feedback missing a required attribute
 */
export function initializeState(
  itemDoc: Document,
  options: Required<DeliveryOptions> = resolveDeliveryOptions()
): RuntimeState {
  checkVisibilityAttributes(itemDoc.documentElement);

  // Each run starts afresh, so nothing a run that failed its constraint set
  // carries over
  const { variables, results } = runTemplateProcessing(itemDoc);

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
 * The most times template processing runs: the first run plus its restarts.
 * The spec assumes implementations allow 100 iterations (QTI 3 Information
 * Model §5.150), so items behave the same here as on other engines.
 */
const MAX_TEMPLATE_ITERATIONS = 100;

/**
 * One run of template processing: the variables and results it sets, and
 * whether it is the final run, which may not restart.
 */
interface TemplateRun {
  itemDoc: Document;
  finalRun: boolean;
  variables: Record<string, unknown>;
  results: TemplateResults;
}

/** The result of a run: completed, or restarted by a failed constraint */
type RunResult = { kind: 'completed'; run: TemplateRun } | { kind: 'restart' };

function freshTemplateRun(itemDoc: Document, finalRun: boolean): TemplateRun {
  return {
    itemDoc,
    finalRun,
    variables: initialVariables(itemDoc),
    results: { correctResponses: {}, defaultValues: {} },
  };
}

/**
 * Resets a run to a fresh run's state (declared defaults, no correct responses
 * or default values set), keeping its place in processing. Executors read
 * run.variables and run.results through the run, so none holds a stale copy.
 */
function resetToDeclaredDefaults(run: TemplateRun): void {
  Object.assign(run, freshTemplateRun(run.itemDoc, run.finalRun));
}

/**
 * Runs template processing, restarting it each time a constraint fails, up to
 * MAX_TEMPLATE_ITERATIONS runs. The final run never restarts, so this ends.
 */
function runTemplateProcessing(itemDoc: Document): TemplateRun {
  for (let i = 1; ; i++) {
    const result = executeTemplateProcessing(itemDoc, i === MAX_TEMPLATE_ITERATIONS);
    if (result.kind === 'completed') return result.run;
  }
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
 * Initialize outcome variables with their initial values (see
 * initialOutcomeValue). Those without one stay NULL.
 */
function initializeOutcomeVariables(itemDoc: Document, variables: Record<string, unknown>): void {
  const outcomeDeclarations = itemDoc.getElementsByTagName('qti-outcome-declaration');

  for (let i = 0; i < outcomeDeclarations.length; i++) {
    const declaration = outcomeDeclarations[i];
    const identifier = declaration.getAttribute('identifier');
    if (!identifier) continue;

    const value = initialOutcomeValue(declaration);
    if (value !== undefined) variables[identifier] = value;
  }
}

/**
 * Initialize template variables with their declared default values. Those
 * without one stay NULL.
 */
function initializeTemplateVariables(itemDoc: Document, variables: Record<string, unknown>): void {
  const templateDeclarations = itemDoc.getElementsByTagName('qti-template-declaration');

  for (let i = 0; i < templateDeclarations.length; i++) {
    const declaration = templateDeclarations[i];
    const identifier = declaration.getAttribute('identifier');
    if (!identifier) continue;

    const defaultValue = declaredDefault(declaration);
    if (defaultValue !== undefined) variables[identifier] = defaultValue;
  }
}

/** A declaration's qti-default-value, or undefined if it has none */
function declaredDefault(declaration: Element): unknown | undefined {
  return readValueContainer(declaration, 'qti-default-value');
}

/**
 * The variables before template processing: outcome and template defaults,
 * and the built-in numAttempts at 0
 */
function initialVariables(itemDoc: Document): Record<string, unknown> {
  const variables: Record<string, unknown> = {};
  initializeOutcomeVariables(itemDoc, variables);
  initializeTemplateVariables(itemDoc, variables);
  variables.numAttempts = 0;
  return variables;
}

/**
 * Execute template processing rules in a fresh run
 */
function executeTemplateProcessing(itemDoc: Document, finalRun: boolean): RunResult {
  const run = freshTemplateRun(itemDoc, finalRun);
  const templateProcessing = itemDoc.getElementsByTagName('qti-template-processing')[0];

  if (!templateProcessing) {
    return { kind: 'completed', run }; // No template processing to execute
  }

  try {
    // Execute each child rule in order
    for (const child of getChildElements(templateProcessing)) {
      executeTemplateRule(child, run);
    }
  } catch (error) {
    if (error instanceof ExitTemplateError) return { kind: 'completed', run };
    if (error instanceof ConstraintViolationError) return { kind: 'restart' };
    throw error;
  }
  return { kind: 'completed', run };
}

/**
 * The variables template processing can set, or set the correct response or
 * default of, in the rules executeTemplateRule runs
 */
export function templateProcessingTargets(itemDoc: Document): string[] {
  return ['qti-set-template-value', 'qti-set-correct-response', 'qti-set-default-value'].flatMap((tagName) =>
    identifiersOf(Array.from(itemDoc.getElementsByTagName(tagName)))
  );
}

/**
 * Execute a single template rule
 */
function executeTemplateRule(rule: Element, run: TemplateRun): void {
  const localName = rule.localName;

  switch (localName) {
    case 'qti-set-template-value':
      executeSetTemplateValue(rule, run);
      break;
    case 'qti-template-condition':
      executeTemplateCondition(rule, run);
      break;
    case 'qti-template-constraint':
      executeTemplateConstraint(rule, run);
      break;
    case 'qti-exit-template':
      throw new ExitTemplateError();
    case 'qti-set-correct-response':
      executeSetCorrectResponse(rule, run);
      break;
    case 'qti-set-default-value':
      executeSetDefaultValue(rule, run);
      break;
  }
}

/**
 * Execute qti-set-template-value rule
 */
function executeSetTemplateValue(rule: Element, run: TemplateRun): void {
  const identifier = rule.getAttribute('identifier');
  if (!identifier) return;

  // Evaluate the expression (first child element)
  const child = getFirstChildElement(rule);
  if (!child) {
    throw new Error('Expected child element in <qti-set-template-value>');
  }
  run.variables[identifier] = evaluateExpression(child, run.itemDoc, run.variables);
}

/**
 * Execute qti-template-condition rule
 */
function executeTemplateCondition(rule: Element, run: TemplateRun): void {
  // Find template-if, template-else-if, and template-else elements
  for (const child of getChildElements(rule)) {
    const localName = child.localName;

    if (localName === 'qti-template-if') {
      if (evaluateTemplateIf(child, run)) {
        return;
      }
    } else if (localName === 'qti-template-else-if') {
      if (evaluateTemplateIf(child, run)) {
        return;
      }
    } else if (localName === 'qti-template-else') {
      executeTemplateBlock(child, run);
      return;
    }
  }
}

/**
 * Evaluate a template-if or template-else-if block
 * Returns true if the condition was true and the block was executed
 */
function evaluateTemplateIf(element: Element, run: TemplateRun): boolean {
  // First child is the condition expression
  // Remaining children are the rules to execute
  let conditionResult = false;
  let conditionEvaluated = false;

  for (const child of getChildElements(element)) {
    if (!conditionEvaluated) {
      // This is the condition expression
      conditionResult = conditionHolds(evaluateExpression(child, run.itemDoc, run.variables), element.localName);
      conditionEvaluated = true;
    } else {
      // These are the rules to execute if condition is true
      if (conditionResult) {
        executeTemplateRule(child, run);
      }
    }
  }

  return conditionResult;
}

/**
 * Execute all rules in a template block (used for template-else)
 */
function executeTemplateBlock(element: Element, run: TemplateRun): void {
  for (const child of getChildElements(element)) {
    executeTemplateRule(child, run);
  }
}

/**
 * Execute qti-template-constraint rule. A failed constraint restarts template
 * processing, except on the final run.
 */
function executeTemplateConstraint(rule: Element, run: TemplateRun): void {
  // Evaluate the constraint expression (first child element)
  const child = getFirstChildElement(rule);
  if (!child) {
    throw new Error('Expected child element in <qti-template-constraint>');
  }
  // A NULL constraint counts as false
  if (conditionHolds(evaluateExpression(child, run.itemDoc, run.variables), rule.localName)) return;

  if (!run.finalRun) throw new ConstraintViolationError();

  // Out of iterations: the declared defaults are used and processing continues
  // after the constraint (§5.150). Correct responses and defaults this run set
  // are dropped too, since the spec doesn't say whether to keep them.
  resetToDeclaredDefaults(run);
}

/**
 * Execute qti-set-correct-response rule
 */
function executeSetCorrectResponse(rule: Element, run: TemplateRun): void {
  const identifier = rule.getAttribute('identifier');
  if (!identifier) return;

  const child = getFirstChildElement(rule);
  if (!child) {
    throw new Error('Expected child element in <qti-set-correct-response>');
  }
  run.results.correctResponses[identifier] = evaluateExpression(child, run.itemDoc, run.variables);
}

/**
 * Execute qti-set-default-value rule
 */
function executeSetDefaultValue(rule: Element, run: TemplateRun): void {
  const identifier = rule.getAttribute('identifier');
  if (!identifier) return;

  // The variable starts from its default; the default itself is kept for resets
  const child = getFirstChildElement(rule);
  if (!child) {
    throw new Error('Expected child element in <qti-set-default-value>');
  }
  const value = evaluateExpression(child, run.itemDoc, run.variables);
  run.variables[identifier] = value;
  run.results.defaultValues[identifier] = value;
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
