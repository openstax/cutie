import { describe, expect, it } from 'vitest';
import { createIdScope } from '../../idScope.js';
import { DefaultStyleManager } from '../../styleManager.js';
import {
  answerMarkOf,
  cloneLabel,
  combineInText,
  createCorrectAnswerSummary,
  gradeOf,
  type InlineAnswerOptions,
  markAnswer,
  markInlineAnswer,
  parseDirectedPair,
  placeInText,
  readCorrectResponse,
} from './correctAnswerDisplay.js';

function parse(html: string): Document {
  return new DOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html');
}

/** A fixed id scope, so marks have known ids: parts ['m'] give 't:m' */
const ids = createIdScope('t');

describe('readCorrectResponse', () => {
  it('returns null when no correct response is present', () => {
    const doc = parse(`
      <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier">
        <qti-default-value><qti-value>A</qti-value></qti-default-value>
      </qti-response-declaration>
      <qti-choice-interaction response-identifier="R1"></qti-choice-interaction>
    `);
    const el = doc.querySelector('qti-choice-interaction')!;
    expect(readCorrectResponse(el, 'R1')).toBeNull();
  });

  it('reads the correct response without confusing it with the default value', () => {
    const doc = parse(`
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="identifier">
        <qti-default-value><qti-value>B</qti-value></qti-default-value>
        <qti-correct-response><qti-value>A</qti-value><qti-value>C</qti-value></qti-correct-response>
      </qti-response-declaration>
      <qti-choice-interaction response-identifier="R1"></qti-choice-interaction>
    `);
    const el = doc.querySelector('qti-choice-interaction')!;
    expect(readCorrectResponse(el, 'R1')).toEqual(['A', 'C']);
  });

  it('registers shared styles only when there is something to draw', () => {
    const declaration = (correct: string) => `
      <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier">${correct}</qti-response-declaration>
      <qti-choice-interaction response-identifier="R1"></qti-choice-interaction>`;
    const styleManager = new DefaultStyleManager();

    const without = parse(declaration('')).querySelector('qti-choice-interaction')!;
    readCorrectResponse(without, 'R1', styleManager);
    expect(styleManager.hasStyle('cutie-correct-answer-display')).toBe(false);

    const withCorrect = parse(declaration('<qti-correct-response><qti-value>A</qti-value></qti-correct-response>'))
      .querySelector('qti-choice-interaction')!;
    readCorrectResponse(withCorrect, 'R1', styleManager);
    expect(styleManager.hasStyle('cutie-correct-answer-display')).toBe(true);
  });
});

describe('parseDirectedPair', () => {
  it('splits source and target', () => {
    expect(parseDirectedPair('S1 T2')).toEqual({ source: 'S1', target: 'T2' });
    expect(parseDirectedPair('  S1   T2 ')).toEqual({ source: 'S1', target: 'T2' });
  });

  it('rejects malformed values', () => {
    expect(parseDirectedPair('S1')).toBeNull();
    expect(parseDirectedPair('S1 T2 X')).toBeNull();
    expect(parseDirectedPair('')).toBeNull();
  });
});

describe('the correct-answer block', () => {
  it('labels the key value "Correct answer:" before it, with no check, read as "Correct answer: …."', () => {
    const answer = createCorrectAnswerSummary({ id: 'e', correctAnswer: 'Paris' })!.firstElementChild!;
    const [label, value] = Array.from(answer.children);
    expect(label!.classList.contains('cutie-answer-tag--key')).toBe(true);
    expect(value!.classList.contains('cutie-correct-answer__value')).toBe(true);
    expect(value!.textContent).toBe('Paris.');
    expect(answer.querySelector('svg')).toBeNull();
    expect(answer.textContent!.replace('⁠', '')).toBe('Correct answer: Paris.');
  });
});

/**
 * The text a screen reader reads from an element in reading order: its text,
 * leaving out what is aria-hidden, and the silent word joiner.
 */
function spokenText(node: Node): string {
  if (node instanceof Element && node.getAttribute('aria-hidden') === 'true') return '';
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace('⁠', '');
  return Array.from(node.childNodes).map(spokenText).join('');
}

