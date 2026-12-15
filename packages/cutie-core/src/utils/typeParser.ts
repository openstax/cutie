// spell-checker: ignore NCNAME FDCF FFFD EFFFF
import { isNullValue } from './nullValue.js';

/**
 * XML whitespace (XML 1.0 production S): space, tab, carriage return and line
 * feed. Unlike JS `\s`, it leaves out characters such as no-break space, which
 * can't appear in an NCName either, so text holding one isn't an identifier.
 */
const XML_WHITESPACE_RUN = /[ \t\r\n]+/;
const XML_WHITESPACE = ' \t\r\n';

/**
 * Text with XML whitespace padding removed (see XML_WHITESPACE_RUN). It scans
 * in from each end because a pattern for trailing whitespace takes quadratic
 * time on a long run of it inside the text, which a submission can hold.
 */
export function trimXmlWhitespace(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && XML_WHITESPACE.includes(text[start])) start++;
  while (end > start && XML_WHITESPACE.includes(text[end - 1])) end--;
  return text.slice(start, end);
}

/**
 * The tokens in text separated by XML whitespace (see XML_WHITESPACE_RUN), as
 * in an xs:list. Text that is empty or all whitespace has none.
 */
export function xmlTokens(text: string): string[] {
  const trimmed = trimXmlWhitespace(text);
  return trimmed ? trimmed.split(XML_WHITESPACE_RUN) : [];
}

/**
 * A pair or directedPair's two identifiers, in their written order, or null
 * unless the text holds exactly two. Identifiers are NCNames, which never
 * contain whitespace, so a pair written as text is two tokens separated by XML
 * whitespace (see XML_WHITESPACE_RUN). Padding and runs of whitespace between
 * them are accepted.
 */
function pairTokens(text: string): [string, string] | null {
  const tokens = xmlTokens(text);
  return tokens.length === 2 ? (tokens as [string, string]) : null;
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
 * The form a value takes for comparison: identifiers without XML whitespace
 * padding, which isn't part of an NCName; pairs and directedPairs normalized
 * (see normalizePair and normalizeDirectedPair); anything else unchanged.
 * Authored values, map keys and submitted responses all pass through here, so
 * identifiers and pairs from every source compare equal. Strings may not:
 * parseValue trims authored ones first, while map keys and submitted responses
 * keep their outer spaces.
 */
export function canonicalValue(text: string, baseType: string): string {
  switch (baseType) {
    case 'identifier':
      return trimXmlWhitespace(text);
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
 * A decimal number, optionally signed and with an exponent: the numeral part of
 * an XSD float or double (so not hex, binary, octal or Infinity). Each digit can
 * match in only one place, so long malformed text is rejected in linear time.
 */
const DECIMAL_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;

/**
 * The special values of an XSD float or double (XSD 1.0 Part 2 §3.2.4.1,
 * §3.2.5.1), which are case-sensitive. +INF is deliberate leniency borrowed
 * from XSD 1.1.
 */
const SPECIAL_FLOATS: Record<string, number> = { INF: Infinity, '+INF': Infinity, '-INF': -Infinity, NaN: NaN };

/**
 * Parse text in the lexical space of an XSD float or double (QTI 3 BaseTypeEnum
 * float, and duration, which is an xsd:double): a decimal number, optionally
 * signed and with an exponent, or INF, -INF or NaN, padded with XML whitespace.
 * Returns null for anything else, including empty text. Like XSD 1.1 (and
 * unlike 1.0), it also accepts +INF and reads out-of-range numerals as ±INF.
 */
export function parseFloatLexical(text: string): number | null {
  const trimmed = trimXmlWhitespace(text);
  if (Object.prototype.hasOwnProperty.call(SPECIAL_FLOATS, trimmed)) return SPECIAL_FLOATS[trimmed];
  return DECIMAL_NUMBER.test(trimmed) ? Number(trimmed) : null;
}

/**
 * Write a number in XSD float lexical form, which parseFloatLexical reads back:
 * INF, -INF, NaN, or its numeral
 */
export function formatFloatLexical(value: number): string {
  if (Number.isNaN(value)) return 'NaN';
  if (value === Infinity) return 'INF';
  if (value === -Infinity) return '-INF';
  return String(value);
}

/**
 * Write a value as text, the inverse of parseValue: a number in XSD float
 * lexical form (see formatFloatLexical), anything else as String gives it. A
 * container's members are comma-joined, NULL ones as empty text.
 */
export function formatValue(value: unknown): string {
  if (typeof value === 'number') return formatFloatLexical(value);
  if (Array.isArray(value)) return value.map((member) => (member ?? null) === null ? '' : formatValue(member)).join(',');
  return String(value);
}

/** A value as a finite number, or null for anything else, including INF, -INF and NaN */
export function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Parse text as a finite decimal number, or return null for anything else
 * (including empty or whitespace-only text)
 */
export function parseNumber(text: string): number | null {
  return finiteNumber(parseFloatLexical(text));
}

/**
 * Parse a value from string to the appropriate type for template variables.
 *
 * This version is used during template initialization and for qti-base-value,
 * where values should be parsed into their native types for processing. Point,
 * pair and directedPair values stay in their space-separated string form.
 * Identifier, pair and directedPair values take their canonical form through
 * canonicalValue, the same form submitted responses take in coerceResponseValue,
 * so values from both sources compare equal. Float and duration text that isn't
 * an XSD float (an authoring error) is NaN.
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
      return parseFloatLexical(text) ?? NaN;
    default:
      return canonicalValue(trimmed, baseType);
  }
}

/**
 * Parse a response declaration's value from string. It's the same parse as
 * parseValue, kept as the name response declarations use.
 */
export function parseResponseValue(text: string, baseType: string): unknown {
  return parseValue(text, baseType);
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

// XML 1.0 (Fifth Edition) NameStartChar and NameChar, without ':'. The joiners
// U+200C and U+200D are alternatives rather than part of the class, and the
// combining range U+0300-036F comes first in its class, because
// no-misleading-character-class takes them for parts of a longer character.
const NAME_START_CHAR = '[A-Z_a-z\\u{C0}-\\u{D6}\\u{D8}-\\u{F6}\\u{F8}-\\u{2FF}\\u{370}-\\u{37D}\\u{37F}-\\u{1FFF}'
  + '\\u{2070}-\\u{218F}\\u{2C00}-\\u{2FEF}\\u{3001}-\\u{D7FF}\\u{F900}-\\u{FDCF}\\u{FDF0}-\\u{FFFD}\\u{10000}-\\u{EFFFF}]'
  + '|\\u{200C}|\\u{200D}';
const NAME_CHAR = `${NAME_START_CHAR}|[\\u{300}-\\u{36F}\\-.0-9\\u{B7}\\u{203F}-\\u{2040}]`;
const NCNAME = new RegExp(`^(?:${NAME_START_CHAR})(?:${NAME_CHAR})*$`, 'u');

/**
 * Whether text is an NCName: an XML name without a colon. A record's field
 * identifiers are NCNames (IdentifierDType in the QTI 3 ASI XSD). QTI 3 defines
 * identifiers by the character classes of XML 1.0 (Second Edition); the Fifth
 * Edition's, used here, include all of those, so no valid identifier is
 * rejected.
 */
export function isNCName(text: string): boolean {
  return NCNAME.test(text);
}
