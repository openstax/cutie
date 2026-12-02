/* spell-checker: ignore hottext hottexts */
/**
 * Correct-answer display: draws each interaction's correct response, which
 * cutie-core adds to the template once an attempt is finished under the
 * `'correctResponse'` level of the showEvaluation delivery option.
 *
 * Nothing about correctness is computed here — the client only renders what
 * core sent: a `qti-correct-response` in the response declaration, the
 * learner's response as the declaration's default value, and
 * data-cutie-key-match on controls whose value the answer key's mapping
 * accepts. The verdict on the item as a whole (see itemVerdict.ts) is the
 * only right/wrong statement: the marks drawn here only say what is in the
 * answer key.
 *
 * Two signals, each shown one way (see plans/design-review.md, "Spec"):
 * - Chosen: exactly what the learner saw while answering (a checked input,
 *   a primary-colored border or underline, the value in a control), kept
 *   read only. Never words, never green. Each interaction draws it.
 * - In the answer key: a label on the element it is about (at the
 *   trailing edge of an option, leading a key value's chip), and nowhere
 *   else, one label per control. On a choice or a table
 *   cell, "Correct answer": this option is the correct answer. On a
 *   per-control mark (an inline control, a slot, a passage span), a value
 *   the learner gave that the key gives full credit says "Correct", and a
 *   key value the learner didn't give is drawn as an element of its own (a
 *   read-only chip with a solid 1px edge, never a control) holding
 *   "Correct answer:" and the value (in a match column, a slot-sized box
 *   holding the value, labelled "Correct answer" as a missed option is). So "Correct answer" always names the key's value,
 *   and "Correct" always judges the learner's own value; there is never a
 *   per-control "Incorrect".
 *
 * Every option or control gets at most one state (see answerMarkOf), set on
 * its host as data-cutie-answer for the interaction's styles to draw:
 *
 * | State            | When                                  | Mark                         |
 * |------------------|---------------------------------------|------------------------------|
 * | `yours-correct`  | chosen, in the correct response       | Correct answer (per control: Correct) |
 * | `yours-accepted` | chosen, accepted by the key's mapping | Correct answer (per control: Correct) |
 * | `yours`          | chosen, neither                       | none (inline: the key value) |
 * | `missed`         | in the correct response, not chosen   | Correct answer (: value)     |
 *
 * Marks are real text, read in reading order, and describe the control they
 * mark when it stays focusable once finished. Hosts with no mark have no
 * description: their native state (checked, pressed, the value) says they're
 * the learner's.
 */
import { addAriaDescribedBy } from '../../../utils/aria.js';
import type { StyleManager } from '../../types.js';
import { getCorrectResponse, toValueList } from '../responseUtils.js';

/** Visible text of the marks */
export const CORRECT_ANSWER_TEXT = 'Correct answer';

/**
 * Visible text of a per-control mark on a value the learner gave that the
 * answer key gives full credit (an exact match, or a full-credit mapping hit,
 * see isAccepted): "Correct". Never its opposite: there is no per-control
 * "Incorrect", and the item verdict is the only item-level statement.
 */
export const CORRECT_TEXT = 'Correct';

/**
 * Read the correct response core sent for an interaction's declaration (one
 * value per qti-value), or null when there is none (the attempt isn't
 * finished, or the delivery options hide it). Registers the shared
 * correct-answer styles when there is something to draw.
 */
export function readCorrectResponse(
  element: Element,
  responseIdentifier: string,
  styleManager?: StyleManager
): string[] | null {
  const correctResponse = toValueList(getCorrectResponse(element.ownerDocument, responseIdentifier));
  if (correctResponse.length === 0) return null;

  registerCorrectAnswerStyles(styleManager);
  return correctResponse;
}

/**
 * Split a directedPair value ("SOURCE TARGET") into its two identifiers.
 */
export function parseDirectedPair(value: string): { source: string; target: string } | null {
  const [source, target, ...rest] = value.trim().split(/\s+/);
  if (!source || !target || rest.length > 0) return null;
  return { source, target };
}

/**
 * Copy an element's rendered children for reuse as a label elsewhere
 * (e.g. a choice's content in a correct-answer list). Ids are stripped so the
 * copy doesn't duplicate them.
 */