describe('answerMarkOf', () => {
  it('gives each state one mark', () => {
    expect(answerMarkOf({ yours: true, grade: 'correct' })).toBe('yours-correct');
    expect(answerMarkOf({ yours: true, grade: 'partial' })).toBe('yours-partial');
    expect(answerMarkOf({ yours: true, grade: 'incorrect' })).toBe('yours-incorrect');
    expect(answerMarkOf({ yours: true, grade: null })).toBe('yours');
    expect(answerMarkOf({ yours: false, missed: true })).toBe('missed');
    expect(answerMarkOf({ yours: false, missed: false })).toBeNull();
  });
});

describe('gradeOf', () => {
  const holder = (attributes: Record<string, string>) => {
    const element = document.createElement('qti-gap');
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  };

  it('reads each of core\'s grade stamps, empty for the one value its holder holds', () => {
    expect(gradeOf(holder({ 'data-cutie-key-match': '' }))).toBe('correct');
    expect(gradeOf(holder({ 'data-cutie-key-partial': '' }))).toBe('partial');
    expect(gradeOf(holder({ 'data-cutie-key-mismatch': '' }))).toBe('incorrect');
  });

  it('finds a value in the stamp that lists it, on a holder of several values', () => {
    const target = holder({ 'data-cutie-key-match': 'S1', 'data-cutie-key-partial': 'S2', 'data-cutie-key-mismatch': 'S3 S4' });
    expect(gradeOf(target, 'S1')).toBe('correct');
    expect(gradeOf(target, 'S2')).toBe('partial');
    expect(gradeOf(target, 'S4')).toBe('incorrect');
    expect(gradeOf(target, 'S5')).toBeNull();
  });

  it('grades nothing without a stamp, whatever the correct response says: the client never judges', () => {
    expect(gradeOf(holder({}))).toBeNull();
    expect(gradeOf(null)).toBeNull();
    expect(gradeOf(holder({ 'data-cutie-key-mismatch': 'S1' }))).toBeNull();
  });
});

