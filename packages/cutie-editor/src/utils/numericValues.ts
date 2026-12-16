import { parseFloatLexical, parseInteger } from '@openstax/cutie-core';

const RULES: Record<string, { parse: (text: string) => number | null; rule: string }> = {
  integer: { parse: parseInteger, rule: 'a whole number with no decimal point or exponent, such as 2 or -2' },
  float: { parse: parseFloatLexical, rule: 'a number, such as 2 or -0.5' },
};

/**
 * The warning for text in a response's value or map key that isn't a value of
 * the response's integer or float type. Core won't deliver an item with one.
 * Undefined for blank text and for other base types. The message is the same
 * whatever the text, so a live region doesn't repeat it on each keystroke.
 */
export function numericWarning(baseType: string, text: string, label: string): string | undefined {
  const type = RULES[baseType];
  if (!type || text.trim() === '' || type.parse(text) !== null) return undefined;
  return `${label} must be ${type.rule}. The question can't be used until this is fixed.`;
}
