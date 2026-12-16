/* spell-checker: ignore inlines MATHML */
import { AttemptState, FeedbackIdentity, ProcessingOptions } from '../types.js';
import { copyAttributes } from '../utils/dom.js';
import { isNullValue } from '../utils/nullValue.js';
import { canonicalValue, formatValue } from '../utils/typeParser.js';
import { createValueContainer } from '../utils/valueContainer.js';
import {
  finishContent,
  PREVIEW_ATTRIBUTE,
  removeReservedMarkup,
  RETRY_MESSAGE_ATTRIBUTE,
  VERDICT_ATTRIBUTE,
} from './content.js';
import { canEvaluate } from './deliveryOptions.js';
import { ResponseEvaluation } from './evaluateResponses.js';
import { reorderInPlace, shuffleOrderKey } from './interactionHelpers/shuffleGroups.js';
import { interactionsIn } from './interactions/index.js';
import { markKeyAnswers } from './keyAnswer.js';
import { markKeyGrades } from './keyGrade.js';
import { getCorrectResponse } from './responseDeclarations.js';
import { inlineDockedStimuli } from './stimulus.js';
import { evaluateTry } from './tries.js';
import { getFeedbackElements, processFeedbackVisibility, processTemplateConditionals } from './visibility.js';

/**
 * Renders a sanitized QTI template for client consumption.
 *
 * Builds the sanitized document (see buildTemplateDocument), finishes it
 * for the client (see serializeTemplate), and serializes it to XML.
 *
 * This runs after both initializeState and processResponse to generate
 * the template that the client will render.
 *
 * @param itemDoc - Parsed QTI assessment item XML document
 * @param state - Current attempt state with variable values
 * @param options - Optional processing options (e.g., asset resolver)
 * @returns Promise resolving to sanitized QTI XML string safe for client rendering
 */
export async function renderTemplate(
  itemDoc: Document,
  state: AttemptState,
  options?: ProcessingOptions
): Promise<string> {
  return serializeTemplate(buildTemplateDocument(itemDoc, state), options);
}

/**
 * Builds the sanitized template document for an attempt state.
 *
 * This function:
 * 1. Substitutes variable values into the item body: printed variables, and
 *    math-variable template variables into MathML
 * 2. Applies conditional visibility rules based on current state, replacing
 *    each template block or inline shown with its content
 * 3. Shows/hides feedback elements based on outcome variables, and removes
 *    feedback the attempt withholds (see AttemptState.withheldFeedback)
 * 4. Strips sensitive content that should not be exposed to the client:
 *    - qti-template-declaration elements
 *    - qti-template-processing rules
 *    - qti-response-processing rules
 *    - qti-correct-response, qti-mapping from response declarations
 *    - Response declarations not used in the filtered body
 *    - Hidden feedback that shouldn't be visible yet
 * 5. Injects current response values as qti-default-value elements
 * 6. Once the attempt can be evaluated, adds the evaluation its delivery options allow
 *    (see applyEvaluation); at the start of a fresh try, the last try's verdict
 *    with the retry message (see applyRetryVerdict)
 *
 * The result depends only on the item and the state, so rendering the same
 * state again produces the same document.
 *
 * @param itemDoc - Parsed QTI assessment item XML document
 * @param state - Current attempt state with variable values
 * @returns A sanitized copy of the item document
 */
