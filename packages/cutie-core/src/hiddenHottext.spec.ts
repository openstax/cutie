/* spell-checker: ignore hottext hottexts inlines */
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { deriveSmartMaxTries } from './lib/maxTries.js';
import { beginAttempt } from './index.js';

const NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

/** Declares the response, the template variables SHOWN ("x") and V ("filled"), and the outcome FB ("on") */
const declarations = `
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier"/>
  <qti-template-declaration identifier="SHOWN" cardinality="single" base-type="identifier">
    <qti-default-value><qti-value>x</qti-value></qti-default-value>
  </qti-template-declaration>
  <qti-template-declaration identifier="V" cardinality="single" base-type="string">
    <qti-default-value><qti-value>filled</qti-value></qti-default-value>
  </qti-template-declaration>
  <qti-outcome-declaration identifier="FB" cardinality="single" base-type="identifier">
    <qti-default-value><qti-value>on</qti-value></qti-default-value>
  </qti-outcome-declaration>`;

const item = (interaction: string) => `
  <qti-assessment-item xmlns="${NS}" identifier="hidden-hottext" title="Hidden hottext" adaptive="false" time-dependent="false">
    ${declarations}
    <qti-item-body>${interaction}</qti-item-body>
  </qti-assessment-item>`;

/** SHOWN holds "x": a "hide" choice named x is hidden, a "show" one named x is shown */
const hiddenHottext = (content: string, identifier = 'x') =>
  `<qti-hottext identifier="${identifier}" template-identifier="SHOWN" show-hide="hide">${content}</qti-hottext>`;
const shownHottext = (content: string, identifier = 'x') =>
  `<qti-hottext identifier="${identifier}" template-identifier="SHOWN" show-hide="show">${content}</qti-hottext>`;
const plainHottext = (identifier: string, content: string) =>
  `<qti-hottext identifier="${identifier}">${content}</qti-hottext>`;

const hottextInteraction = (choices: string) =>
  `<qti-hottext-interaction response-identifier="RESPONSE" max-choices="0"><p>${choices}</p></qti-hottext-interaction>`;

const templateOf = async (itemXml: string) => (await beginAttempt(itemXml)).template;

/** The text of the template's paragraph, with tags removed */
const paragraphText = (template: string) => {
  const doc = new DOMParser().parseFromString(template, 'text/xml');
  return doc.getElementsByTagName('p')[0].textContent;
};

describe('a hottext hidden by template processing', () => {
  test.each([
    ['hide', hiddenHottext('b<em>et</em>a')],
    ['show', shownHottext('b<em>et</em>a', 'other')],
  ])('keeps its text in place, as plain content, with show-hide="%s"', async (_showHide, choice) => {
    const template = await templateOf(item(hottextInteraction(`two ${choice} three`)));

    expect(template).toContain('two b<em>et</em>a three');
    expect(template).not.toMatch(/<qti-hottext[ >]/);
    expect(paragraphText(template)).toBe('two beta three');
  });

  test('is unwrapped while its siblings are processed as usual', async () => {
    const template = await templateOf(item(hottextInteraction(
      `${hiddenHottext('alpha', 'x')} and ${shownHottext('beta', 'x')} and ${plainHottext('c', 'gamma')}`
    )));
    expect(template.match(/<qti-hottext /g)).toHaveLength(2);

    expect(template).toMatch(/<qti-hottext identifier="x"[^>]*>beta<\/qti-hottext>/);
    expect(template).toMatch(/<qti-hottext identifier="c"[^>]*>gamma<\/qti-hottext>/);
    expect(paragraphText(template)).toBe('alpha and beta and gamma');
  });

  test('has its template inlines, printed variables and feedback processed in place', async () => {
    const inner = [
      '<qti-template-inline template-identifier="SHOWN" show-hide="show" identifier="x">kept</qti-template-inline>',
      '<qti-template-inline template-identifier="SHOWN" show-hide="hide" identifier="x">dropped</qti-template-inline>',
      '<qti-printed-variable identifier="V"/>',
      '<qti-feedback-inline outcome-identifier="FB" show-hide="show" identifier="on">shown-fb</qti-feedback-inline>',
      '<qti-feedback-inline outcome-identifier="FB" show-hide="hide" identifier="on">hidden-fb</qti-feedback-inline>',
    ].join(' ');
    const template = await templateOf(item(hottextInteraction(`<em>pre</em> ${hiddenHottext(inner)} post`)));

    expect(template).not.toMatch(/<qti-hottext[ >]/);
    expect(template).not.toContain('qti-template-inline');
    expect(template).not.toContain('dropped');
    expect(template).not.toContain('hidden-fb');
    expect(template).toContain('shown-fb');
    expect(paragraphText(template)).toMatch(/pre\s+kept\s+filled\s+shown-fb\s+post/);
  });
});

describe('hidden and shown choices otherwise', () => {
  test('a shown hottext is unchanged', async () => {
    const template = await templateOf(item(hottextInteraction(`two ${shownHottext('beta')} three`)));

    expect(template).toMatch(/<qti-hottext identifier="x"[^>]*>beta<\/qti-hottext>/);
  });

  test('a hidden simple choice is still removed with its content', async () => {
    const template = await templateOf(item(`
      <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
        <qti-simple-choice identifier="A">kept</qti-simple-choice>
        <qti-simple-choice identifier="x" template-identifier="SHOWN" show-hide="hide">gone</qti-simple-choice>
      </qti-choice-interaction>`));

    expect(template).toContain('kept');
    expect(template).not.toContain('gone');
  });

  test('a hidden template inline inside a hottext interaction is still removed with its content', async () => {
    const hiddenInline = '<qti-template-inline identifier="x" template-identifier="SHOWN" show-hide="hide">gone</qti-template-inline>';
    const template = await templateOf(item(hottextInteraction(`two ${hiddenInline} ${plainHottext('a', 'kept')} three`)));

    expect(template).toContain('kept');
    expect(template).not.toContain('gone');
  });

  test('a hidden choice of an interaction core has no hooks for is removed with its content', async () => {
    const template = await templateOf(item(`
      <qti-associate-interaction response-identifier="RESPONSE" max-associations="0">
        <qti-simple-associable-choice identifier="A" match-max="1">kept</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="x" match-max="1" template-identifier="SHOWN" show-hide="hide">gone</qti-simple-associable-choice>
      </qti-associate-interaction>`));

    expect(template).toContain('kept');
    expect(template).not.toContain('gone');
  });

  test('hidden hottexts are not countable choices for the smart number of tries', () => {
    // An item with no maximum gets one try, so the state holds one
    const count = (choices: string) =>
      deriveSmartMaxTries(new DOMParser().parseFromString(item(hottextInteraction(choices)), 'text/xml'), {
        SHOWN: 'x',
        MAXSCORE: 1,
      });

    // Four hottexts, none hidden: 2 tries
    expect(count(['a', 'b', 'c', 'd'].map((id) => plainHottext(id, id)).join(' '))).toBe(2);
    // Hidden hottexts leave no choice to count: 3 options and 2 options both give 1 try
    expect(count([hiddenHottext('a'), plainHottext('b', 'b'), plainHottext('c', 'c'), plainHottext('d', 'd')].join(' '))).toBe(1);
    expect(count([hiddenHottext('a'), hiddenHottext('b'), plainHottext('c', 'c'), plainHottext('d', 'd')].join(' '))).toBe(1);
  });
});