export function cloneLabel(source: Element): DocumentFragment {
  const fragment = document.createDocumentFragment();
  for (const child of Array.from(source.childNodes)) {
    const copy = child.cloneNode(true);
    if (copy instanceof Element) {
      copy.removeAttribute('id');
      copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    }
    fragment.appendChild(copy);
  }
  return fragment;
}

/**
 * Register the shared correct-answer styles (idempotent).
 */
export function registerCorrectAnswerStyles(styleManager?: StyleManager): void {
  if (styleManager && !styleManager.hasStyle(CORRECT_ANSWER_STYLE_ID)) {
    styleManager.addStyle(CORRECT_ANSWER_STYLE_ID, EVALUATION_STYLES);
  }
}

/**
 * What can be said of one option or control once answers are shown, from the
 * learner's response, the correct response, and the answer key's mapping:
 * - `yours`: the learner chose it (or, for an inline control, gave a value)
 * - `correct`: it is in the correct response (for an inline control: the
 *   learner's value is a correct value as written)
 * - `accepted`: cutie-core marked it as a value the answer key's mapping
 *   accepts (data-cutie-key-match="accepted", see isAccepted)
 */
export interface AnswerFacts {
  yours: boolean;
  correct: boolean;
  accepted?: boolean;
}

/**
 * The one state an option gets, set on its host as data-cutie-answer:
 * - `yours-correct`: chosen, in the correct response
 * - `yours-accepted`: chosen, not in the correct response, but accepted by
 *   the key's mapping. Drawn and read exactly as `yours-correct`; the state
 *   stays distinct for tests and analytics.
 * - `yours`: chosen, neither
 * - `missed`: in the correct response, not chosen
 * Neither chosen nor correct has no state.
 */
export type AnswerMark = 'yours-correct' | 'yours-accepted' | 'yours' | 'missed';

export function answerMarkOf(facts: AnswerFacts): AnswerMark | null {
  if (facts.yours) {
    if (facts.correct) return 'yours-correct';
    return facts.accepted ? 'yours-accepted' : 'yours';
  }
  return facts.correct ? 'missed' : null;
}

/** Whether a state says the thing is in the answer key */
function isKey(mark: AnswerMark): boolean {
  return mark !== 'yours';
}

/**
 * Whether cutie-core marked an element as holding a value the answer key
 * accepts (see cutie-core's markKeyMatches).
 */
export function isAccepted(element: Element | null | undefined): boolean {
  return element?.getAttribute('data-cutie-key-match') === 'accepted';
}

/**
 * Where a mark goes:
 * - `block`: on an option box's first line, at its inline end (a choice)
 * - `cell`: under an input in a table cell, or a slot in a match column
 * - `inText`: in running text, right after a hottext or an inline control
 */
export type MarkPlacement = 'block' | 'cell' | 'inText';

export interface MarkAnswerOptions {
  /**
   * The element the state is drawn on (border, bar, tint): gets
   * data-cutie-answer. None for a mark that stands for no element (the
   * sources a match column is missing). A host that can take focus in the
   * finished state is described by its mark (see describes).
   */
  host?: HTMLElement;
  /**
   * The focusable control the mark describes, when it isn't the host (a
   * choice's or a table cell's input, inside the host). The mark is then
   * heard on focus as well as in reading order.
   */
  describes?: Element;
  facts: AnswerFacts;
  placement: MarkPlacement;
  /** Unique within the item (see answerMarkId) */
  id: string;
  /**
   * The key's values, where the thing marked doesn't show them itself (an
   * inline control, a match column): each drawn as an element of its own,
   * then labelled "Correct answer", by a `missed` or `yours` mark
   */
  correctValues?: (Node | string)[];
  /** How the values join: "or" for alternatives (default), "and" for values all needed */
  joiner?: 'or' | 'and';
  /**
   * A per-control mark (an inline control, a slot, a passage span): a value
   * the learner gave that the key gives full credit says "Correct", and the
   * key's own value elsewhere says "Correct answer". Choices and table cells
   * leave it off: their "Correct answer" names the option, whoever chose it.
   */
  perControl?: boolean;
  /**
   * The shape a key value is drawn in, matching the control it stands for:
   * `field` for a text entry or drop-down (default), `box` for a gap, `slot`
   * for a match slot. A field or box is an inline key chip, led by its
   * label ("Correct answer: Paris."); a slot is an option of its own, labelled
   * as a missed option box is ("Paris, Correct answer.", the label drawn
   * above the value by the slot's styles)
   */
  valueShape?: KeyValueShape;
}