export function buildTemplateDocument(itemDoc: Document, state: AttemptState): Document {
  // Clone the document to avoid mutating the original
  const clonedDoc = itemDoc.cloneNode(true) as Document;
  const root = clonedDoc.documentElement;

  // Step 1: Remove sensitive content that shouldn't be exposed to the client,
  // and any authored copy of the markup only core may add
  removeSensitiveElements(root);
  removeReservedMarkup(root);

  // Step 2: Substitute template variables into qti-printed-variable elements
  substituteVariables(root, state.variables);

  // Step 3: Process conditional template elements (blocks, inlines, choices),
  // leaving the content of those shown in place of them
  processTemplateConditionals(root, state.variables);
  unwrapTemplateContent(root);

  // Step 3.5: Apply shuffle orders to reorder interaction choices
  if (state.shuffleOrders) {
    applyShuffleOrders(root, state.shuffleOrders);
  }

  // Step 4: Process feedback visibility based on outcome variables
  processFeedbackVisibility(root, state.variables);

  // Step 4.5: Remove feedback the attempt withholds from the learner
  if (state.withheldFeedback) {
    removeWithheldFeedback(root, state.withheldFeedback);
  }

  // Step 5: Substitute math variables in MathML expressions
  substituteMathVariables(root, mathVariableValues(itemDoc, state.variables));

  // Step 6: Sanitize response declarations (after body is filtered)
  sanitizeResponseDeclarations(root, state.variables);

  // Step 6.5: Add the evaluation the attempt's delivery options allow
  if (canEvaluate(state)) {
    applyEvaluation(root, itemDoc, state);
  } else if (state.retryVerdict && state.variables.numAttempts === 0) {
    applyRetryVerdict(root, state, state.retryVerdict);
  }

  // Step 7: Clean up empty text nodes and normalize whitespace
  normalizeWhitespace(root);

  return clonedDoc;
}

/**
 * Builds the template document for a preview of the item (see renderPreview):
 * the item as an attempt at it begins, with the correct response of each
 * interaction, for an instructor or author rather than a learner.
 *
 * Unlike an attempt's template:
 * - choices keep their authored order (the state is initialized without shuffling)
 * - each response declaration with a correct response gets a qti-correct-response,
 *   with no verdict, as nothing has been submitted
 * - a printed outcome variable reads as a placeholder naming it (`[SCORE]`):
 *   outcomes only take their values from response processing
 * - with `allFeedback`, every feedback element is kept whatever its condition,
 *   rather than the feedback the initial outcomes show, and modal feedback
 *   becomes block feedback (see modalFeedbackToBlocks)
 * - the item body has a data-cutie-preview attribute, so clients can show the
 *   interactions to an instructor rather than as a learner's empty response
 *
 * @param itemDoc - Parsed QTI assessment item XML document, instantiated for state
 * @param state - A newly initialized attempt state
 * @param allFeedback - Whether to keep every feedback element
 * @returns A sanitized copy of the item document
 */
export function buildPreviewDocument(itemDoc: Document, state: AttemptState, allFeedback: boolean): Document {
  const clonedDoc = itemDoc.cloneNode(true) as Document;
  const root = clonedDoc.documentElement;
  const printedVariables = withOutcomePlaceholders(itemDoc, state.variables);

  removeSensitiveElements(root);
  removeReservedMarkup(root);
  substituteVariables(root, printedVariables);
  processTemplateConditionals(root, state.variables);
  unwrapTemplateContent(root);

  if (allFeedback) {
    modalFeedbackToBlocks(root);
  } else {
    processFeedbackVisibility(root, state.variables);
  }

  substituteMathVariables(root, mathVariableValues(itemDoc, state.variables));
  sanitizeResponseDeclarations(root, state.variables);
  addCorrectResponses(root, itemDoc);
  markPreview(root);
  normalizeWhitespace(root);

  return clonedDoc;
}

/**
 * Replaces each qti-modal-feedback with a qti-feedback-block, with the same
 * attributes and content, at the end of the item body: where clients show modal
 * feedback after the item, but in place, as a preview shows every feedback
 * element at once rather than one dialog after another.
 */
function modalFeedbackToBlocks(root: Element): void {
  const itemBody = root.getElementsByTagName('qti-item-body')[0];
  if (!itemBody) return;

  for (const modal of Array.from(root.getElementsByTagName('qti-modal-feedback'))) {
    const block = root.ownerDocument.createElementNS(modal.namespaceURI, 'qti-feedback-block');
    copyAttributes(modal, block);
    while (modal.firstChild) {
      block.appendChild(modal.firstChild);
    }
    modal.parentNode?.removeChild(modal);
    itemBody.appendChild(block);
  }
}

