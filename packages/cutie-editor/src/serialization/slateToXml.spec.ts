import type { Descendant } from 'slate';
import { describe, expect, it, vi } from 'vitest';
import type { DocumentMetadata, ResponseProcessingConfig } from '../types.js';
import { serializeSlateToQti, serializeSlateToXml } from './slateToXml.js';
import { parseXmlToSlate } from './xmlToSlate.js';

// Core throws on an item it can't score. Stand in for that with an entry without a map-key.
vi.mock('@openstax/cutie-core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@openstax/cutie-core')>();
  const failing = <A extends unknown[], R>(read: (doc: Document, ...args: A) => R) => (doc: Document, ...args: A): R => {
    if (doc.querySelector('qti-map-entry:not([map-key])')) throw new Error('unreadable mapping');
    return read(doc, ...args);
  };
  return {
    ...core,
    inferExpressionMaxScore: failing(core.inferExpressionMaxScore),
    inferResponseMaxScore: failing(core.inferResponseMaxScore),
    getResponseFullCredit: failing(core.getResponseFullCredit),
    canMappingBeNegative: failing(core.canMappingBeNegative),
  };
});

describe('serializeSlateToQti', () => {
  describe('new document creation', () => {
    it('should create valid QTI when original is empty', () => {
      const nodes: Descendant[] = [
        {
          type: 'document-metadata',
          children: [{ text: '' }],
          responseProcessing: { mode: 'allCorrect' },
        } as any,
        {
          type: 'paragraph',
          children: [{ text: 'Hello' }],
        } as any,
      ];
      const result = serializeSlateToQti(nodes, '');
      expect(result.xml).toContain('qti-assessment-item');
      expect(result.xml).toContain('qti-item-body');
      expect(result.xml).toContain('Hello');
    });

    it('should create valid QTI when original is whitespace-only', () => {
      const nodes: Descendant[] = [
        {
          type: 'document-metadata',
          children: [{ text: '' }],
          responseProcessing: { mode: 'allCorrect' },
        } as any,
        {
          type: 'paragraph',
          children: [{ text: 'Content' }],
        } as any,
      ];
      const result = serializeSlateToQti(nodes, '   \n\t  ');
      expect(result.xml).toContain('qti-assessment-item');
      expect(result.xml).toContain('Content');
    });

    it('should create valid QTI when original has parse error', () => {
      const nodes: Descendant[] = [
        {
          type: 'document-metadata',
          children: [{ text: '' }],
          responseProcessing: { mode: 'allCorrect' },
        } as any,
        {
          type: 'paragraph',
          children: [{ text: 'Test' }],
        } as any,
      ];
      const result = serializeSlateToQti(nodes, '<invalid>xml<');
      expect(result.xml).toContain('qti-assessment-item');
      expect(result.xml).toContain('Test');
    });

    it('should include SCORE outcome declaration in new document', () => {
      const nodes: Descendant[] = [
        {
          type: 'document-metadata',
          children: [{ text: '' }],
          responseProcessing: { mode: 'allCorrect' },
        } as any,
        {
          type: 'paragraph',
          children: [{ text: '' }],
        } as any,
      ];
      const result = serializeSlateToQti(nodes, '');
      expect(result.xml).toContain('qti-outcome-declaration');
      expect(result.xml).toContain('identifier="SCORE"');
    });
  });
});