export type KeyValueShape = 'field' | 'box' | 'slot';

/**
 * The id of an interaction's nth mark
 */
export function answerMarkId(responseIdentifier: string, index: number | string): string {
  return `cutie-answer-${responseIdentifier}-${index}`;
}

/**
 * Whether a host can take focus once the response is final, so it should be
 * described by its own mark: a text input (read only), or anything with a
 * tabindex (hottexts, gaps, slots, a drop-down's read-only value box).
 */
function isFocusableHost(host: HTMLElement): boolean {
  return host instanceof HTMLInputElement || host instanceof HTMLTextAreaElement || host.hasAttribute('tabindex');
}

/**
 * Mark an option or control once answers are shown: set data-cutie-answer on
 * its host and create the mark's text, for the caller to place (see
 * placeInText for running text). Returns null when there is nothing to say:
 * an option neither chosen nor in the key, or one chosen that isn't in the
 * key (its host still gets its state, for tests and analytics).
 *
 * The mark is real text in the accessibility tree, read in reading order:
 * never aria-hidden. It also describes the focusable control it marks (the
 * host itself, or `describes`). It is never label text for a neighboring
 * control (data-cutie-not-label, see contextLabels).
 */
export function markAnswer(options: MarkAnswerOptions): HTMLElement | null {
  const { host, describes, facts, placement, id } = options;
  const mark = answerMarkOf(facts);
  if (host) {
    if (mark) host.dataset.cutieAnswer = mark;
    else delete host.dataset.cutieAnswer;
  }
  if (!mark) return null;

  const parts = markParts(mark, options.correctValues ?? [], options.joiner ?? 'or', options.valueShape ?? 'field', options.perControl ?? false);
  if (parts.length === 0) return null;

  const element = document.createElement(placement === 'block' ? 'div' : 'span');
  element.id = id;
  element.className = `cutie-answer-mark cutie-answer-mark--${placement === 'inText' ? 'in-text' : placement}`;
  // A mark that draws key values of its own (see markParts)
  if (parts.some((part) => part instanceof Element && part.classList.contains('cutie-answer-keyed'))) {
    element.classList.add('cutie-answer-mark--keyed');
  }
  element.dataset.answer = mark;
  element.setAttribute('data-cutie-not-label', '');
  element.append(...parts);
  // A description ends with a period, so it doesn't run into the next. It
  // goes inside the last part (the key chip, or the tag alone): after it, a
  // block tag would read "Correct answer ."
  (element.querySelector('.cutie-answer-keyed') ?? element.querySelector('.cutie-answer-tag'))
    ?.appendChild(createPunctuation('.'));

  const described = describes ?? (host && isFocusableHost(host) ? host : undefined);
  if (described) addAriaDescribedBy(described, id);
  return element;
}

/**
 * The parts of a mark: "Correct answer", labelling the thing marked; or,
 * where the thing marked doesn't hold a key value, the key's values as
 * elements of their own, after the label "Correct answer:" ("Correct answer:
 * Philadelphia."), or, in a match slot's shape, labelled after them as an
 * option is ("Philadelphia, Correct answer."). Nothing for a chosen option outside the key: its chosen
 * state says it's the learner's.
 */