/**
 * The variables with each declared outcome's value replaced by a placeholder
 * naming it, for printing in a preview
 */
function withOutcomePlaceholders(
  itemDoc: Document,
  variables: Record<string, unknown>
): Record<string, unknown> {
  const result = { ...variables };
  for (const declaration of Array.from(itemDoc.getElementsByTagName('qti-outcome-declaration'))) {
    const identifier = declaration.getAttribute('identifier');
    if (identifier) result[identifier] = `[${identifier}]`;
  }
  return result;
}

/**
 * Finishes a built template document for the client: inlines the stimuli its
 * body docks (see inlineDockedStimuli), resolves asset URLs if a resolver is
 * provided, each with the document it appears in, then serializes it to an XML
 * string. Mutates the document.
 */
export async function serializeTemplate(
  doc: Document,
  options?: ProcessingOptions
): Promise<string> {
  const baseOf = await inlineDockedStimuli(doc.documentElement, options?.resolveStimuli);
  return finishContent(doc, options, baseOf);
}

/**
 * The feedback elements visible in a built template document, in document order.
 */
export function collectVisibleFeedback(root: Element): FeedbackIdentity[] {
  return getFeedbackElements(root).map(getFeedbackIdentity);
}

/**
 * A string key for a feedback identity, for set comparisons.
 */
export function feedbackKey(feedback: FeedbackIdentity): string {
  return `${feedback.tagName}|${feedback.outcomeIdentifier}|${feedback.identifier}`;
}

function getFeedbackIdentity(element: Element): FeedbackIdentity {
  return {
    tagName: element.tagName,
    outcomeIdentifier: element.getAttribute('outcome-identifier') ?? '',
    identifier: element.getAttribute('identifier') ?? '',
  };
}

/**
 * Removes every feedback element matching one of the withheld identities.
 */
function removeWithheldFeedback(root: Element, withheld: FeedbackIdentity[]): void {
  const withheldKeys = new Set(withheld.map(feedbackKey));

  for (const element of getFeedbackElements(root)) {
    if (withheldKeys.has(feedbackKey(getFeedbackIdentity(element)))) {
      element.parentNode?.removeChild(element);
    }
  }
}

/**
 * Adds the evaluation allowed by the attempt's showEvaluation option to the
 * template of an attempt that can be evaluated (see canEvaluate):
 *
 * - `'correctness'`: a data-cutie-evaluation attribute ("correct", "incorrect" or
 *   "partial") on the item body, judging the attempt as a whole (see evaluateTry)
 * - `'correctResponse'`: the verdict, plus a qti-correct-response holding this
 *   attempt's correct value in each response declaration that has one, and
 *   data-cutie-key-match, data-cutie-key-partial and data-cutie-key-mismatch
 *   grades (see markKeyGrades) and data-cutie-key-answer marks (see
 *   markKeyAnswers)
 *
 * The verdict judges the item, never a single interaction: response processing
 * can combine responses, so a response judged on its own can mislead.
 * Nothing else about how responses are judged (mapped values, the correct
 * response under `'correctness'`) reaches the template.
 */
function applyEvaluation(root: Element, itemDoc: Document, state: AttemptState): void {
  const { showEvaluation } = state.options;
  if (showEvaluation === 'none') return;

  markItemVerdict(root, evaluateTry(itemDoc, state));

  if (showEvaluation === 'correctResponse') {
    addCorrectResponses(root, itemDoc);
    markKeyGrades(root, itemDoc, state.variables);
    markKeyAnswers(root, itemDoc, state.variables);
  }
}

/**
 * Adds a qti-correct-response, holding the attempt's correct value, to each
 * response declaration left in the template that has one
 */
function addCorrectResponses(root: Element, itemDoc: Document): void {
  for (const declaration of Array.from(root.getElementsByTagName('qti-response-declaration'))) {
    const identifier = declaration.getAttribute('identifier');
    if (!identifier) continue;

    const correctValue = getCorrectResponse(itemDoc, identifier);
    if (correctValue !== null) {
      declaration.appendChild(
        createValueContainer(declaration.ownerDocument, 'qti-correct-response', correctValue)
      );
    }
  }
}

