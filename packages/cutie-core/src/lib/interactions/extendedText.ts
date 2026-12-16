import { toValueList } from '../../utils/typeParser.js';
import { type ConstraintViolation, patternMaskViolations } from '../interactionHelpers/constraints.js';
import { isFormulaResponse } from '../responseDeclarations.js';
import type { InteractionHooks } from './types.js';

/** qti-extended-text-interaction */
export const extendedTextInteraction: InteractionHooks = {
  // A formula entry is no easier to answer for being retried, so it adds no
  // options; an essay can't be judged on a retry at all
  guessableOptions: (interaction, itemDoc) =>
    isFormulaResponse(itemDoc, interaction.getAttribute('response-identifier') ?? '') ? 0 : null,
  validate,
};

function validate(interaction: Element, response: unknown): ConstraintViolation[] {
  const violations: ConstraintViolation[] = [];
  const isXhtml = interaction.getAttribute('format') === 'xhtml';
  // For xhtml format, strip HTML tags before checking length
  const lengthOf = (text: string) => (isXhtml ? stripHtmlTags(text) : text).trim().length;
  // Each string of a multiple or ordered response is checked on its own; a
  // NULL response is checked as one empty string. A number has lost the text
  // the learner typed, so only the client can check that text.
  const values = toValueList(response);
  const strings = values.length > 0 ? values.filter((value): value is string => typeof value === 'string') : [''];

  const minStrings = parseInt(interaction.getAttribute('min-strings') ?? '', 10);
  const filled = values.filter((value) => typeof value !== 'string' || lengthOf(value) > 0).length;
  if (!isNaN(minStrings) && filled < minStrings) {
    violations.push({
      constraint: 'min-strings',
      message: `Expected at least ${minStrings} non-empty string(s), got ${filled}`,
    });
  }

  const minChars = parseInt(interaction.getAttribute('data-min-characters') ?? '', 10);
  const maxChars = parseInt(interaction.getAttribute('data-max-characters') ?? '', 10);
  strings.forEach((text) => {
    const length = lengthOf(text);
    if (!isNaN(minChars) && minChars > 0 && length < minChars) {
      violations.push({
        constraint: 'data-min-characters',
        message: `Expected at least ${minChars} character(s), got ${length}`,
      });
    }

    if (!isNaN(maxChars) && maxChars > 0 && length > maxChars) {
      violations.push({
        constraint: 'data-max-characters',
        message: `Expected at most ${maxChars} character(s), got ${length}`,
      });
    }

    // Skip pattern-mask for xhtml: a regex on HTML is meaningless
    if (!isXhtml) violations.push(...patternMaskViolations(interaction, text));
  });

  return violations;
}

/**
 * Strip HTML tags from a string, returning plain text content.
 */
function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}
