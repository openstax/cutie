/* spell-checker: ignore hottext inlines ssml */
/**
 * Visibility rules shared by rendering, validating and judging:
 * template-controlled content (fixed for the attempt), feedback (driven by
 * outcomes) and rubric blocks (by view).
 */

import type { FeedbackIdentity } from '../types.js';
import { requireAttribute } from '../utils/dom.js';
import type { RuntimeState } from './runtimeState.js';

/**
 * A copy of the item holding only what a state shows the learner. Templates
 * are built from it and submissions are checked against it, so a learner is
 * only held to what they can see. Judging a try starts from it too, but counts
 * withheld feedback (see evaluateTry).
 *
 * @param allFeedback - Keep every feedback element, for a preview
 */
export function shownItem(itemDoc: Document, state: RuntimeState, allFeedback = false): Document {
  const shownDoc = itemDoc.cloneNode(true) as Document;
  const root = shownDoc.documentElement;

  removeOtherViews(root);
  processTemplateConditionals(root, state.variables);
  if (!allFeedback) {
    processFeedbackVisibility(root, state.variables);
    removeWithheldFeedback(root, state.withheldFeedback ?? []);
  }

  return shownDoc;
}

/** Removes the rubric blocks that aren't for the candidate */
function removeOtherViews(root: Element): void {
  for (const rubric of Array.from(root.getElementsByTagName('qti-rubric-block'))) {
    const views = (rubric.getAttribute('view') ?? '').split(/\s+/);
    if (!views.includes('candidate')) {
      rubric.parentNode?.removeChild(rubric);
    }
  }
}

/**
 * Applies template-controlled visibility (QTI 3 Information Model: TemplateBlock
 * §5.145, TemplateInline §5.155, and the choices, gaps and hotspot choices that carry
 * `template-identifier`, e.g. SimpleChoice §5.132).
 *
 * `template-identifier` names a template variable, of identifier base-type and
 * single or multiple cardinality. The element's own `identifier` is compared
 * with that variable's value:
 * - `show-hide="show"` (the default): shown only if the variable matches, or
 *   contains, the identifier
 * - `show-hide="hide"`: hidden if the variable matches, or contains, the identifier
 *
 * A hidden choice is not selectable and its content is not visible to the
 * candidate unless otherwise stated (e.g. SimpleChoice, Table 5.132.3), so hidden
 * elements are removed. The one stated exception is `qti-hottext` (§5.65): its
 * content must still be presented as if it were part of the surrounding
 * material, so a hidden hottext is replaced by its child nodes. Its own
 * attributes (`lang`, `dir`, `data-ssml` and the like) don't survive that, as
 * with template inlines. Elements without `template-identifier` are left alone.
 */
export function processTemplateConditionals(
  root: Element,
  variables: Record<string, unknown>
): void {
  for (const element of getTemplateControlledElements(root)) {
    if (isShown(element, variables[element.getAttribute('template-identifier') ?? ''])) continue;

    if (element.localName === 'qti-hottext') {
      unwrapElement(element);
    } else {
      element.parentNode?.removeChild(element);
    }
  }
}

/**
 * Replaces an element with the child nodes of `content` (the element itself
 * by default), in the element's place. Does nothing for an element with no parent.
 */
export function unwrapElement(element: Element, content: Element = element): void {
  const parent = element.parentNode;
  if (!parent) return;

  while (content.firstChild) {
    parent.insertBefore(content.firstChild, element);
  }
  parent.removeChild(element);
}

function getTemplateControlledElements(root: Element): Element[] {
  return Array.from(root.getElementsByTagName('*')).filter((element) =>
    element.hasAttribute('template-identifier')
  );
}

/**
 * Whether an element is shown, given the value of the variable that controls it.
 *
 * Without `show-hide` it follows `show`, the default on every element that has
 * one. qti-simple-associable-choice states no default (Information Model Table
 * 5.131.4), and follows the others. Invalid text is rejected as an attempt begins
 * (see checkVisibilityAttributes); here it reads as `show`, so attempts already
 * under way keep working.
 *
 * A missing or empty identifier matches nothing, not even an empty string, which
 * is a NULL value (Information Model §2.2.2).
 */
function isShown(element: Element, value: unknown): boolean {
  const identifier = element.getAttribute('identifier') ?? '';
  const isMatch = identifier !== '' && valueContains(value, identifier);
  return element.getAttribute('show-hide') === 'hide' ? !isMatch : isMatch;
}

/**
 * Checks if a value matches, or (for multiple cardinality) contains, the given identifier.
 */
function valueContains(value: unknown, identifier: string): boolean {
  if (Array.isArray(value)) {
    return value.includes(identifier);
  }
  return value === identifier;
}

const FEEDBACK_TAG_NAMES = ['qti-feedback-block', 'qti-feedback-inline', 'qti-modal-feedback'];

/**
 * All feedback elements (block, inline and modal) under root
 */
function getFeedbackElements(root: Element): Element[] {
  return FEEDBACK_TAG_NAMES.flatMap((tagName) =>
    Array.from(root.getElementsByTagName(tagName))
  );
}

/**
 * Removes the feedback (block, inline and modal) its outcome variable hides:
 * - `show-hide="show"` (the default): shown only if the variable named by
 *   `outcome-identifier` matches, or contains, the `identifier`
 * - `show-hide="hide"`: hidden if it does
 */
function processFeedbackVisibility(
  root: Element,
  variables: Record<string, unknown>
): void {
  for (const element of getFeedbackElements(root)) {
    if (!isShown(element, variables[element.getAttribute('outcome-identifier') ?? ''])) {
      element.parentNode?.removeChild(element);
    }
  }
}

/**
 * Throws when an attribute that decides an element's visibility is invalid:
 * `show-hide` text other than `show` or `hide`, or feedback missing an attribute
 * it requires. Covers the whole item, including content this attempt never
 * shows, so an item fails as an attempt begins or not at all.
 */
export function checkVisibilityAttributes(root: Element): void {
  const feedback = getFeedbackElements(root);

  for (const element of feedback) {
    const required = ['outcome-identifier', 'identifier'];
    if (element.localName === 'qti-modal-feedback') required.push('show-hide');

    for (const name of required) {
      requireAttribute(element, name);
    }
  }

  for (const element of [...feedback, ...getTemplateControlledElements(root)]) {
    const showHide = element.getAttribute('show-hide') ?? '';
    if (element.hasAttribute('show-hide') && showHide !== 'show' && showHide !== 'hide') {
      throw new Error(`<${element.localName}> unsupported show-hide: "${showHide}"`);
    }
  }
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
