/* spell-checker: ignore hottext hottexts */
/**
 * Correct-answer display: draws each interaction's correct response, which
 * cutie-core adds to the template once an attempt is finished under the
 * `'correctResponse'` level of the showEvaluation delivery option.
 *
 * Draws from what core sent: a `qti-correct-response` in the response
 * declaration, the learner's response as its default value, and core's
 * stamps on how the key grades each of the learner's values (see gradeOf)
 * and what it shows as missing (see keyAnswerOf). The client never judges a
 * value itself. The verdict on the item as a whole (see itemVerdict.ts) is
 * the only statement on the item's score: a grade here only compares one
 * value with the key in its own place.
 *
 * Three signals, each shown one way (see docs/visual-design.md):
 * - Chosen: exactly what the learner saw while answering (a checked input,
 *   a primary-colored border or underline, the value in a control), kept
 *   read only. Each interaction draws it.
 * - Graded: how the key grades a value the learner gave, with the item
 *   verdict's icon (✓, ◐, ✕) and words: "Correct", "Partially correct",
 *   "Incorrect". Where there's room (an option box, a table cell, a match
 *   slot) the words show beside the icon; in running text (an inline
 *   control, a passage span) the icon stands alone and the words are read,
 *   not drawn.
 * - In the answer key: "Correct answer", in green, on what the learner
 *   didn't give: an option, cell or slot the key has, or a key value drawn
 *   as an element of its own (a read-only chip with a solid 1px edge, never
 *   a control) holding "Correct answer:" and the value (in a match column,
 *   a slot-sized box holding the value, labelled "Correct answer" as a
 *   missed option is). So a grade only ever judges the learner's own value,
 *   and "Correct answer" only ever names the key's.
 *
 * Every option or control gets at most one state (see answerMarkOf), set on
 * its host as data-cutie-answer for the interaction's styles to draw:
 *
 * | State             | When                                  | Mark                              |
 * |-------------------|---------------------------------------|-----------------------------------|
 * | `yours-correct`   | chosen, graded correct                | ✓ Correct                         |
 * | `yours-partial`   | chosen, graded partially correct      | ◐ Partially correct (inline: + the key value) |
 * | `yours-incorrect` | chosen, graded incorrect              | ✕ Incorrect (inline: + the key value) |
 * | `yours`           | chosen, not graded                    | none (inline: the key value)      |
 * | `missed`          | in the key's answer, not chosen       | Correct answer (: value)          |
 *
 * Marks are real text, read in reading order, and describe the control they
 * mark when it stays focusable once finished. Hosts with no mark have no
 * description: their native state (checked, pressed, the value) says they're
 * the learner's.
 */
import { addAriaDescribedBy, createPunctuation, removeAriaDescribedBy } from '../../../utils/aria.js';
import { markNotLabel } from '../../contextLabels/index.js';
import type { IdScope } from '../../idScope.js';
import type { StyleManager } from '../../types.js';
import { createFeedbackIcon, FEEDBACK_ICON_STYLES } from '../feedback/feedbackIcons.js';
import { getCorrectResponse, toValueList } from '../responseUtils.js';

/** Visible text of the marks */
export const CORRECT_ANSWER_TEXT = 'Correct answer';

/**
 * How cutie-core's answer key grades a value the learner gave, in its own
 * place (see gradeOf): the best the key gives there, between the best and
 * the worst, or the worst
 */
export type KeyGrade = 'correct' | 'partial' | 'incorrect';

/** The words of each grade, the item verdict's own */
export const GRADE_TEXT: Readonly<Record<KeyGrade, string>> = {
  correct: 'Correct',
  partial: 'Partially correct',
  incorrect: 'Incorrect',
};