/**
 * Shows the verdict of the try that fell short at the start of the fresh try
 * that follows it (before its first submission), whatever showEvaluation
 * allows once the attempt is terminal: the item's verdict, as for a terminal
 * attempt, with the retryMessage ({n} replaced by the tries remaining).
 *
 * Only the item as a whole is judged, so the learner learns how close the try
 * came without learning which responses to change.
 */
function applyRetryVerdict(root: Element, state: AttemptState, verdict: 'incorrect' | 'partial'): void {
  const message = state.options.retryMessage.split('{n}').join(String(state.triesRemaining));
  markItemVerdict(root, verdict, message);
}

/**
 * Adds a data-cutie-preview attribute to the item body (see buildPreviewDocument).
 */
function markPreview(root: Element): void {
  root.getElementsByTagName('qti-item-body')[0]?.setAttribute(PREVIEW_ATTRIBUTE, 'true');
}

/**
 * Marks the item body with the verdict on the response as a whole, when it can
 * be judged: a data-cutie-evaluation attribute ("correct", "incorrect" or
 * "partial") and, on a fresh try, a data-cutie-retry-message attribute holding
 * the message to show with it.
 */
function markItemVerdict(root: Element, verdict: ResponseEvaluation | null, retryMessage?: string): void {
  const itemBody = root.getElementsByTagName('qti-item-body')[0];
  if (!itemBody || !verdict) return;

  itemBody.setAttribute(VERDICT_ATTRIBUTE, verdict);
  if (retryMessage !== undefined) itemBody.setAttribute(RETRY_MESSAGE_ATTRIBUTE, retryMessage);
}

/**
 * Substitutes variable values into qti-printed-variable elements.
 * Replaces each qti-printed-variable element with a text node containing the variable value.
 * If the variable is missing or null/undefined, replaces with an empty text node.
 */
function substituteVariables(
  root: Element,
  variables: Record<string, unknown>
): void {
  const printedVars = Array.from(
    root.getElementsByTagName('qti-printed-variable')
  );

  for (const printedVar of printedVars) {
    const identifier = printedVar.getAttribute('identifier');
    if (!identifier) continue;

    const value = variables[identifier];

    // Convert the value to a string representation (empty string if missing)
    const textValue = value === undefined || value === null ? '' : formatValue(value);

    // Create a text node with the value
    const textNode = root.ownerDocument.createTextNode(textValue);

    // Replace the qti-printed-variable element with the text node
    const parent = printedVar.parentNode;
    if (parent) {
      parent.replaceChild(textNode, printedVar);
    }
  }
}

/**
 * Removes sensitive elements from the document that should not be exposed to the client.
 * This includes:
 * - qti-outcome-declaration
 * - qti-template-declaration
 * - qti-template-processing
 * - qti-response-processing
 * - qti-rubric-block elements not intended for the candidate view
 *
 * Note: qti-response-declaration elements are kept but sanitized separately.
 */
function removeSensitiveElements(root: Element): void {
  const sensitiveTagNames = [
    'qti-outcome-declaration',
    'qti-template-declaration',
    'qti-template-processing',
    'qti-response-processing',
  ];

  for (const tagName of sensitiveTagNames) {
    const elements = Array.from(root.getElementsByTagName(tagName));
    for (const element of elements) {
      element.parentNode?.removeChild(element);
    }
  }

  // Remove rubric blocks not intended for candidates
  const rubricBlocks = Array.from(root.getElementsByTagName('qti-rubric-block'));
  for (const rubric of rubricBlocks) {
    const view = rubric.getAttribute('view') ?? '';
    const views = view.split(/\s+/).filter(Boolean);
    if (!views.includes('candidate')) {
      rubric.parentNode?.removeChild(rubric);
    }
  }
}

