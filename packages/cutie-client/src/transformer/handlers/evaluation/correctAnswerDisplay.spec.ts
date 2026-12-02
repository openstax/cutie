import { describe, expect, it } from 'vitest';
import { DefaultStyleManager } from '../../styleManager.js';
import {
  answerMarkOf,
  bindAnchorPunctuation,
  cloneLabel,
  createCorrectAnswerSummary,
  isAloneInCell,
  markAnswer,
  markInlineAnswer,
  parseDirectedPair,
  placeInText,
  readCorrectResponse,
} from './correctAnswerDisplay.js';

function parse(html: string): Document {
  return new DOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html');
}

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
    expect(answerMarkOf({ yours: true, correct: true })).toBe('yours-correct');
    expect(answerMarkOf({ yours: true, correct: false, accepted: true })).toBe('yours-accepted');
    expect(answerMarkOf({ yours: true, correct: false })).toBe('yours');
    expect(answerMarkOf({ yours: false, correct: true })).toBe('missed');
    expect(answerMarkOf({ yours: false, correct: false })).toBeNull();
    // The canonical correct answer wins over an accepted one
    expect(answerMarkOf({ yours: true, correct: true, accepted: true })).toBe('yours-correct');
  });
});

describe('markAnswer', () => {
  const mark = (facts: Parameters<typeof answerMarkOf>[0], placement: 'block' | 'cell' | 'inText' = 'block') => {
    const host = document.createElement('div');
    const input = document.createElement('input');
    const element = markAnswer({ host, describes: input, facts, placement, id: 'm' });
    return { host, input, element };
  };

  it('says "Correct answer" for everything in the key, an accepted answer included', () => {
    expect(spokenText(mark({ yours: true, correct: true }).element!)).toBe('Correct answer.');
    expect(spokenText(mark({ yours: false, correct: true }).element!)).toBe('Correct answer.');
    expect(spokenText(mark({ yours: true, correct: false, accepted: true }).element!)).toBe('Correct answer.');
  });

  it('keeps an accepted answer\'s own state on its host', () => {
    expect(mark({ yours: true, correct: false, accepted: true }).host.dataset.cutieAnswer).toBe('yours-accepted');
  });

  it('gives a chosen option outside the key its state but no words and no description', () => {
    const { host, input, element } = mark({ yours: true, correct: false });
    expect(element).toBeNull();
    expect(host.dataset.cutieAnswer).toBe('yours');
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('never hides the mark, and draws no icon', () => {
    const { element } = mark({ yours: true, correct: true });
    expect(element!.hasAttribute('aria-hidden')).toBe(false);
    expect(element!.querySelector('svg, [aria-hidden]')).toBeNull();
  });

  it('puts the closing period inside the last tag, so a block tag doesn\'t read "Correct answer ."', () => {
    for (const placement of ['block', 'cell', 'inText'] as const) {
      const { element } = mark({ yours: false, correct: true }, placement);
      const last = element!.lastElementChild!;
      expect(last.classList.contains('cutie-answer-tag')).toBe(true);
      expect(last.lastChild!.textContent).toBe('.');
    }
  });

  it('is never label text for a neighboring control', () => {
    expect(mark({ yours: true, correct: true }).element!.hasAttribute('data-cutie-not-label')).toBe(true);
  });

  it('describes a focusable host by default, and never a select', () => {
    const focusable = document.createElement('span');
    focusable.tabIndex = 0;
    markAnswer({ host: focusable, facts: { yours: true, correct: true }, placement: 'inText', id: 'h' });
    expect(focusable.getAttribute('aria-describedby')).toBe('h');

    const select = document.createElement('select');
    markAnswer({ host: select, facts: { yours: true, correct: true }, placement: 'inText', id: 's' });
    expect(select.hasAttribute('aria-describedby')).toBe(false);

    const plain = document.createElement('span');
    markAnswer({ host: plain, facts: { yours: true, correct: true }, placement: 'inText', id: 'p' });
    expect(plain.hasAttribute('aria-describedby')).toBe(false);
  });

  it('sets the state on its host and describes a focusable control', () => {
    const { host, input, element } = mark({ yours: false, correct: true });
    expect(host.dataset.cutieAnswer).toBe('missed');
    expect(element!.id).toBe('m');
    expect(input.getAttribute('aria-describedby')).toBe('m');
  });

  it('says nothing about an option that is neither chosen nor correct', () => {
    const { host, input, element } = mark({ yours: false, correct: false });
    expect(element).toBeNull();
    expect(host.dataset.cutieAnswer).toBeUndefined();
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('sets an in-text mark without parentheses, ending in a period read but not drawn', () => {
    const { element } = mark({ yours: true, correct: true }, 'inText');
    expect(element!.textContent).toBe('Correct answer.');
    expect(element!.lastElementChild!.lastElementChild!.classList.contains('cutie-answer-punctuation')).toBe(true);
  });

  it('labels the key values, then draws each as an element of its own, joined by "or" or "and"', () => {
    const values = (joiner?: 'or' | 'and', list = ['A', 'B', 'C'], valueShape?: 'field' | 'box' | 'slot') =>
      markAnswer({ facts: { yours: false, correct: true }, placement: 'cell', id: 'v', correctValues: list, joiner, valueShape })!;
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
    // A slot's key value is an option of its own: the value, then its label, with no colon
    const slot = values('or', ['A'], 'slot');
    expect(spokenText(slot)).toBe('A, Correct answer.');
    expect(slot.querySelector('.cutie-answer-tag')!.textContent).toBe('Correct answer');
  });

  it('never states a per-control verdict, or says "Your answer"', () => {
    for (const facts of [
      { yours: true, correct: true },
      { yours: false, correct: true },
      { yours: true, correct: false, accepted: true },
    ]) {
      expect(mark(facts).element!.textContent).not.toMatch(/incorrect|wrong|right\b|your answer|accepted|not the/i);
    }
  });
});

describe('markInlineAnswer', () => {
  const inline = (options: Partial<Parameters<typeof markInlineAnswer>[2]>) => {
    const input = document.createElement('input');
    const element = markInlineAnswer(input, 'e', {
      answered: true, matches: false, accepted: false, correctValues: ['York'], ...options,
    });
    return { input, element };
  };

  it('says "Correct" of the learner\'s matching value, a per-control mark', () => {
    const { input, element } = inline({ matches: true });
    expect(spokenText(element)).toBe('Correct.');
    expect(input.dataset.cutieAnswer).toBe('yours-correct');
  });

  it('says "Correct" of an accepted value too, with no correct value beside it', () => {
    const { input, element } = inline({ accepted: true });
    expect(spokenText(element)).toBe('Correct.');
    expect(element.querySelector('.cutie-answer-value')).toBeNull();
    expect(input.dataset.cutieAnswer).toBe('yours-accepted');
  });

  it('draws the correct value as an element of its own after a different value, after its label', () => {
    const { input, element } = inline({});
    expect(spokenText(element)).toBe('Correct answer: York.');
    expect(input.dataset.cutieAnswer).toBe('yours');
    expect(element.querySelector('.cutie-answer-value')!.textContent).toBe('York');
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
    const { input, element } = inline({ answered: false });
    expect(spokenText(element)).toBe('Correct answer: York.');
    expect(input.dataset.cutieAnswer).toBe('missed');
  });

  it('joins alternative correct values with "or"', () => {
    const { element } = inline({ correctValues: ['York', 'Lancaster'] });
    expect(spokenText(element)).toBe('Correct answer: York or Lancaster.');
  });

  it('describes the control it marks, which stays focusable', () => {
    const { input, element } = inline({});
    expect(input.getAttribute('aria-describedby')).toBe(element.id);
  });

  it('is bound to its control in one anchor that doesn\'t wrap, after a comma read but not drawn', () => {
    const p = document.createElement('p');
    const input = document.createElement('input');
    input.value = 'York';
    p.append(input, '.');
    const { element } = inline({ matches: true });
    placeInText(input, element, { anchor: true });
    const anchor = p.firstElementChild!;
    expect(anchor.classList.contains('cutie-answer-anchor')).toBe(true);
    const [control, lead, mark] = Array.from(anchor.children);
    expect(control).toBe(input);
    expect(lead!.classList.contains('cutie-answer-lead')).toBe(true);
    // A word joiner keeps the lead on the control's line
    expect(lead!.textContent).toBe('⁠, ');
    expect(mark).toBe(element);
    expect(anchor.nextSibling!.textContent).toBe('.');
    // Read in order: "York, Correct.", and the description is the mark alone
    expect(spokenText(lead!) + spokenText(mark!)).toBe(', Correct.');
  });

  it('binds the sentence\'s closing punctuation into the anchor, reading order unchanged', () => {
    const p = document.createElement('p');
    const input = document.createElement('input');
    input.value = 'York';
    p.append('In ', input, '. Then more.');
    const { element } = inline({ matches: true });
    placeInText(input, element, { anchor: true });
    bindAnchorPunctuation(p);
    const anchor = p.querySelector('.cutie-answer-anchor')!;
    expect(anchor.lastChild!.textContent).toBe('.');
    expect(anchor.nextSibling!.textContent).toBe(' Then more.');
    expect(p.textContent!.replace('\u2060', '')).toBe('In , Correct.. Then more.');
  });

  it('labels a key value, not the control, so the control isn\'t bound to it', () => {
    const p = document.createElement('p');
    const input = document.createElement('input');
    input.value = 'Leeds';
    p.append(input, '.');
    const { element } = inline({});
    placeInText(input, element, { anchor: true });
    expect(p.querySelector('.cutie-answer-anchor')).toBeNull();
    const lead = input.nextElementSibling!;
    expect(lead.classList.contains('cutie-answer-lead')).toBe(true);
    expect(lead.nextElementSibling).toBe(element);
    // Read in order: "Leeds, York, Correct answer."
    expect(spokenText(lead) + spokenText(element)).toBe(', Correct answer: York.');
  });

  it('follows running text with the same comma, without an anchor', () => {
    const p = document.createElement('p');
    const span = document.createElement('span');
    p.append(span, ' more');
    const element = markAnswer({ host: span, facts: { yours: false, correct: true }, placement: 'inText', id: 't' })!;
    placeInText(span, element);
    expect(span.nextElementSibling!.classList.contains('cutie-answer-lead')).toBe(true);
    expect(span.nextElementSibling!.nextElementSibling).toBe(element);
  });

  it('goes under a control alone in a table cell, as a block', () => {
    const input = document.createElement('input');
    const element = markInlineAnswer(input, 'e', {
      answered: true, matches: false, accepted: false, correctValues: ['No change'], placement: 'cell',
    });
    expect(element.classList.contains('cutie-answer-mark--cell')).toBe(true);
    expect(spokenText(element)).toBe('Correct answer: No change.');
    const p = document.createElement('td');
    p.append(input);
    placeInText(input, element, { anchor: true });
    expect(input.nextElementSibling).toBe(element);
    expect(p.querySelector('.cutie-answer-anchor, :scope > .cutie-answer-lead')).toBeNull();
  });
});

describe('isAloneInCell', () => {
  const parse = (html: string) => new DOMParser().parseFromString(`<table><tr>${html}</tr></table>`, 'text/html');

  it('is true for an interaction that is the only content of its cell', () => {
    const doc = parse('<td> <qti-inline-choice-interaction/> </td>');
    expect(isAloneInCell(doc.querySelector('qti-inline-choice-interaction')!)).toBe(true);
  });

  it('is false next to text or other elements, or outside a cell', () => {
    const doc = parse('<td>Status: <qti-inline-choice-interaction/></td><td><b>x</b><qti-text-entry-interaction/></td>');
    expect(isAloneInCell(doc.querySelector('qti-inline-choice-interaction')!)).toBe(false);
    expect(isAloneInCell(doc.querySelector('qti-text-entry-interaction')!)).toBe(false);
    const p = new DOMParser().parseFromString('<p><qti-gap/></p>', 'text/html');
    expect(isAloneInCell(p.querySelector('qti-gap')!)).toBe(false);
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