describe('markAnswer', () => {
  const mark = (facts: Parameters<typeof answerMarkOf>[0], placement: 'block' | 'cell' | 'inText' = 'block') => {
    const host = document.createElement('div');
    const input = document.createElement('input');
    const element = markAnswer({ host, describes: input, facts, placement, ids, idParts: ['m'] });
    return { host, input, element };
  };

  it('grades a chosen option in the verdict\'s words, and labels a missed one "Correct answer"', () => {
    expect(spokenText(mark({ yours: true, grade: 'correct' }).element!)).toBe('Correct.');
    expect(spokenText(mark({ yours: true, grade: 'partial' }).element!)).toBe('Partially correct.');
    expect(spokenText(mark({ yours: true, grade: 'incorrect' }).element!)).toBe('Incorrect.');
    expect(spokenText(mark({ yours: false, missed: true }).element!)).toBe('Correct answer.');
  });

  it('draws the verdict\'s icon beside a grade, decorative, and none beside "Correct answer"', () => {
    for (const grade of ['correct', 'partial', 'incorrect'] as const) {
      const { element } = mark({ yours: true, grade });
      const tag = element!.querySelector('.cutie-answer-grade')!;
      expect(tag.querySelector(`.cutie-feedback-icon--${grade} svg`)!.getAttribute('aria-hidden')).toBe('true');
      expect(tag.querySelector('.cutie-feedback-sr-text')).toBeNull();
    }
    expect(mark({ yours: false, missed: true }).element!.querySelector('svg')).toBeNull();
  });

  it('shows a grade\'s words beside its icon where there is room, and only reads them in running text', () => {
    expect(mark({ yours: true, grade: 'incorrect' }, 'block').element!
      .querySelector('.cutie-answer-grade--icon-only')).toBeNull();
    expect(mark({ yours: true, grade: 'incorrect' }, 'cell').element!
      .querySelector('.cutie-answer-grade--icon-only')).toBeNull();
    const inText = mark({ yours: true, grade: 'incorrect' }, 'inText').element!;
    expect(inText.querySelector('.cutie-answer-grade--icon-only')).not.toBeNull();
    expect(spokenText(inText)).toBe('Incorrect.');
  });

  it('gives a chosen option core didn\'t grade its state but no words and no description', () => {
    const { host, input, element } = mark({ yours: true, grade: null });
    expect(element).toBeNull();
    expect(host.dataset.cutieAnswer).toBe('yours');
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('never hides the mark', () => {
    const { element } = mark({ yours: true, grade: 'incorrect' });
    expect(element!.hasAttribute('aria-hidden')).toBe(false);
  });

  it('puts the closing period inside the last words, so a block tag doesn\'t read "Correct answer ."', () => {
    for (const placement of ['block', 'cell', 'inText'] as const) {
      const missed = mark({ yours: false, missed: true }, placement).element!.lastElementChild!;
      expect(missed.classList.contains('cutie-answer-tag')).toBe(true);
      expect(missed.lastChild!.textContent).toBe('.');
      const graded = mark({ yours: true, grade: 'partial' }, placement).element!.querySelector('.cutie-answer-grade__text')!;
      expect(graded.lastChild!.textContent).toBe('.');
    }
  });

  it('is never label text for a neighboring control', () => {
    expect(mark({ yours: true, grade: 'correct' }).element!.hasAttribute('data-cutie-not-label')).toBe(true);
  });

  it('describes a focusable host by default, and never a select', () => {
    const focusable = document.createElement('span');
    focusable.tabIndex = 0;
    markAnswer({ host: focusable, facts: { yours: true, grade: 'correct' }, placement: 'inText', ids, idParts: ['h'] });
    expect(focusable.getAttribute('aria-describedby')).toBe('t:h');

    const select = document.createElement('select');
    markAnswer({ host: select, facts: { yours: true, grade: 'correct' }, placement: 'inText', ids, idParts: ['s'] });
    expect(select.hasAttribute('aria-describedby')).toBe(false);

    const plain = document.createElement('span');
    markAnswer({ host: plain, facts: { yours: true, grade: 'correct' }, placement: 'inText', ids, idParts: ['p'] });
    expect(plain.hasAttribute('aria-describedby')).toBe(false);
  });

  it('sets the state on its host and describes a focusable control', () => {
    const { host, input, element } = mark({ yours: false, missed: true });
    expect(host.dataset.cutieAnswer).toBe('missed');
    expect(element!.id).toBe('t:m');
    expect(input.getAttribute('aria-describedby')).toBe('t:m');
    expect(mark({ yours: true, grade: 'incorrect' }).host.dataset.cutieAnswer).toBe('yours-incorrect');
  });

  it('says nothing about an option that is neither chosen nor in the key', () => {
    const { host, input, element } = mark({ yours: false, missed: false });
    expect(element).toBeNull();
    expect(host.dataset.cutieAnswer).toBeUndefined();
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('sets an in-text mark without parentheses, ending in a period read but not drawn', () => {
    const { element } = mark({ yours: false, missed: true }, 'inText');
    expect(element!.textContent).toBe('Correct answer.');
    expect(element!.lastElementChild!.lastElementChild!.classList.contains('cutie-answer-punctuation')).toBe(true);
  });

  it('labels the key values, then draws each as an element of its own, joined by "or" or "and"', () => {
    const values = (joiner?: 'or' | 'and', list = ['A', 'B', 'C'], valueShape?: 'field' | 'box' | 'slot') =>
      markAnswer({ facts: { yours: false, missed: true }, placement: 'cell', ids, idParts: ['v'], correctValues: list, joiner, valueShape })!;
    const or = values();
    expect(spokenText(or)).toBe('Correct answer: A, B or C.');
    expect(Array.from(or.querySelectorAll('.cutie-answer-value')).map((value) => value.textContent)).toEqual(['A', 'B', 'C']);
    // The label comes first, "Correct answer:", and the period read but not drawn ends the chip
    const keyed = or.querySelector('.cutie-answer-keyed')!;
    expect(keyed.firstElementChild!.classList.contains('cutie-answer-tag')).toBe(true);
    expect(keyed.firstElementChild!.textContent).toBe('Correct answer:');
    expect(keyed.lastElementChild!.classList.contains('cutie-answer-punctuation')).toBe(true);
    expect(spokenText(values('and', ['A', 'B']))).toBe('Correct answer: A and B.');
    // The label stays outside the values
    expect(or.querySelector('.cutie-answer-value .cutie-answer-tag')).toBeNull();
    const img = document.createElement('img');
    const rich = values('and', [img as unknown as string, 'B']);
    expect(rich.querySelector('.cutie-answer-value img')).toBe(img);
    // Each value takes the shape of the control it stands for
    expect(or.querySelector('.cutie-answer-value--field')).not.toBeNull();
    expect(values('or', ['A'], 'box').querySelector('.cutie-answer-value--box')).not.toBeNull();
    // A slot's key value is an option of its own: its label, read first, then the value, with no colon
    const slot = values('or', ['A'], 'slot');
    expect(spokenText(slot)).toBe('Correct answer, A.');
    expect(slot.querySelector('.cutie-answer-tag')!.textContent).toBe('Correct answer');
  });

  it('never says "Your answer", and keeps grades and "Correct answer" apart', () => {
    for (const facts of [
      { yours: true, grade: 'correct' },
      { yours: true, grade: 'incorrect' },
      { yours: false, missed: true },
    ] as const) {
      expect(mark(facts).element!.textContent).not.toMatch(/wrong|right\b|your answer|accepted|not the/i);
    }
    expect(mark({ yours: true, grade: 'correct' }).element!.textContent).not.toMatch(/answer/i);
  });
});

describe('markInlineAnswer', () => {
  const inline = (options: Partial<InlineAnswerOptions>) => {
    const input = document.createElement('input');
    const element = markInlineAnswer(input, ids, ['e'], {
      answered: true, grade: 'incorrect', correctValues: ['York'], ...options,
    })!;
    return { input, element };
  };

  it('grades a correct value with no correct value beside it', () => {
    const { input, element } = inline({ grade: 'correct' });
    expect(spokenText(element)).toBe('Correct.');
    expect(element.querySelector('.cutie-answer-value')).toBeNull();
    expect(element.querySelector('.cutie-answer-grade--icon-only')).not.toBeNull();
    expect(input.dataset.cutieAnswer).toBe('yours-correct');
  });

  it('grades a partially correct or incorrect value, then draws the correct value after its label', () => {
    expect(spokenText(inline({}).element)).toBe('Incorrect, Correct answer: York.');
    expect(spokenText(inline({ grade: 'partial' }).element)).toBe('Partially correct, Correct answer: York.');
    expect(inline({}).input.dataset.cutieAnswer).toBe('yours-incorrect');
    expect(inline({}).element.querySelector('.cutie-answer-value')!.textContent).toBe('York');
  });

  it('draws only the correct value after a value core didn\'t grade', () => {
    const { input, element } = inline({ grade: null });
    expect(spokenText(element)).toBe('Correct answer: York.');
    expect(element.querySelector('.cutie-answer-grade')).toBeNull();
    expect(input.dataset.cutieAnswer).toBe('yours');
  });

  it('holds the label, then a space, then the value, in one chip', () => {
    const { element } = inline({});
    const keyed = element.querySelector('.cutie-answer-keyed')!;
    const [tag, value] = Array.from(keyed.children);
    expect(tag!.classList.contains('cutie-answer-tag')).toBe(true);
    expect(tag!.nextSibling!.textContent).toBe(' ');
    expect(value!.classList.contains('cutie-answer-value')).toBe(true);
  });

  it('gives only the correct value for an empty blank', () => {
    const { input, element } = inline({ answered: false, grade: null });
    expect(spokenText(element)).toBe('Correct answer: York.');
    expect(input.dataset.cutieAnswer).toBe('missed');
  });

  it('joins alternative correct values with "or"', () => {
    const { element } = inline({ correctValues: ['York', 'Lancaster'] });
    expect(spokenText(element.querySelector('.cutie-answer-keyed')!)).toBe('Correct answer: York or Lancaster.');
  });

  it('describes the control it marks, which stays focusable', () => {
    const { input, element } = inline({});
    expect(input.getAttribute('aria-describedby')).toBe(element.id);
  });

  /** A value box in a sentence, and its mark */
  const inSentence = (before: string, value: string, after: string, options: Partial<InlineAnswerOptions>) => {
    const p = document.createElement('p');
    const box = document.createElement('span');
    box.tabIndex = 0;
    box.textContent = value;
    p.append(before, box, after);
    const element = markInlineAnswer(box, ids, ['e'], {
      answered: value !== '', grade: value === '' ? null : 'incorrect', correctValues: ['York'], ...options,
    });
    return { p, box, element };
  };

  it('leads the box with a correct value\'s icon, its words read first, and draws no divider', () => {
    const { p, box, element } = inSentence('', 'York', '.', { grade: 'correct' });
    combineInText(box, element);
    const combined = p.firstElementChild!;
    expect(combined.classList.contains('cutie-answer-combined')).toBe(true);
    // The box itself is no label text boundary: its parts are (the grade),
    // and the value is the control's own
    expect(combined.hasAttribute('data-cutie-not-label')).toBe(false);
    const [grade, value] = Array.from(combined.children);
    expect(grade!.classList.contains('cutie-answer-grade--correct')).toBe(true);
    expect(grade!.hasAttribute('data-cutie-not-label')).toBe(true);
    expect(value).toBe(box);
    expect(combined.children).toHaveLength(2);
    expect(box.classList.contains('cutie-answer-combined__value')).toBe(true);
    // Read in order: "Correct, York", and the grade alone describes the value
    expect(spokenText(combined)).toBe('Correct, York');
    expect(box.getAttribute('aria-describedby')).toBe(grade!.id);
    // The sentence's punctuation stays in the sentence, free to break onto the next line
    expect(combined.nextSibling!.textContent).toBe('.');
  });

  it('leads with the grade and holds the key\'s value after a divider when the learner\'s value isn\'t correct', () => {
    const wrong = inSentence('', 'Leeds', '.', {});
    combineInText(wrong.box, wrong.element);
    const combined = wrong.p.querySelector('.cutie-answer-combined')!;
    const [grade, value, lead, key] = Array.from(combined.children);
    expect(grade!.classList.contains('cutie-answer-grade--incorrect')).toBe(true);
    expect(value).toBe(wrong.box);
    expect(lead!.classList.contains('cutie-answer-lead')).toBe(true);
    expect(key!.classList.contains('cutie-answer-combined__key')).toBe(true);
    expect(spokenText(combined)).toBe('Incorrect, Leeds, Correct answer: York.');
    // Focus reads the grade, then the key
    expect(wrong.box.getAttribute('aria-describedby')).toBe(`${grade!.id} ${wrong.element!.id}`);
    expect(combined.classList.contains('cutie-answer-combined--empty')).toBe(false);
  });

  it('holds the mark alone for an empty blank', () => {
    const empty = inSentence('', '', '.', {});
    combineInText(empty.box, empty.element);
    const combined = empty.p.querySelector('.cutie-answer-combined')!;
    expect(combined.classList.contains('cutie-answer-combined--empty')).toBe(true);
    // The empty value stays, to take focus and be described by the mark
    expect(combined.contains(empty.box)).toBe(true);
    expect(spokenText(combined)).toBe(', Correct answer: York.');
    expect(empty.box.getAttribute('aria-describedby')).toBe(empty.element!.id);
  });

  it('follows running text with the same comma, without an anchor', () => {
    const p = document.createElement('p');
    const span = document.createElement('span');
    p.append(span, ' more');
    const element = markAnswer({ host: span, facts: { yours: false, missed: true }, placement: 'inText', ids, idParts: ['t'] })!;
    placeInText(span, element);
    expect(span.nextElementSibling!.classList.contains('cutie-answer-lead')).toBe(true);
    expect(span.nextElementSibling!.nextElementSibling).toBe(element);
  });
});

describe('cloneLabel', () => {
  it('copies children and strips ids', () => {
    const source = document.createElement('span');
    source.innerHTML = '<b id="x">Bold</b> text';
    const copy = document.createElement('div');
    copy.appendChild(cloneLabel(source));
    expect(copy.textContent).toBe('Bold text');
    expect(copy.querySelector('[id]')).toBeNull();
    expect(source.querySelector('#x')).not.toBeNull();
  });
});

describe('createCorrectAnswerSummary', () => {
  it('returns null when there is nothing to show', () => {
    expect(createCorrectAnswerSummary({ id: 'e', correctAnswer: null })).toBeNull();
  });

  it('renders the correct answer with the given id', () => {
    const summary = createCorrectAnswerSummary({ id: 'e', correctAnswer: 'Paris' })!;
    expect(summary.id).toBe('e');
    expect(spokenText(summary.querySelector('.cutie-correct-answer')!)).toBe('Correct answer: Paris.');
    expect(summary.hasAttribute('aria-hidden')).toBe(false);
  });
});