/**
 * Replaces each qti-template-block and qti-template-inline left after template
 * conditionals with its content (a block's qti-content-body, or an inline's
 * children). Their visibility is decided for the attempt, so the client gets
 * the content alone, with nothing template-specific to render.
 */
function unwrapTemplateContent(root: Element): void {
  const templateElements = [
    ...Array.from(root.getElementsByTagName('qti-template-block')),
    ...Array.from(root.getElementsByTagName('qti-template-inline')),
  ];

  for (const element of templateElements) {
    const parent = element.parentNode;
    if (!parent) continue;

    const contentBody = Array.from(element.childNodes).find(
      (node): node is Element => node.nodeType === 1 && (node as Element).tagName === 'qti-content-body'
    );
    const content = contentBody ?? element;
    while (content.firstChild) {
      parent.insertBefore(content.firstChild, element);
    }
    parent.removeChild(element);
  }
}

const MATHML_NAMESPACE = 'http://www.w3.org/1998/Math/MathML';

/**
 * The values of the template variables declared with math-variable="true",
 * the only variables whose values are substituted into MathML. Variables
 * that are NULL are left out.
 */
function mathVariableValues(
  itemDoc: Document,
  variables: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const declaration of Array.from(itemDoc.getElementsByTagName('qti-template-declaration'))) {
    const identifier = declaration.getAttribute('identifier');
    const mathVariable = declaration.getAttribute('math-variable');
    if (!identifier || (mathVariable !== 'true' && mathVariable !== '1')) continue;

    const value = variables[identifier];
    // NULL leaves the authored identifier; QTI 3 gives no rule, and an empty mn
    // would break the expression silently (unlike substituteVariables, which prints '')
    if (isNullValue(value)) continue;
    result[identifier] = value;
  }
  return result;
}

/**
 * Substitutes values into MathML expressions: replaces each MathML mi or ci
 * whose name is a key of values with an mn or cn, respectively, holding the
 * value, keeping its prefix and attributes.
 */
function substituteMathVariables(
  root: Element,
  values: Record<string, unknown>
): void {
  const replacements = { mi: 'mn', ci: 'cn' } as const;

  for (const [identifierName, numberName] of Object.entries(replacements)) {
    for (const element of Array.from(root.getElementsByTagNameNS(MATHML_NAMESPACE, identifierName))) {
      const name = element.textContent?.trim();
      if (!name || !Object.prototype.hasOwnProperty.call(values, name)) continue;

      const qualifiedName = element.prefix ? `${element.prefix}:${numberName}` : numberName;
      const number = root.ownerDocument.createElementNS(MATHML_NAMESPACE, qualifiedName);
      // Attributes carry over as authored, including a ci's type, which may not be a valid cn type
      copyAttributes(element, number);
      number.appendChild(root.ownerDocument.createTextNode(formatValue(values[name])));
      element.parentNode?.replaceChild(number, element);
    }
  }
}

/**
 * Sanitizes qti-response-declaration elements:
 * 1. Collects response-identifier attributes from interaction elements in the body
 * 2. Removes declarations for identifiers not used in the filtered body
 * 3. Strips sensitive children (qti-correct-response, qti-mapping, qti-area-mapping)
 * 4. Replaces qti-default-value with the current response value from state, if
 *    the response has one, or removes it if that value is NULL
 */
