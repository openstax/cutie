import { isNullValue } from './nullValue.js';

/**
 * XML whitespace (XML 1.0 production S): space, tab, carriage return and line
 * feed. Unlike JS `\s`, it leaves out characters such as no-break space, which
 * can't appear in an NCName either, so text holding one isn't an identifier.
 */
const XML_WHITESPACE_RUN = /[ \t\r\n]+/;
const XML_WHITESPACE_PADDING = /^[ \t\r\n]+|[ \t\r\n]+$/g;

/** Text with XML whitespace padding removed (see XML_WHITESPACE_RUN) */
export function trimXmlWhitespace(text: string): string {
  return text.replace(XML_WHITESPACE_PADDING, '');
}

/**
 * A pair or directedPair's two identifiers, in their written order, or null
 * unless the text holds exactly two. Identifiers are NCNames, which never
 * contain whitespace, so a pair written as text is two tokens separated by XML
 * whitespace (see XML_WHITESPACE_RUN). Padding and runs of whitespace between
 * them are accepted.
 */
function pairTokens(text: string): [string, string] | null {
  const tokens = trimXmlWhitespace(text).split(XML_WHITESPACE_RUN);
  if (tokens.length !== 2) return null;
  const [first, second] = tokens as [string, string];
  return first && second ? [first, second] : null;
}

/**
 * Put a pair in canonical form: its two identifiers, sorted, joined by one
 * space. A pair is unordered ("A B" is the same pair as "B A"), so sorting lets
 * every comparison treat equal pairs as equal strings. A value that isn't a
 * pair comes back trimmed and otherwise unchanged, so it still matches nothing.
 */
export function normalizePair(text: string): string {
  return pairTokens(text)?.sort().join(' ') ?? text.trim();
}

/**
 * Split a directedPair into its source and target identifiers: "source
 * target", which for a gap match is "choice gap". A directedPair is "a pair of
 * identifiers corresponding to a directed association between two objects.
 * The two identifiers correspond to the source and destination objects" (QTI 3
 * Information Model, BaseTypeEnum, Table 8.13), and identifiers are
 * whitespace-free NCNames, so the text must hold exactly two tokens. Returns
 * null when it doesn't: the value isn't a directedPair.
 */
export function splitDirectedPair(text: string): { source: string; target: string } | null {
  const tokens = pairTokens(text);
  return tokens ? { source: tokens[0], target: tokens[1] } : null;
}

/**
 * Put a directedPair in canonical form: its two identifiers, in their original
 * order, joined by one space. A value that isn't a directedPair comes back
 * trimmed and otherwise unchanged, so it still matches nothing.
 */
export function normalizeDirectedPair(text: string): string {
  return pairTokens(text)?.join(' ') ?? text.trim();
}

/**
 * The form a value takes for comparison: pairs and directedPairs normalized
 * (see normalizePair and normalizeDirectedPair), anything else unchanged.
 * Authored values, map keys and submitted responses all pass through here, so
 * values from every source compare equal.
 */
export function canonicalValue(text: string, baseType: string): string {
  switch (baseType) {
    case 'pair':
      return normalizePair(text);
    case 'directedPair':
      return normalizeDirectedPair(text);
    default:
      return text;
  }
}

/**
 * A variable's value as the list of its values, as stored: one for a single
 * value, none for NULL, and a container's members, leaving out NULL ones.
 * Empty strings and empty containers are NULL (QTI 3 Information Model
 * §2.2.2), so a blank answer holds no values.
 */
export function toValueList(value: unknown): unknown[] {
  return (Array.isArray(value) ? value : [value]).filter((member) => !isNullValue(member));
}

/** A variable's values as strings (see toValueList) */
export function toStringList(value: unknown): string[] {
  return toValueList(value).map(String);
}

/**
 * Parse a value from string to the appropriate type for template variables.
 *
 * This version is used during template initialization and for qti-base-value,
 * where values should be parsed into their native types for processing. Point,
 * pair and directedPair values stay in their space-separated string form. Pair
 * and directedPair values take their normalized form through canonicalValue,
 * the same form submitted responses take in coerceResponseValue, so values from
 * both sources compare equal.
 *
 * @param text - The string value to parse
 * @param baseType - The QTI base type
 * @returns The parsed value in its native type
 */
export function parseValue(text: string, baseType: string): unknown {
  const trimmed = text.trim();

  switch (baseType) {
    case 'boolean':
      return trimmed === 'true';
    case 'integer':
      return parseInt(trimmed, 10);
    case 'float':
    case 'duration':
      return parseFloat(trimmed);
    default:
      return canonicalValue(trimmed, baseType);
  }
}

/**
 * Parse a value from string to the appropriate type for response variables.
 *
 * This version is used during response processing where certain types
 * (like point, pair, directedPair, identifier) are kept as strings for
 * flexible processing by downstream functions. Pair and directedPair values
 * take their normalized form through canonicalValue, the same form submitted
 * responses take in coerceResponseValue, so values from both sources compare
 * equal.
 *
 * @param text - The string value to parse
 * @param baseType - The QTI base type
 * @returns The parsed value (some types remain as strings)
 */
export function parseResponseValue(text: string, baseType: string): unknown {
  const trimmed = text.trim();

  switch (baseType) {
    case 'boolean':
      return trimmed === 'true';
    case 'integer':
      return parseInt(trimmed, 10);
    case 'float':
    case 'duration':
      return parseFloat(trimmed);
    default:
      return canonicalValue(trimmed, baseType);
  }
}

/**
 * A decimal number, optionally signed and with an exponent: the lexical form of
 * a finite XSD float or double (so not hex, binary, octal or Infinity)
 */
const DECIMAL_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/**
 * Parse text as a finite decimal number, or return null for anything else
 * (including empty or whitespace-only text)
 */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!DECIMAL_NUMBER.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** The lexical form of an XSD integer or int: an optional sign and digits */
const XSD_INTEGER = /^[+-]?\d+$/;

/**
 * Parse text as an XSD integer (optional sign, digits, XML whitespace padding
 * allowed), or return null for anything else
 */
export function parseInteger(text: string): number | null {
  const trimmed = trimXmlWhitespace(text);
  return XSD_INTEGER.test(trimmed) ? Number(trimmed) : null;
}
