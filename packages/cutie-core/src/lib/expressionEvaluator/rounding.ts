/**
 * Rounding to significant figures or decimal places: the rounding-mode and
 * figures attributes, and the digit rule (QTI 3 Information Model §2.11.3.43
 * RoundTo, Tables 5.119.1 and 5.119.2). Each operator applies its own NULL
 * rule; nothing here returns NULL for an operand.
 */

import { resolveIntOrIdentifier } from './base.js';

/** The rounding-mode attribute's values (Table 5.119.1) */
export type RoundingMode = 'significantFigures' | 'decimalPlaces';

/**
 * The element's rounding-mode attribute. It is required and has no default
 * (Table 5.119.1), so a missing or unknown value throws.
 */
export function parseRoundingMode(element: Element): RoundingMode {
  const mode = element.getAttribute('rounding-mode');
  if (mode === 'significantFigures' || mode === 'decimalPlaces') return mode;
  throw new Error(`<${element.localName}> unsupported rounding-mode: ${mode}`);
}

/**
 * The element's raw figures attribute: an integer or a variable identifier
 * (Table 5.119.2). It is required, so a missing attribute throws.
 */
export function requireFiguresAttribute(element: Element): string {
  if (!element.hasAttribute('figures')) {
    throw new Error(`<${element.localName}> requires a figures attribute`);
  }
  return element.getAttribute('figures') ?? '';
}

/**
 * The number of figures to round to, or null when it can't be used: a
 * variable that is unbound, NULL or not an integer, or a value out of range
 * for the mode. significantFigures needs a positive integer, decimalPlaces an
 * integer of 0 or more (Table 5.119.2).
 */
export function resolveFigures(
  raw: string,
  mode: RoundingMode,
  variables: Record<string, unknown>
): number | null {
  const figures = resolveIntOrIdentifier(raw, variables);
  if (figures === null) return null;
  const minimum = mode === 'significantFigures' ? 1 : 0;
  return figures >= minimum ? figures : null;
}

/**
 * Round a value to the given significant figures or decimal places by the
 * spec's digit rule (§2.11.3.43): when the (n+1)th decimal digit is 5 or more
 * the nth digit goes up by 1, otherwise the digits after the nth are dropped.
 * This rounds half away from zero on the value's shortest decimal digits, so
 * 3.175 to 3 significant figures is 3.18, where toPrecision gives 3.17.
 * A value that isn't finite is returned unchanged.
 */
export function roundToFigures(value: number, mode: RoundingMode, figures: number): number {
  if (!Number.isFinite(value)) return value;
  if (value === 0) return 0;

  const [mantissa, exponentText] = Math.abs(value).toExponential().split('e');
  const digits = mantissa.replace('.', '');
  const exponent = parseInt(exponentText, 10);

  const keep = mode === 'significantFigures' ? figures : exponent + 1 + figures;
  if (keep >= digits.length) return value;
  if (keep < 0) return 0;

  let kept = BigInt(digits.slice(0, keep) || '0');
  if (digits[keep] >= '5') kept = kept + BigInt(1);

  const sign = value < 0 ? '-' : '';
  const rounded = Number(`${sign}${kept.toString()}e${exponent + 1 - keep}`);
  return rounded === 0 ? 0 : rounded;
}