function markParts(
  mark: AnswerMark,
  values: (Node | string)[],
  joiner: 'or' | 'and',
  shape: KeyValueShape,
  perControl: boolean
): (Node | string)[] {
  // The learner's value is a key value: the key adds nothing to show, and a
  // per-control mark says the learner's value is correct
  if (mark === 'yours-correct' || mark === 'yours-accepted') {
    return [keyTag(perControl ? CORRECT_TEXT : CORRECT_ANSWER_TEXT)];
  }
  if (values.length === 0) {
    return isKey(mark) ? [keyTag(CORRECT_ANSWER_TEXT)] : [];
  }
  const keyed = document.createElement('span');
  keyed.className = `cutie-answer-keyed cutie-answer-keyed--${shape}`;
  if (shape === 'slot') {
    // As a missed option box: the value, then its label
    keyed.append(...keyValues(values, joiner, shape), createLead(), keyTag(CORRECT_ANSWER_TEXT));
  } else {
    // The label and the values in one chip (see .cutie-answer-keyed); a
    // narrow chip breaks at the space after the label first
    keyed.append(keyTag(`${CORRECT_ANSWER_TEXT}:`), ' ', ...keyValues(values, joiner, shape));
  }
  return [keyed];
}

/** Each value as an element of its own, joined by "or" or "and" (", " between three or more) */
function keyValues(values: (Node | string)[], joiner: 'or' | 'and', shape: KeyValueShape): (Node | string)[] {
  return values.flatMap((value, index) => {
    const box = document.createElement('span');
    box.className = `cutie-answer-value cutie-answer-value--${shape}`;
    box.append(value);
    if (index === 0) return [box];
    const join = document.createElement('span');
    join.className = 'cutie-answer-joiner';
    join.textContent = index === values.length - 1 ? ` ${joiner} ` : ', ';
    return [join, box];
  });
}

/**
 * The comma between a thing and its label, read but not drawn ("1776,
 * Correct answer."), opened by a word joiner so the label never starts a
 * line away from what it labels.
 */
function createLead(options?: { noBreak?: boolean }): HTMLSpanElement {
  const lead = document.createElement('span');
  lead.className = 'cutie-answer-lead';
  lead.setAttribute('data-cutie-not-label', '');
  // The comma is read, not drawn; the space after it is a real one, so it
  // spaces the label from what it labels and, at a line break, collapses
  // instead of indenting the next line. Where nothing else binds the label
  // to what it labels (passage text), it's a no-break space: the label then
  // moves to the next line with the passage's last word, never alone.
  const comma = document.createElement('span');
  comma.className = 'cutie-answer-comma';
  comma.textContent = `${WORD_JOINER},`;
  lead.append(comma, options?.noBreak ? NO_BREAK_SPACE : ' ');
  return lead;
}

/** U+00A0 NO-BREAK SPACE */
const NO_BREAK_SPACE = '\u00a0';

/**
 * Punctuation read but not drawn (spacing does that on screen): zero-size
 * inline text rather than the usual visually hidden box, since an absolutely
 * positioned box is read as a separate chunk ("Correct answer ."), and
 * inline text joins the words around it. These are the one difference
 * between what a mark says and what it shows.
 */
function createPunctuation(text: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'cutie-answer-punctuation';
  span.textContent = text;
  return span;
}

/** "Correct answer", in the key color */
function keyTag(text: string): HTMLSpanElement {
  const tag = document.createElement('span');
  tag.className = 'cutie-answer-tag cutie-answer-tag--key';
  tag.textContent = text;
  return tag;
}

/** U+2060 WORD JOINER: silent and not a space, so no line break */
const WORD_JOINER = '⁠';

/**
 * Place a mark right after what it marks. In running text (an `inText`
 * mark) it's preceded by a comma read but not drawn ("1776, Correct
 * answer."), opened by a word joiner that keeps the mark on the line of what
 * it marks. A control (an inline-block) can break from anything after it, so
 * `anchor` wraps the control and a label that follows it in a span that
 * doesn't wrap: the label keeps its first word on the control's line, and
 * wraps after it. A mark that draws a key value labels that value, not the
 * control, so it binds itself (see markParts) and may start a new line.
 */
export function placeInText(target: Element, mark: HTMLElement, options?: { anchor?: boolean }): void {
  if (!mark.classList.contains('cutie-answer-mark--in-text')) {
    target.after(mark);
    return;
  }
  // A key chip carries its own label and may start a line; any other label
  // outside an anchor (after passage text) is bound to the text before it
  const keyed = mark.querySelector('.cutie-answer-keyed') !== null;
  if (!options?.anchor || keyed) {
    target.after(createLead({ noBreak: !keyed }), mark);
    return;
  }
  const lead = createLead();
  const anchor = document.createElement('span');
  anchor.className = 'cutie-answer-anchor';
  target.replaceWith(anchor);
  anchor.append(target, lead, mark);
  // The sentence's punctuation after the label joins the anchor once the
  // whole item is built (see bindAnchorPunctuation)
}