/** The stamp core puts on the element holding a value, for each grade */
const GRADE_ATTRIBUTES: Readonly<Record<KeyGrade, string>> = {
  correct: 'data-cutie-key-match',
  partial: 'data-cutie-key-partial',
  incorrect: 'data-cutie-key-mismatch',
};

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
  // The grades' icons (see gradeTag)
  if (styleManager && !styleManager.hasStyle('cutie-feedback-icon')) {
    styleManager.addStyle('cutie-feedback-icon', FEEDBACK_ICON_STYLES);
  }
}

/**
 * What can be said of one option or control once answers are shown: the
 * learner chose it (or, for an inline control, gave a value), with the key's
 * grade for it (see gradeOf; null when core graded nothing); or they didn't,
 * and it is missed when the key shows it as missing (see keyAnswerOf)
 */
export type AnswerFacts =
  | { yours: true; grade: KeyGrade | null }
  | { yours: false; missed: boolean };

/**
 * The one state an option gets, set on its host as data-cutie-answer:
 * - `yours-correct`, `yours-partial`, `yours-incorrect`: chosen, and graded
 * - `yours`: chosen, not graded
 * - `missed`: in the key's answer, not chosen
 * Neither chosen nor in the key has no state.
 */
export type AnswerMark = `yours-${KeyGrade}` | 'yours' | 'missed';

export function answerMarkOf(facts: AnswerFacts): AnswerMark | null {
  if (facts.yours) return facts.grade ? `yours-${facts.grade}` : 'yours';
  return facts.missed ? 'missed' : null;
}

/** The grade a state gives the learner's value, or null */
function gradeIn(mark: AnswerMark): KeyGrade | null {
  return mark.startsWith('yours-') ? (mark.slice('yours-'.length) as KeyGrade) : null;
}

/**
 * The facts for an option (a choice, a hottext) of a finished attempt: the
 * learner's is graded by core's stamp on the option's QTI element (see
 * gradeOf), and one they didn't choose is missed when core shows it as
 * missing from the interaction (see keyAnswerOf), or, without core's pick,
 * when the correct response has it.
 */
export function optionAnswerFacts(
  identifier: string,
  chosen: boolean,
  correctResponse: readonly string[],
  holder: Element | undefined,
  keyAnswer: readonly string[] | null
): AnswerFacts {
  if (chosen) return { yours: true, grade: gradeOf(holder) };
  return { yours: false, missed: (keyAnswer ?? correctResponse).includes(identifier) };
}

/**
 * How the answer key grades a value the learner gave, from cutie-core's
 * stamps on the element holding it (data-cutie-key-match,
 * data-cutie-key-partial, data-cutie-key-mismatch). Core grades, so text is
 * compared as scoring compares it; the client never judges a value. An
 * empty stamp grades the one value its holder holds; a match target's list
 * the sources they grade there, so give `value` to ask about one of them.
 *
 * Null when no stamp grades the value: core couldn't read the key there, or
 * the template comes from a server that doesn't grade. Then nothing is
 * judged.
 */
export function gradeOf(holder: Element | null | undefined, value?: string): KeyGrade | null {
  if (!holder) return null;
  for (const grade of Object.keys(GRADE_ATTRIBUTES) as KeyGrade[]) {
    const stamp = holder.getAttribute(GRADE_ATTRIBUTES[grade]);
    if (stamp === null) continue;
    if (stamp.trim() === '') return grade;
    if (value !== undefined && stamp.trim().split(/\s+/).includes(value)) return grade;
  }
  return null;
}

/**
 * The values cutie-core picked to show at a holder as missing from the
 * learner's answer (data-cutie-key-answer), as identifiers: none when
 * nothing is missing. Where the key allows more than one way to fill an
 * interaction, these avoid showing as missing a value the learner already
 * gave elsewhere, or one an accepted value stands in for. Null without a
 * stamp (an interaction core doesn't pick for, or a template from an older
 * core): show the correct response.
 */
export function keyAnswerOf(holder: Element | null | undefined): string[] | null {
  const stamp = holder?.getAttribute('data-cutie-key-answer');
  if (stamp === null || stamp === undefined) return null;
  return stamp.split(/\s+/).filter(Boolean);
}