describe('serializeSlateToXml', () => {
  describe('basic XHTML elements', () => {
    it('should serialize simple paragraph', () => {
      const nodes: Descendant[] = [
        {
          type: 'paragraph',
          children: [{ text: 'Hello world' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<p>Hello world</p>');
    });

    it('should serialize paragraph with bold text', () => {
      const nodes: Descendant[] = [
        {
          type: 'paragraph',
          children: [
            { text: 'Hello ' },
            { text: 'world', bold: true },
          ],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<p>Hello <strong>world</strong></p>');
    });

    it('should serialize paragraph with italic text', () => {
      const nodes: Descendant[] = [
        {
          type: 'paragraph',
          children: [
            { text: 'Hello ' },
            { text: 'world', italic: true },
          ],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<p>Hello <em>world</em></p>');
    });

    it('should serialize multiple formatting marks', () => {
      const nodes: Descendant[] = [
        {
          type: 'paragraph',
          children: [
            { text: 'Text', bold: true, italic: true, underline: true },
          ],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<strong>');
      expect(xml).toContain('<em>');
      expect(xml).toContain('<u>');
    });

    it('should serialize headings', () => {
      const nodes: Descendant[] = [
        {
          type: 'heading',
          level: 1,
          children: [{ text: 'Title' }],
        } as any,
        {
          type: 'heading',
          level: 2,
          children: [{ text: 'Subtitle' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<h1>Title</h1>');
      expect(xml).toContain('<h2>Subtitle</h2>');
    });

    it('should serialize div with attributes', () => {
      const nodes: Descendant[] = [
        {
          type: 'div',
          attributes: { class: 'container', id: 'main' },
          children: [{ text: 'Content' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<div');
      expect(xml).toContain('class="container"');
      expect(xml).toContain('id="main"');
      expect(xml).toContain('>Content</div>');
    });

    it('should serialize image', () => {
      const nodes: Descendant[] = [
        {
          type: 'image',
          attributes: { src: 'test.jpg', alt: 'Test' },
          children: [{ text: '' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<img');
      expect(xml).toContain('src="test.jpg"');
      expect(xml).toContain('alt="Test"');
    });

    it('should serialize lists', () => {
      const nodes: Descendant[] = [
        {
          type: 'list',
          ordered: false,
          children: [
            { type: 'list-item', children: [{ text: 'Item 1' }] },
            { type: 'list-item', children: [{ text: 'Item 2' }] },
          ],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<ul>');
      expect(xml).toContain('<li>Item 1</li>');
      expect(xml).toContain('<li>Item 2</li>');
      expect(xml).toContain('</ul>');
    });

    it('should serialize ordered lists', () => {
      const nodes: Descendant[] = [
        {
          type: 'list',
          ordered: true,
          children: [
            { type: 'list-item', children: [{ text: 'First' }] },
          ],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<ol>');
      expect(xml).toContain('</ol>');
    });
  });

  describe('QTI interactions', () => {
    it('should serialize text entry interaction', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-text-entry-interaction',
          attributes: {
            'response-identifier': 'RESPONSE_1',
            'expected-length': '10',
          },
          children: [{ text: '' }],
        } as any,
      ];

      const { xml, responseIdentifiers } = serializeSlateToXml(nodes);

      expect(xml).toContain('<qti-text-entry-interaction');
      expect(xml).toContain('response-identifier="RESPONSE_1"');
      expect(xml).toContain('expected-length="10"');
      expect(responseIdentifiers).toEqual(['RESPONSE_1']);
    });

    it('should serialize extended text interaction', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-extended-text-interaction',
          attributes: {
            'response-identifier': 'RESPONSE_2',
            'expected-lines': '5',
          },
          children: [{ text: '' }],
        } as any,
      ];

      const { xml, responseIdentifiers } = serializeSlateToXml(nodes);

      expect(xml).toContain('<qti-extended-text-interaction');
      expect(xml).toContain('response-identifier="RESPONSE_2"');
      expect(xml).toContain('expected-lines="5"');
      expect(responseIdentifiers).toEqual(['RESPONSE_2']);
    });

    it('should serialize choice interaction', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-choice-interaction',
          attributes: {
            'response-identifier': 'RESPONSE_3',
            'max-choices': '1',
          },
          children: [
            {
              type: 'qti-simple-choice',
              attributes: { identifier: 'choice-1' },
              children: [{ text: 'First choice' }],
            },
            {
              type: 'qti-simple-choice',
              attributes: { identifier: 'choice-2' },
              children: [{ text: 'Second choice' }],
            },
          ],
        } as any,
      ];

      const { xml, responseIdentifiers } = serializeSlateToXml(nodes);

      expect(xml).toContain('<qti-choice-interaction');
      expect(xml).toContain('response-identifier="RESPONSE_3"');
      expect(xml).toContain('<qti-simple-choice');
      expect(xml).toContain('identifier="choice-1"');
      expect(xml).toContain('First choice');
      expect(responseIdentifiers).toEqual(['RESPONSE_3']);
    });

    it('should serialize choice interaction with prompt', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-choice-interaction',
          attributes: { 'response-identifier': 'R1', 'max-choices': '1' },
          children: [
            {
              type: 'qti-prompt',
              children: [{ text: 'Select an answer:' }],
            },
            {
              type: 'qti-simple-choice',
              attributes: { identifier: 'choice-1' },
              children: [{ text: 'Answer' }],
            },
          ],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<qti-prompt>Select an answer:</qti-prompt>');
    });
  });

  describe('unknown QTI elements', () => {
    it('should serialize unknown QTI element from raw XML', () => {
      const rawXml = '<qti-hotspot-interaction response-identifier="R1">Content</qti-hotspot-interaction>';
      const nodes: Descendant[] = [
        {
          type: 'qti-unknown',
          originalTagName: 'qti-hotspot-interaction',
          attributes: { 'response-identifier': 'R1' },
          rawXml,
          children: [{ text: 'Content' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('qti-hotspot-interaction');
      expect(xml).toContain('response-identifier="R1"');
    });

    it('should reconstruct unknown QTI element without raw XML', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-unknown',
          originalTagName: 'qti-custom-element',
          attributes: { 'custom-attr': 'value' },
          children: [{ text: 'Content' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('qti-custom-element');
      expect(xml).toContain('custom-attr="value"');
      expect(xml).toContain('Content');
    });
  });

  describe('validation', () => {
    it('should detect duplicate response identifiers', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-text-entry-interaction',
          attributes: { 'response-identifier': 'RESPONSE_1' },
          children: [{ text: '' }],
        } as any,
        {
          type: 'qti-text-entry-interaction',
          attributes: { 'response-identifier': 'RESPONSE_1' },
          children: [{ text: '' }],
        } as any,
      ];

      const { errors, responseIdentifiers } = serializeSlateToXml(nodes);

      expect(responseIdentifiers).toEqual(['RESPONSE_1', 'RESPONSE_1']);
      expect(errors).toHaveLength(1);
      expect(errors![0].type).toBe('duplicate-identifier');
      expect(errors![0].responseIdentifier).toBe('RESPONSE_1');
    });

    it('should detect missing response identifier', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-text-entry-interaction',
          attributes: {},
          children: [{ text: '' }],
        } as any,
      ];

      const { errors } = serializeSlateToXml(nodes);

      expect(errors).toHaveLength(1);
      expect(errors![0].type).toBe('missing-identifier');
    });

    it('should not report errors for valid document', () => {
      const nodes: Descendant[] = [
        {
          type: 'paragraph',
          children: [{ text: 'Hello' }],
        } as any,
      ];

      const { errors } = serializeSlateToXml(nodes);

      expect(errors).toBeUndefined();
    });
  });

  describe('attribute handling', () => {
    it('should preserve kebab-case attribute names', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-text-entry-interaction',
          attributes: {
            'response-identifier': 'R1',
            'pattern-mask': '[0-9]+',
            'placeholder-text': 'Enter number',
          },
          children: [{ text: '' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('response-identifier="R1"');
      expect(xml).toContain('pattern-mask="[0-9]+"');
      expect(xml).toContain('placeholder-text="Enter number"');
    });

    it('should skip undefined attribute values', () => {
      const nodes: Descendant[] = [
        {
          type: 'qti-text-entry-interaction',
          attributes: {
            'response-identifier': 'R1',
            'expected-length': undefined,
          },
          children: [{ text: '' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('response-identifier="R1"');
      expect(xml).not.toContain('expected-length');
    });
  });

  describe('nested structures', () => {
    it('should serialize nested elements', () => {
      const nodes: Descendant[] = [
        {
          type: 'div',
          children: [
            {
              type: 'paragraph',
              children: [{ text: 'Nested' }],
            },
          ],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<div><p>Nested</p></div>');
    });

    it('should serialize complex nested formatting', () => {
      const nodes: Descendant[] = [
        {
          type: 'paragraph',
          children: [
            { text: 'Normal ' },
            { text: 'bold', bold: true },
            { text: ' and ' },
            { text: 'italic', italic: true },
          ],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('Normal <strong>bold</strong> and <em>italic</em>');
    });
  });

  describe('QTI namespace', () => {
    it('should wrap output in qti-item-body', () => {
      const nodes: Descendant[] = [
        {
          type: 'paragraph',
          children: [{ text: 'Content' }],
        } as any,
      ];

      const { xml } = serializeSlateToXml(nodes);

      expect(xml).toContain('<qti-item-body');
      expect(xml).toContain('xmlns=');
      expect(xml).toContain('</qti-item-body>');
    });
  });
});

describe('serializeSlateToQti: response processing that cannot be regenerated', () => {
  const NS = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';
  const LOADED_RP = '<qti-response-processing><qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">7</qti-base-value></qti-set-outcome-value></qti-response-processing>';
  const item = (entry: string, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="${NS}" identifier="i" title="t">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
    <qti-mapping default-value="0">${entry}<qti-map-entry map-key="B" mapped-value="1"/></qti-mapping>
  </qti-response-declaration>
  ${extra ? '<qti-response-declaration identifier="OTHER" cardinality="single" base-type="identifier"><qti-correct-response><qti-value>A</qti-value></qti-correct-response></qti-response-declaration>' : ''}
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-item-body><qti-choice-interaction response-identifier="RESPONSE" max-choices="2">
    <qti-simple-choice identifier="A">A</qti-simple-choice><qti-simple-choice identifier="B">B</qti-simple-choice>
  </qti-choice-interaction>${extra ? '<qti-choice-interaction response-identifier="OTHER" max-choices="1"><qti-simple-choice identifier="A">A</qti-simple-choice></qti-choice-interaction>' : ''}</qti-item-body>
  ${LOADED_RP}
</qti-assessment-item>`;
  const BAD = '<qti-map-entry mapped-value="1"/>';
  const serializeIn = (xml: string, config: ResponseProcessingConfig) => {
    const nodes = parseXmlToSlate(xml);
    (nodes[0] as DocumentMetadata).responseProcessing = config;
    return serializeSlateToQti(nodes, xml);
  };

  it.each(['sumScores', 'allCorrect'] as const)('keeps the loaded response processing in %s mode', (mode) => {
    const result = serializeIn(item(BAD), { mode });
    expect(result.errors?.map((e) => e.message)).toContain(
      'Couldn\'t regenerate response processing: unreadable mapping');
    expect(result.xml).toContain('<qti-base-value base-type="float">7</qti-base-value>');
    expect(result.xml).toContain(BAD);
    expect(result.xml).not.toMatch(/_SCORE/);
  });

  it('adds no intermediate score declaration when the throw comes after it is made', () => {
    const result = serializeIn(item(BAD, 'other'), { mode: 'sumScores', scoreOffset: -1 });
    expect(result.errors?.length).toBe(1);
    expect(result.xml).not.toMatch(/OTHER_SCORE/);
  });

  it('reports no errors for a valid mapping', () => {
    const good = item('<qti-map-entry map-key="A" mapped-value="1"/>');
    expect(serializeIn(good, { mode: 'sumScores' }).errors).toBeUndefined();
    expect(serializeIn(good, { mode: 'allCorrect' }).errors).toBeUndefined();
    const two = serializeIn(item('<qti-map-entry map-key="A" mapped-value="1"/>', 'other'), { mode: 'sumScores', scoreOffset: -1 });
    expect(two.errors).toBeUndefined();
    expect(two.xml).toMatch(/OTHER_SCORE/);
  });

  it('keeps the declarations saved with the response processing it keeps', () => {
    const loaded = item('<qti-map-entry map-key="A" mapped-value="1"/>', 'other');
    const nodes = parseXmlToSlate(loaded);
    (nodes[0] as DocumentMetadata).responseProcessing = { mode: 'sumScores' };
    const saved = serializeSlateToQti(nodes, loaded);
    expect(saved.xml).toMatch(/OTHER_SCORE/);

    // The next edit breaks the mapping
    const broken = parseXmlToSlate(item(BAD, 'other'));
    (broken[0] as DocumentMetadata).responseProcessing = { mode: 'sumScores' };
    const result = serializeSlateToQti(broken, saved.xml);
    expect(result.errors?.length).toBe(1);
    const part = (xml: string, tag: string) => xml.match(new RegExp(`<${tag}[\\s\\S]*?</${tag}>`, 'g'));
    expect(part(result.xml, 'qti-outcome-declaration')).toEqual(part(saved.xml, 'qti-outcome-declaration'));
    expect(part(result.xml, 'qti-outcome-declaration')!.join()).toMatch(/MAXSCORE[\s\S]*OTHER_SCORE|OTHER_SCORE[\s\S]*MAXSCORE/);
    expect(part(result.xml, 'qti-response-processing')).toEqual(part(saved.xml, 'qti-response-processing'));
  });

  it('loads in custom mode, and saves the response processing and entry as loaded', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="${NS}" identifier="i" title="t">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
    <qti-mapping default-value="0"><qti-map-entry mapped-value="1"/><qti-map-entry map-key="B" mapped-value="1"/></qti-mapping>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-item-body><qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
    <qti-simple-choice identifier="A">A</qti-simple-choice><qti-simple-choice identifier="B">B</qti-simple-choice>
  </qti-choice-interaction></qti-item-body>
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
</qti-assessment-item>`;
    const nodes = parseXmlToSlate(xml);
    expect((nodes[0] as DocumentMetadata).responseProcessing.mode).toBe('custom');
    const result = serializeSlateToQti(nodes, xml);
    expect(result.errors).toBeUndefined();
    expect(result.xml).toContain('<qti-map-entry mapped-value="1"/>');
    expect(result.xml).toContain('map_response.xml');
  });
});