function sanitizeResponseDeclarations(
  root: Element,
  variables: Record<string, unknown>
): void {
  // Step 1: Find all response identifiers used in the item body
  const itemBody = root.getElementsByTagName('qti-item-body')[0];
  const usedIdentifiers = new Set<string>();

  if (itemBody) {
    // Get all elements in the body that might have response-identifier
    const allElements = itemBody.getElementsByTagName('*');
    for (let i = 0; i < allElements.length; i++) {
      const element = allElements[i];
      const responseId = element?.getAttribute('response-identifier');
      if (responseId) {
        usedIdentifiers.add(responseId);
      }
    }
  }

  // Step 2: Process all qti-response-declaration elements
  const declarations = Array.from(
    root.getElementsByTagName('qti-response-declaration')
  );

  for (const declaration of declarations) {
    const identifier = declaration.getAttribute('identifier');

    // Remove declarations not used in the body
    if (!identifier || !usedIdentifiers.has(identifier)) {
      declaration.parentNode?.removeChild(declaration);
      continue;
    }

    // Step 3: Remove sensitive child elements
    const sensitiveChildren = [
      'qti-correct-response',
      'qti-mapping',
      'qti-area-mapping',
    ];

    for (const tagName of sensitiveChildren) {
      const elements = Array.from(declaration.getElementsByTagName(tagName));
      for (const element of elements) {
        element.parentNode?.removeChild(element);
      }
    }

    // Step 4: Show the response's value as its default, in place of the
    // authored one. A NULL value (a blanked answer, or a default template
    // processing set to NULL) leaves no default. A response with no value yet
    // (nothing submitted, or an adaptive item's fresh try) keeps the authored one.
    const responseValue = variables[identifier];
    if (responseValue === undefined) {
      normalizeDeclaredValues(declaration);
      continue;
    }

    for (const existing of Array.from(declaration.getElementsByTagName('qti-default-value'))) {
      existing.parentNode?.removeChild(existing);
    }
    if (!isNullValue(responseValue)) {
      declaration.appendChild(
        createValueContainer(declaration.ownerDocument, 'qti-default-value', responseValue)
      );
    }
  }
}

/**
 * Puts a declaration's authored values in canonical form (see canonicalValue),
 * as everything else the client compares them with is. Types canonicalValue
 * leaves alone are sent as written. A record's values carry their own base-type.
 */
function normalizeDeclaredValues(declaration: Element): void {
  for (const value of Array.from(declaration.getElementsByTagName('qti-value'))) {
    const baseType = value.getAttribute('base-type') || declaration.getAttribute('base-type');
    if (baseType) value.textContent = canonicalValue(value.textContent ?? '', baseType);
  }
}

/**
 * Normalizes whitespace in the document by removing whitespace-only text nodes
 * that are direct children of qti-assessment-item.
 *
 * qti-assessment-item should only contain structural elements, so any text nodes
 * are just formatting. We remove all whitespace-only text nodes and add single
 * newlines between elements for readability.
 */
function normalizeWhitespace(root: Element): void {
  if (root.nodeName !== 'qti-assessment-item') {
    return;
  }

  const childNodes = Array.from(root.childNodes);

  // Remove all whitespace-only text nodes
  for (const child of childNodes) {
    if (child.nodeType === 3) {
      const textNode = child as Text;
      if (textNode.textContent?.trim() === '') {
        root.removeChild(child);
      }
    }
  }

  // Add single newline + indent between element children for formatting
  const elementChildren = Array.from(root.childNodes).filter(
    (node) => node.nodeType === 1
  );

  for (let i = 0; i < elementChildren.length; i++) {
    const elem = elementChildren[i];
    // Add newline before each element (except we'll handle the first one separately)
    if (i > 0) {
      root.insertBefore(root.ownerDocument.createTextNode('\n\n    '), elem);
    }
  }

  // Add newline at the start (after opening tag) and end (before closing tag)
  if (elementChildren.length > 0) {
    root.insertBefore(
      root.ownerDocument.createTextNode('\n\n    '),
      elementChildren[0]
    );
    root.appendChild(root.ownerDocument.createTextNode('\n\n  '));
  }
}

/**
 * Puts each shuffled group of choices in the attempt's order for it
 * (see initializeShuffleOrders)
 */
function applyShuffleOrders(
  root: Element,
  shuffleOrders: Record<string, string[]>
): void {
  for (const { interaction, hooks, responseIdentifier } of interactionsIn(root)) {
    if (!hooks.shuffleGroups) continue;

    for (const group of hooks.shuffleGroups(interaction)) {
      const order = shuffleOrders[shuffleOrderKey(responseIdentifier, group)];
      if (order) reorderInPlace(group.choices, order);
    }
  }
}