/**
 * Where a mark goes:
 * - `block`: in an option box, at its bottom inline-end corner (a choice)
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
  /** The ids of the mark and its grade (see markIds) */
  ids: MarkIds;
  /**
   * The key's values, where the thing marked doesn't show them itself (an
   * inline control, a match column): each drawn as an element of its own,
   * then labelled "Correct answer", by any mark but `yours-correct`
   */
  correctValues?: (Node | string)[];
  /** How the values join: "or" for alternatives (default), "and" for values all needed */
  joiner?: 'or' | 'and';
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

/** A mark's id, and its grade's */
export interface MarkIds {
  mark: string;
  grade: string;
}

/**
 * The ids of a mark, from parts unique to it in the item: a literal kind,
 * then identifiers (see IdScope.id)
 */
export function markIds(ids: IdScope, ...parts: string[]): MarkIds {
  return { mark: ids.id(...parts), grade: ids.id(...parts, 'grade') };
}

/**
 * The ids of an interaction's nth mark
 */
export function answerMarkIds(ids: IdScope, responseIdentifier: string, index: number | string): MarkIds {
  return markIds(ids, 'answer', responseIdentifier, String(index));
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
 * control (see markNotLabel).
 */
export function markAnswer(options: MarkAnswerOptions): HTMLElement | null {
  const { host, describes, facts, placement, ids } = options;
  const mark = answerMarkOf(facts);
  if (host) {
    if (mark) host.dataset.cutieAnswer = mark;
    else delete host.dataset.cutieAnswer;
  }
  if (!mark) return null;

  const parts = markParts(mark, options.correctValues ?? [], options.joiner ?? 'or', options.valueShape ?? 'field', placement, ids.grade);
  if (parts.length === 0) return null;

  const element = document.createElement(placement === 'block' ? 'div' : 'span');
  element.id = ids.mark;
  element.className = `cutie-answer-mark cutie-answer-mark--${placement === 'inText' ? 'in-text' : placement}`;
  // A mark that draws key values of its own (see markParts)
  if (parts.some((part) => part instanceof Element && part.classList.contains('cutie-answer-keyed'))) {
    element.classList.add('cutie-answer-mark--keyed');
  }
  element.dataset.answer = mark;
  markNotLabel(element);
  element.append(...parts);
  // A description ends with a period, so it doesn't run into the next. It
  // goes inside the last part (the key chip, or the grade or tag alone):
  // after it, a block tag would read "Correct answer ."
  const last = element.querySelector('.cutie-answer-keyed')
    ?? element.querySelector('.cutie-answer-grade__text')
    ?? element.querySelector('.cutie-answer-tag');
  last?.appendChild(createPunctuation('.'));

  const described = describes ?? (host && isFocusableHost(host) ? host : undefined);
  if (described) addAriaDescribedBy(described, ids.mark);
  return element;
}

/**
 * The parts of a mark: the grade of the learner's value (see gradeTag), and
 * then, where the thing marked doesn't hold a key value, the key's values
 * as elements of their own, after the label "Correct answer:" ("Correct
 * answer: Philadelphia."), or, in a match slot's shape, labelled after them
 * as an option is ("Philadelphia, Correct answer."). A missed option, cell
 * or slot that shows itself is labelled "Correct answer". Nothing for a
 * chosen option core didn't grade: its chosen state says it's the
 * learner's.
 */
function markParts(
  mark: AnswerMark,
  values: (Node | string)[],
  joiner: 'or' | 'and',
  shape: KeyValueShape,
  placement: MarkPlacement,
  gradeId: string
): (Node | string)[] {
  const grade = gradeIn(mark);
  const graded = grade ? [gradeTag(grade, { iconOnly: placement === 'inText', id: gradeId })] : [];
  // A correct value is a key value: the key adds nothing to show
  if (grade === 'correct' || values.length === 0) {
    return mark === 'missed' ? [keyTag(CORRECT_ANSWER_TEXT)] : graded;
  }
  const keyed = document.createElement('span');
  keyed.className = `cutie-answer-keyed cutie-answer-keyed--${shape}`;
  if (shape === 'slot') {
    // As a missed option box: its label, read first ("Correct answer,
    // Source 1"), then the value (drawn label last: see the match styles)
    keyed.append(keyTag(CORRECT_ANSWER_TEXT), createLead(), ...keyValues(values, joiner, shape));
  } else {
    // The label and the values in one chip (see .cutie-answer-keyed); a
    // narrow chip breaks at the space after the label first
    keyed.append(keyTag(`${CORRECT_ANSWER_TEXT}:`), ' ', ...keyValues(values, joiner, shape));
  }
  // The grade, then the key's value: a comma read between them
  graded[0]?.querySelector('.cutie-answer-grade__text')?.append(createPunctuation(', '));
  return [...graded, keyed];
}

/**
 * A grade: the item verdict's icon and its words. The icon is decorative;
 * the words say it. In running text (`iconOnly`) the words are read but not
 * drawn, visually hidden as the verdict icon's label is.
 */
function gradeTag(grade: KeyGrade, options: { iconOnly: boolean; id: string }): HTMLSpanElement {
  const tag = document.createElement('span');
  tag.id = options.id;
  tag.className = `cutie-answer-tag cutie-answer-grade cutie-answer-grade--${grade}`;
  if (options.iconOnly) tag.classList.add('cutie-answer-grade--icon-only');
  tag.dataset.grade = grade;

  const text = document.createElement('span');
  text.className = 'cutie-answer-grade__text';
  text.textContent = GRADE_TEXT[grade];
  tag.append(createFeedbackIcon(grade, { decorative: true }), text);
  return tag;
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
 * Correct answer.", or label first in a slot: "Correct answer, Source 1."), opened by a word joiner so the label never starts a
 * line away from what it labels.
 */
function createLead(options?: { noBreak?: boolean }): HTMLSpanElement {
  const lead = document.createElement('span');
  lead.className = 'cutie-answer-lead';
  markNotLabel(lead);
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
 * Place a mark right after what it marks (passage text). In running text
 * (an `inText` mark) it's preceded by a comma read but not drawn ("1776,
 * Correct."), opened by a word joiner that keeps the mark on the line of
 * what it marks. A mark that draws a key value labels that value, not the
 * text, so it binds itself (see markParts) and may start a new line.
 */
export function placeInText(target: Element, mark: HTMLElement): void {
  if (!mark.classList.contains('cutie-answer-mark--in-text')) {
    target.after(mark);
    return;
  }
  const keyed = mark.querySelector('.cutie-answer-keyed') !== null;
  target.after(createLead({ noBreak: !keyed }), mark);
}

/**
 * Combine an inline control's read-only value (a value box, a gap) and its
 * mark into one box, outlined as a field: the grade's icon, the learner's
 * value, then, where the key has another value, a slim divider and
 * "Correct answer: …" ("✓ 1776", "✕ Boston | Correct answer:
 * Philadelphia"); for an empty blank, "Correct answer: …" alone. The value
 * stays the focusable, named element the grade and the key describe ("Boston,
 * Incorrect, Correct answer: Philadelphia."), and in reading order the
 * grade's words come first ("Incorrect, Boston, …"); the box shows its
 * focus. The box is one unit in the sentence: it moves to the next line
 * whole, and its text wraps inside its outline when wider than the line.
 */
export function combineInText(value: HTMLElement, mark: HTMLElement | null): void {
  const box = document.createElement('span');
  box.className = 'cutie-answer-combined';
  if (value.dataset.cutieAnswer === 'missed') box.classList.add('cutie-answer-combined--empty');
  value.replaceWith(box);
  value.classList.add('cutie-answer-combined__value');

  // The grade leads the box, read before the value: its period becomes a comma
  const grade = mark?.querySelector<HTMLElement>('.cutie-answer-grade');
  if (grade) {
    const punctuation = grade.querySelector('.cutie-answer-punctuation');
    if (punctuation) punctuation.textContent = ',';
    else grade.querySelector('.cutie-answer-grade__text')?.append(createPunctuation(','));
    markNotLabel(grade);
    box.append(grade, ' ');
  }
  box.append(value);

  // The rest of the mark, the key's value, after the divider
  const keeps = mark !== null && mark.childNodes.length > 0;
  if (mark) {
    removeAriaDescribedBy(value, mark.id);
    if (grade) addAriaDescribedBy(value, grade.id);
    if (keeps) addAriaDescribedBy(value, mark.id);
  }
  if (!keeps) return;
  const key = document.createElement('span');
  key.className = 'cutie-answer-combined__key';
  markNotLabel(key);
  key.append(mark);
  box.append(createLead(), key);
}

export interface InlineAnswerOptions {
  /** The learner gave a value */
  answered: boolean;
  /** How the key grades the learner's value (see gradeOf), null when it doesn't */
  grade: KeyGrade | null;
  /** The correct values as displayed, any one of which is correct */
  correctValues: string[];
  /** The shape of the control, which a key value it doesn't hold is drawn in (see KeyValueShape) */
  valueShape?: KeyValueShape;
}

/**
 * Mark an inline control (a text entry, an inline choice, a gap) and create
 * the mark for the caller to combine with it (see combineInText):
 * - the grade of the learner's value, its icon alone (see gradeTag)
 * - unless it is correct (or an empty blank), "Correct answer:" and the
 *   key's value as an element of its own, in the control's shape
 */
export function markInlineAnswer(control: HTMLElement, ids: MarkIds, options: InlineAnswerOptions): HTMLElement | null {
  return markAnswer({
    host: control,
    facts: options.answered ? { yours: true, grade: options.grade } : { yours: false, missed: true },
    placement: 'inText',
    ids,
    correctValues: options.correctValues,
    valueShape: options.valueShape,
  });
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
 * contrast on --cutie-bg and --cutie-bg-alt; it is the only green. A grade's
 * words and icon take its verdict color, each a text color by the theme
 * contract (see ThemeOptions): --cutie-feedback-correct,
 * --cutie-feedback-info for partially correct, --cutie-feedback-incorrect. A key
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

  /* A label, a grade or "Correct answer": the same size and weight everywhere, never split */
  .cutie-answer-tag {
    font-size: 0.875em;
    font-weight: 600;
    line-height: 1.4;
    white-space: nowrap;
  }

  /* "Correct answer": the key's green */
  .cutie-answer-tag--key {
    color: var(--cutie-feedback-correct);
  }

  /*
   * A grade: the item verdict's icon and its words, both in the grade's
   * color (see FEEDBACK_ICON_STYLES). The icon never says it alone: the
   * words are always there, drawn or read.
   */
  .cutie-answer-grade--correct {
    color: var(--cutie-feedback-correct);
  }

  .cutie-answer-grade--partial {
    color: var(--cutie-feedback-info);
  }

  .cutie-answer-grade--incorrect {
    color: var(--cutie-feedback-incorrect);
  }

  .cutie-answer-grade > .cutie-feedback-icon {
    display: inline;
    margin-inline-end: 0.25em;
  }

  /* Centered on the words' capitals: a 1em icon dropped below the baseline, not nudged (as the verdict's) */
  .cutie-answer-grade .cutie-feedback-icon__svg {
    vertical-align: -0.15em;
    transform: none;
  }

  /*
   * In running text the icon stands alone; the words are read, not drawn,
   * hidden as the verdict icon's own label is (see .cutie-feedback-sr-text)
   */
  .cutie-answer-grade--icon-only > .cutie-feedback-icon {
    margin-inline-end: 0;
  }

  .cutie-answer-grade--icon-only > .cutie-answer-grade__text {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  /* In an option box, at its bottom inline-end corner, at the option text's size; the choice interaction places it */
  .cutie-answer-mark--block {
    line-height: 1.5;
  }

  .cutie-answer-mark--block .cutie-answer-tag {
    font-size: 1em;
    line-height: 1.5;
  }

  /* Under a slot or a table cell's control, centered */
  .cutie-answer-mark--cell {
    display: block;
    margin-top: 0.25em;
    line-height: 1.4;
    text-align: center;
    text-wrap: balance;
  }

  /*
   * In running text, right after what it labels, one space away (the
   * lead's), and nothing after it: the sentence's own punctuation follows
   * as it would any word, and the label's color, size and weight keep it
   * apart from the label
   */

  /*
   * A control's value and its mark in one box (see combineInText), outlined
   * as a field, the same for every inline control (a text entry, a
   * drop-down, a gap). An inline block: where it doesn't fit at the end of a
   * line it moves to the next line whole, and inside it the value and the
   * mark run as text, wrapping within the outline (and leaving room for a
   * required "*"). The sentence's punctuation after it may break onto the
   * next line. On its first line's baseline, so a box that wraps grows
   * downward, clear of the line above.
   */
  .cutie-answer-combined {
    display: inline-block;
    box-sizing: border-box;
    max-width: calc(100% - 0.5em);
    margin: 0 0.25em;
    padding: 0.125em 0.5em;
    border: 1px solid var(--cutie-border);
    border-radius: 3px;
    background-color: var(--cutie-bg);
    color: var(--cutie-text);
    line-height: 1.4;
    white-space: normal;
    overflow-wrap: anywhere;
    vertical-align: baseline;
    baseline-source: first;
  }

  .cutie-inline-required > .cutie-answer-combined {
    max-width: calc(100% - 1.5em);
  }

  .cutie-answer-combined:has(> .cutie-answer-combined__value:focus-visible) {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  /*
   * The value gives its own box, type and states up to the combined one: it
   * is text in it, with no hover or pressed look (a gap's included)
   */
  .cutie-item-container .cutie-answer-combined > .cutie-answer-combined__value,
  .cutie-item-container .cutie-answer-combined > .cutie-answer-combined__value:is(:hover, :active) {
    position: static;
    display: inline;
    width: auto;
    min-width: 0;
    max-width: none;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    outline: none;
    transform: none;
    font-weight: inherit;
    line-height: inherit;
    cursor: default;
  }

  /* The divider: a slim line at the mark's start, wherever on a line the mark starts */
  .cutie-answer-combined__key {
    margin-inline-start: 0.5em;
    padding-inline-start: 0.5em;
    border-inline-start: 1px solid var(--cutie-border);
  }

  /* An empty blank: the box holds the mark alone (the value stays, empty, to take focus) */
  .cutie-answer-combined--empty {
    position: relative;
  }

  .cutie-item-container .cutie-answer-combined--empty > .cutie-answer-combined__value {
    position: absolute;
    inset: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .cutie-answer-combined--empty > .cutie-answer-combined__key {
    margin: 0;
    padding: 0;
    border: 0;
  }

  .cutie-answer-combined .cutie-inline-value:empty::before {
    content: none;
  }

  /* The lead (", ") is read between value and mark, not drawn: the divider separates them */
  .cutie-answer-combined > .cutie-answer-lead {
    font-size: 0;
  }

  /* The mark is text in the box, not a chip of its own */
  .cutie-answer-combined .cutie-answer-mark {
    margin: 0;
  }

  .cutie-answer-combined .cutie-answer-keyed {
    display: inline;
    max-width: none;
    padding: 0;
    border: 0;
    line-height: inherit;
  }

  /*
   * Read, not drawn; preserved, so the browser keeps it in the accessible
   * text at a line end, and never broken from what it follows (as
   * createPunctuation's period)
   */
  .cutie-answer-comma {
    font-size: 0;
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