/** Closing punctuation that belongs with the word before it */
const CLOSING_PUNCTUATION = /^[.,;:!?)\]…»”’]+/u;

/**
 * Move the sentence's closing punctuation right after each anchored label
 * (see placeInText) into the anchor, so it follows the label wherever the
 * anchor wraps and is never stranded at a line start or past the control's
 * edge; and note which in-text key chips punctuation follows. Run once the whole item body is built, when the text after each
 * control is in place. Reading order and the text are unchanged.
 */
export function bindAnchorPunctuation(root: ParentNode): void {
  for (const anchor of root.querySelectorAll('.cutie-answer-anchor')) {
    const next = anchor.nextSibling;
    if (!next || next.nodeType !== Node.TEXT_NODE) continue;
    const match = CLOSING_PUNCTUATION.exec(next.textContent ?? '');
    if (!match) continue;
    next.textContent = (next.textContent ?? '').slice(match[0].length);
    anchor.append(match[0]);
  }
  // An in-text key chip can't break from punctuation after it (the line
  // breaking rules keep them together); it only keeps its trailing space off
  // when punctuation follows (see .cutie-answer-mark--before-punctuation)
  for (const mark of root.querySelectorAll('.cutie-answer-mark--in-text.cutie-answer-mark--keyed')) {
    const next = mark.nextSibling;
    if (next?.nodeType === Node.TEXT_NODE && CLOSING_PUNCTUATION.test(next.textContent ?? '')) {
      mark.classList.add('cutie-answer-mark--before-punctuation');
    }
  }
}

/**
 * Whether a QTI interaction is the only content of its table cell, so its
 * mark goes under it (placement `cell`) rather than in a sentence.
 */
export function isAloneInCell(element: Element): boolean {
  const parent = element.parentElement;
  if (!parent || !['td', 'th'].includes(parent.tagName.toLowerCase())) return false;
  return Array.from(parent.childNodes).every((node) =>
    node === element || (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() === '')
  );
}

export interface InlineAnswerOptions {
  /** The learner gave a value */
  answered: boolean;
  /** The learner's value is a correct value as written */
  matches: boolean;
  /** cutie-core marked the learner's value as accepted by the key (see isAccepted) */
  accepted: boolean;
  /** The correct values as displayed, any one of which is correct */
  correctValues: string[];
  /** `inText` in a sentence (default), `cell` when the control is alone in a table cell (see isAloneInCell) */
  placement?: 'inText' | 'cell';
  /** The shape of the control, which a key value it doesn't hold is drawn in (see KeyValueShape) */
  valueShape?: KeyValueShape;
}

/**
 * Mark an inline control (a text entry, an inline choice, a gap) and create
 * the mark for the caller to place after it (see placeInText):
 * - "Correct answer" when the learner's value is a correct or accepted one
 * - otherwise (a different value, or an empty blank) the key's value as an
 *   element of its own, in the control's shape, then "Correct answer"
 */
export function markInlineAnswer(control: HTMLElement, id: string, options: InlineAnswerOptions): HTMLElement {
  const keeps = options.answered && (options.matches || options.accepted);
  return markAnswer({
    host: control,
    facts: { yours: options.answered, correct: options.matches || !options.answered, accepted: options.accepted },
    placement: options.placement ?? 'inText',
    id,
    correctValues: keeps ? undefined : options.correctValues,
    valueShape: options.valueShape,
    perControl: true,
  }) as HTMLElement;
}

/**
 * Create a correct-answer block: the key's value as an element of its own,
 * in the shape of the learner's response, after the label "Correct answer:",
 * as an inline key chip ("Correct answer: 2x + 6.").
 *
 * @param content - Text, or rendered content (e.g. a cloned label or a list)
 */
function createCorrectAnswer(content: Node | string): HTMLElement {
  const answer = document.createElement('div');
  answer.className = 'cutie-correct-answer';

  // The space is read between the label and the value; it collapses on screen
  const label = keyTag(`${CORRECT_ANSWER_TEXT}: `);
  answer.appendChild(label);

  const value = document.createElement('div');
  value.className = 'cutie-correct-answer__value';
  value.append(content, createPunctuation('.'));
  answer.appendChild(value);

  return answer;
}

