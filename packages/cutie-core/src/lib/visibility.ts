/**
 * Visibility rules shared by rendering and judging: template-controlled
 * content (fixed for the attempt) and feedback (driven by outcomes).
 */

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
 * Hidden elements are removed. Elements without `template-identifier` are left alone.
 */
export function processTemplateConditionals(
  root: Element,
  variables: Record<string, unknown>
): void {
  for (const element of getTemplateControlledElements(root)) {
    if (!isShown(element, variables[element.getAttribute('template-identifier') ?? ''])) {
      element.parentNode?.removeChild(element);
    }
  }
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
export function valueContains(value: unknown, identifier: string): boolean {
  if (Array.isArray(value)) {
    return value.includes(identifier);
  }
  return value === identifier;
}

const FEEDBACK_TAG_NAMES = ['qti-feedback-block', 'qti-feedback-inline', 'qti-modal-feedback'];

/**
 * All feedback elements (block, inline and modal) under root
 */
export function getFeedbackElements(root: Element): Element[] {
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
export function processFeedbackVisibility(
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
      if (!element.hasAttribute(name)) {
        throw new Error(`<${element.localName}> requires a ${name} attribute`);
      }
    }
  }

  for (const element of [...feedback, ...getTemplateControlledElements(root)]) {
    const showHide = element.getAttribute('show-hide') ?? '';
    if (element.hasAttribute('show-hide') && showHide !== 'show' && showHide !== 'hide') {
      throw new Error(`<${element.localName}> unsupported show-hide: "${showHide}"`);
    }
  }
}
