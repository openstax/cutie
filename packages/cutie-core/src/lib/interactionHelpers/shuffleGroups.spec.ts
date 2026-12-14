import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { childShuffleGroup, reorderInPlace } from './shuffleGroups.js';

function parse(xml: string): Element {
  return new DOMParser().parseFromString(xml, 'text/xml').documentElement as unknown as Element;
}

function serialize(element: Element): string {
  return new XMLSerializer().serializeToString(element as unknown as Node);
}

/** The tag names of an element's element children, with identifiers when they have one */
function elementChildren(parent: Element): string[] {
  return Array.from(parent.childNodes)
    .filter((node) => node.nodeType === 1)
    .map((node) => {
      const element = node as Element;
      const identifier = element.getAttribute('identifier');
      return identifier ? `${element.tagName}#${identifier}` : element.tagName;
    });
}

function choices(interaction: Element): Element[] {
  return childShuffleGroup(interaction, 'qti-simple-choice').choices;
}

describe('reorderInPlace', () => {
  it('keeps a prompt ahead of the choices', () => {
    const interaction = parse(`<qti-choice-interaction>
      <qti-prompt>Pick one</qti-prompt>
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
      <qti-simple-choice identifier="C">C</qti-simple-choice>
    </qti-choice-interaction>`);

    reorderInPlace(choices(interaction), ['C', 'A', 'B']);

    expect(elementChildren(interaction)).toEqual([
      'qti-prompt', 'qti-simple-choice#C', 'qti-simple-choice#A', 'qti-simple-choice#B',
    ]);
  });

  it('keeps gap match content before and after the choices', () => {
    const interaction = parse(`<qti-gap-match-interaction>
      <qti-prompt>Fill the gaps</qti-prompt>
      <qti-gap-text identifier="W1">one</qti-gap-text>
      <qti-gap-img identifier="W2"><img src="two.png" alt="two"/></qti-gap-img>
      <qti-gap-text identifier="W3">three</qti-gap-text>
      <p>A <qti-gap identifier="G1"/> and <qti-gap identifier="G2"/></p>
    </qti-gap-match-interaction>`);

    const gapChoices = Array.from(interaction.getElementsByTagName('*'))
      .filter((element) => element.tagName === 'qti-gap-text' || element.tagName === 'qti-gap-img');

    reorderInPlace(gapChoices, ['W3', 'W1', 'W2']);

    expect(elementChildren(interaction)).toEqual([
      'qti-prompt', 'qti-gap-text#W3', 'qti-gap-text#W1', 'qti-gap-img#W2', 'p',
    ]);
  });

  it('only moves choices among other elements', () => {
    const interaction = parse('<qti-choice-interaction><qti-simple-choice identifier="A"/><x/><qti-simple-choice identifier="B"/><y/><qti-simple-choice identifier="C"/></qti-choice-interaction>');

    reorderInPlace(choices(interaction), ['C', 'A', 'B']);

    expect(elementChildren(interaction)).toEqual([
      'qti-simple-choice#C', 'x', 'qti-simple-choice#A', 'y', 'qti-simple-choice#B',
    ]);
  });

  it('leaves a fixed choice as the same node in the same place', () => {
    const interaction = parse(`<qti-choice-interaction>
      <qti-prompt>Pick one</qti-prompt>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
      <qti-simple-choice identifier="C" fixed="true">C</qti-simple-choice>
      <qti-simple-choice identifier="D">D</qti-simple-choice>
      <qti-simple-choice identifier="E">E</qti-simple-choice>
      <x/>
    </qti-choice-interaction>`);
    const fixed = choices(interaction)[1];

    // An order as shuffledOrder makes it: the fixed choice C keeps index 1
    reorderInPlace(choices(interaction), ['E', 'C', 'B', 'D']);

    expect(elementChildren(interaction)).toEqual([
      'qti-prompt', 'qti-simple-choice#E', 'qti-simple-choice#C', 'qti-simple-choice#B', 'qti-simple-choice#D', 'x',
    ]);
    expect(choices(interaction)[1]).toBe(fixed);
  });

  it('changes nothing but the choices, whitespace included', () => {
    const interaction = parse(`<qti-choice-interaction>
  <qti-prompt>Pick</qti-prompt>
    <qti-simple-choice identifier="A">A</qti-simple-choice>

  <qti-simple-choice identifier="B">B</qti-simple-choice>
</qti-choice-interaction>`);

    reorderInPlace(choices(interaction), ['B', 'A']);

    expect(serialize(interaction)).toBe(`<qti-choice-interaction>
  <qti-prompt>Pick</qti-prompt>
    <qti-simple-choice identifier="B">B</qti-simple-choice>

  <qti-simple-choice identifier="A">A</qti-simple-choice>
</qti-choice-interaction>`);
  });

  it('keeps every choice exactly once when the order is off', () => {
    const interaction = parse('<qti-choice-interaction><qti-simple-choice identifier="A"/><qti-simple-choice identifier="B"/><qti-simple-choice identifier="C"/></qti-choice-interaction>');

    // Unknown identifier, C not named
    reorderInPlace(choices(interaction), ['GONE', 'B', 'A']);
    expect(elementChildren(interaction)).toEqual([
      'qti-simple-choice#B', 'qti-simple-choice#A', 'qti-simple-choice#C',
    ]);

    // Repeated identifier
    reorderInPlace(choices(interaction), ['A', 'A']);
    expect(elementChildren(interaction)).toEqual([
      'qti-simple-choice#A', 'qti-simple-choice#B', 'qti-simple-choice#C',
    ]);
  });

  it('does nothing with no choices or an empty order', () => {
    const xml = '<qti-choice-interaction><qti-prompt/><qti-simple-choice identifier="A"/><qti-simple-choice identifier="B"/></qti-choice-interaction>';
    const interaction = parse(xml);

    reorderInPlace([], ['A']);
    reorderInPlace(choices(interaction), []);

    expect(serialize(interaction)).toBe(xml);
  });

  it('reorders a nested choice inside its own parent without losing content', () => {
    const interaction = parse('<qti-choice-interaction><qti-prompt/><qti-simple-choice identifier="A"/><div><qti-simple-choice identifier="B"/><span/></div><qti-simple-choice identifier="C"/><p/></qti-choice-interaction>');

    reorderInPlace(choices(interaction), ['B', 'C', 'A']);

    expect(serialize(interaction)).toBe(
      '<qti-choice-interaction><qti-prompt/><qti-simple-choice identifier="B"/><div><qti-simple-choice identifier="C"/><span/></div><qti-simple-choice identifier="A"/><p/></qti-choice-interaction>'
    );
  });

  it('leaves a choice without an identifier where it was', () => {
    const interaction = parse('<qti-choice-interaction><qti-simple-choice identifier="A"/><qti-simple-choice/><qti-simple-choice identifier="B"/></qti-choice-interaction>');

    reorderInPlace(choices(interaction), ['B', 'A']);

    expect(elementChildren(interaction)).toEqual([
      'qti-simple-choice#B', 'qti-simple-choice', 'qti-simple-choice#A',
    ]);
  });
});