export interface CorrectAnswerSummaryOptions {
  /** Id for the summary, so the interaction can reference it via aria-describedby */
  id: string;
  /** Correct-answer content */
  correctAnswer: Node | string | null;
}

/**
 * Create the correct-answer summary for an interaction with no options to mark
 * (an extended text): its correct answer. Returns null when there is none.
 */
export function createCorrectAnswerSummary(options: CorrectAnswerSummaryOptions): HTMLElement | null {
  if (options.correctAnswer === null) return null;

  const summary = document.createElement('div');
  summary.className = 'cutie-correct-answer-summary';
  summary.id = options.id;
  summary.appendChild(createCorrectAnswer(options.correctAnswer));
  return summary;
}

const CORRECT_ANSWER_STYLE_ID = 'cutie-correct-answer-display';

/*
 * Colors: the label uses --cutie-feedback-correct, which promises 4.5:1
 * contrast on --cutie-bg and --cutie-bg-alt; it is the only green. A key
 * value sits in a chip with a solid 1px edge in --cutie-border (the controls'
 * own border color, 4.5:1) and no fill, after its label: the edge, not a
 * fill, sets it apart from the sentence, in every mode, and the label
 * leading it sets it apart from a learner's control. Forced colors draw it
 * unchanged; nothing is styled for them alone. Green never decides anything alone: the words do.
 *
 * Each interaction keeps its own selected look on its hosts; the label, its
 * placement and the key chips are shared here.
 */
