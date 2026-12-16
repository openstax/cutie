import { isReadableValue } from '@openstax/cutie-core';

const RULES: Record<string, string> = {
  integer: 'a whole number with no decimal point or exponent, such as 2 or -2',
  float: 'a number, such as 2 or -0.5',
};

/**
 * The warning for text in a response's value or map key that isn't a value of
 * the response's integer or float type. Core won't deliver an item with one.
 * Undefined for blank text and for other base types. The message is the same
 * whatever the text, so a live region doesn't repeat it on each keystroke.
 */
export function numericWarning(baseType: string, text: string, label: string): string | undefined {
  const rule = RULES[baseType];
  if (!rule || isReadableValue(text, baseType)) return undefined;
  return `${label} must be ${rule}. The question can't be used until this is fixed.`;
}