const EVALUATION_STYLES = `
  .cutie-answer-mark {
    font-style: normal;
    color: var(--cutie-text);
  }

  /* The label: the same words, weight and color everywhere, never split */
  .cutie-answer-tag--key {
    color: var(--cutie-feedback-correct);
    font-size: 0.875em;
    font-weight: 600;
    line-height: 1.4;
    white-space: nowrap;
  }

  /* On an option box's first line, at its inline end, at the option text's size; the choice interaction places it */
  .cutie-answer-mark--block {
    line-height: 1.5;
  }

  .cutie-answer-mark--block .cutie-answer-tag--key {
    font-size: 1em;
    line-height: 1.5;
  }

  /* Under a slot, or an input in a table cell, centered */
  .cutie-answer-mark--cell {
    display: block;
    margin-top: 0.25em;
    line-height: 1.4;
    text-align: center;
    text-wrap: balance;
  }

  /* Under an inline control in a cell, lined up with the control, at the start */
  :is(input, select, .cutie-inline-required, .cutie-gap, .cutie-inline-choice-value) + .cutie-answer-mark--cell {
    text-align: start;
  }

  /*
   * In running text, right after what it labels, one space away (the
   * lead's), and nothing after it: the sentence's own punctuation follows
   * as it would any word, and the label's color, size and weight keep it
   * apart from the label
   */

  /*
   * A control and its label are one unit: the anchor is an inline block, so
   * where the pair (control, required "*", label) doesn't fit at the end of
   * a line it moves to the next line whole, and the label never starts a
   * line on its own. Only where the pair is wider than a whole line does the
   * label wrap inside it, under the control. It leaves room after it for the
   * sentence's punctuation, which can't break from it, so a "." or "," is
   * never stranded on a line of its own either. A text entry, a gap or a
   * drop-down's value box may take the anchor's full width (WCAG 1.4.10) and
   * wraps its own text inside. The label is one unit (nowrap).
   */
  .cutie-answer-anchor {
    display: inline-block;
    max-width: calc(100% - 0.5em);
    vertical-align: baseline;
  }

  /*
   * (Less the control's own side margins.) Only a max-width here: a
   * percentage minimum would count as zero when the anchor sizes itself to
   * its content, and the control would then wrap away from its label.
   */
  .cutie-answer-anchor :is(.cutie-text-entry-interaction, .cutie-gap, .cutie-inline-choice-value) {
    max-width: calc(100% - 0.5em);
  }

  /*
   * A gap is as wide as its widest choice; on a narrow screen no wider than
   * the item (in container units, not a percentage, so the anchor still
   * sizes to it), so its label and the sentence's punctuation stay beside
   * or under it rather than past the edge
   */
  .cutie-answer-anchor .cutie-gap {
    min-width: min(max(4em, var(--cutie-gap-fill-width, 0px)), 100cqi - 1em);
  }

  /* A required "*" stays on the control's line: the control leaves it room */
  .cutie-inline-required > :is(.cutie-text-entry-interaction, .cutie-gap, .cutie-inline-choice-value) {
    max-width: calc(100% - 1.5em);
  }

  /* Read, not drawn; preserved, so the browser keeps them in the accessible text at a line end */
  .cutie-answer-punctuation,
  .cutie-answer-comma {
    font-size: 0;
    white-space: pre-wrap;
  }

  /* The comma never breaks from what it follows */
  .cutie-answer-comma {
    white-space: pre;
  }

  /*
   * A key value the learner didn't give, in running text: one read-only chip
   * holding its label, "Correct answer:", then the value. A thin solid edge,
   * no fill: a reference, not a control. At the height of the control it stands for,
   * so the line doesn't jump. One box: a short chip moves to the next line
   * whole, a long value wraps inside it.
   */
  .cutie-answer-keyed {
    display: inline-block;
    box-sizing: border-box;
    /* Room after it for the sentence's punctuation, as after an anchor */
    max-width: calc(100% - 0.5em);
    /*
     * A 1px edge in the border color, in every mode: it shows where the key
     * value starts and ends without relying on a fill (which forced colors
     * drop and low contrast hides); its label, first, says what it is.
     * Forced colors draw it as is.
     */
    padding: 0.125em calc(0.5em - 1px);
    border: 1px solid var(--cutie-border);
    border-radius: 3px;
    background-color: transparent;
    color: var(--cutie-text);
    line-height: 1.3;
    white-space: normal;
    overflow-wrap: anywhere;
    vertical-align: baseline;
    /*
     * On its first line's baseline: a key box that wraps (in a narrow item)
     * grows downward, clear of the controls on the line above, instead of
     * upward into them. Browsers without support keep the last line's.
     */
    baseline-source: first;
  }

  /*
   * A normal space's worth after it, as after a learner's control, unless
   * the sentence's punctuation follows it (see bindAnchorPunctuation), which
   * then sits against the chip as after a word
   */
  .cutie-answer-mark--in-text:has(> .cutie-answer-keyed):not(.cutie-answer-mark--before-punctuation) {
    margin-inline-end: 0.25em;
  }

  /* Standing for a gap or a slot, whose border is 2px */
  .cutie-answer-keyed--box {
    padding-block: calc(0.125em + 1px);
    border-radius: 4px;
  }

  /* Without its fill (forced colors), the chip's padding would leave the value floating in gaps */

  /*
   * A block correct answer (an extended text, a formula): the key's value in
   * the same read-only chip, in the shape of the learner's response, after
   * "Correct answer:" at the start of its first line, as in an inline chip
   */
  .cutie-correct-answer {
    display: flex;
    align-items: baseline;
    gap: 0.5em;
    padding: 8px 12px;
    border: 1px solid var(--cutie-border);
    border-radius: 4px;
    background-color: transparent;
    color: var(--cutie-text);
  }

  .cutie-correct-answer__value {
    flex: 1;
    min-width: 0;
  }

  /* At the option box label's size: a block, built like an option box */
  .cutie-correct-answer > .cutie-answer-tag {
    flex: none;
    font-size: 1em;
    line-height: 1.5;
  }

  .cutie-correct-answer__value > :first-child {
    margin-top: 0;
  }

  .cutie-correct-answer__value > :last-child {
    margin-bottom: 0;
  }

  /* Set apart from the response and its hint above: the answer key is a group of its own */
  .cutie-correct-answer-summary {
    margin-top: 1.25em;
    color: var(--cutie-text);
  }

  /* A formula key at the size of the learner's formula (see .cutie-read-only-response) */
  .cutie-correct-answer__value:has(> .cutie-formula-correct-answer) {
    font-size: 1.6rem;
    line-height: 1.4;
  }
`;
