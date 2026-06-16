import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/assets/png/aziroSymbol.png?inline', () => ({ default: 'mock-logo-uri' }));
vi.mock('@/constants', () => ({
  DOCUMENT_STYLE: {
    titleColor: '05339C',
    headerBorder: 'DDDDEE',
  },
}));

vi.mock('docx', () => {
  class Paragraph {
    constructor(config) {
      this.type = 'Paragraph';
      this.config = config;
    }
  }
  class TextRun {
    constructor(config) {
      this.type = 'TextRun';
      this.config = config;
    }
  }
  class Document {
    constructor(config) {
      this.type = 'Document';
      this.config = config;
    }
  }
  class Header {
    constructor(config) {
      this.type = 'Header';
      this.config = config;
    }
  }
  class ImageRun {
    constructor(config) {
      this.type = 'ImageRun';
      this.config = config;
    }
  }

  return {
    Document,
    Paragraph,
    TextRun,
    Header,
    ImageRun,
    HeadingLevel: { HEADING_1: 'H1', HEADING_2: 'H2' },
    AlignmentType: { LEFT: 'LEFT', CENTER: 'CENTER' },
    BorderStyle: { SINGLE: 'SINGLE' },
  };
});

import professionalDlTemplate, {
  convertDataToDocxParagraphs,
  convertSectionToDocx,
} from '../professionalDlTemplate';

describe('professionalDlTemplate DOCX', () => {
  beforeEach(() => {
    global.window = global.window || {};
    window.fetch = vi.fn().mockResolvedValue({
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    });
  });

  it('returns fallback paragraph when documentData missing', () => {
    const paragraphs = convertDataToDocxParagraphs(null);
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0].config.text).toBe('No content available');
  });

  it('converts supported section types', () => {
    const keyValue = convertSectionToDocx({
      type: 'keyValue',
      data: { Email: 'a@b.com', Empty: '' },
    });
    expect(keyValue).toHaveLength(1);

    const paragraph = convertSectionToDocx({ type: 'paragraph', data: 'Bio text' });
    expect(paragraph).toHaveLength(1);

    const timeline = convertSectionToDocx({
      type: 'timeline',
      data: [
        {
          title: 'Engineer',
          organization: 'Aziron',
          startDate: '2020',
          endDate: '2021',
          description: 'Did work',
          highlights: ['One'],
        },
      ],
    });
    expect(timeline.length).toBeGreaterThan(1);

    const tagsGrouped = convertSectionToDocx({
      type: 'tags',
      data: [{ title: 'Frontend', highlights: ['React', 'JS'] }],
    });
    expect(tagsGrouped).toHaveLength(1);

    const list = convertSectionToDocx({
      type: 'list',
      data: [{ name: 'Cert', issuer: 'Org', date: '2024' }, 'Plain item'],
    });
    expect(list).toHaveLength(2);

    const unsupported = convertSectionToDocx({ type: 'unknown', data: 'x' });
    expect(unsupported).toHaveLength(1);
    expect(unsupported[0].config.text).toBe('Unsupported section type: unknown');
  });

  it('handles edge cases for each section type', () => {
    // keyValue with non-object data => no paragraphs
    expect(convertSectionToDocx({ type: 'keyValue', data: null })).toHaveLength(0);

    // paragraph with non-string data => no paragraphs
    expect(convertSectionToDocx({ type: 'paragraph', data: 123 })).toHaveLength(0);

    // timeline with non-array data => no paragraphs
    expect(convertSectionToDocx({ type: 'timeline', data: 'nope' })).toHaveLength(0);

    // timeline item with no organization, no dates, no description, no highlights
    const minimalTimeline = convertSectionToDocx({
      type: 'timeline',
      data: [{ title: 'Solo Dev' }],
    });
    expect(minimalTimeline).toHaveLength(1);

    // timeline item with only startDate (no endDate)
    const startOnly = convertSectionToDocx({
      type: 'timeline',
      data: [{ title: 'X', startDate: '2019', highlights: ['a', 'b'] }],
    });
    expect(startOnly.length).toBeGreaterThanOrEqual(3);

    // tags with non-array data => no paragraphs
    expect(convertSectionToDocx({ type: 'tags', data: 'nope' })).toHaveLength(0);

    // tags grouped without a title => uses highlights-only paragraph
    const groupedNoTitle = convertSectionToDocx({
      type: 'tags',
      data: [{ highlights: ['React', 'JS'] }],
    });
    expect(groupedNoTitle).toHaveLength(1);

    // tags simple comma-separated fallback (array of strings)
    const simpleTags = convertSectionToDocx({
      type: 'tags',
      data: ['React', 'Vue'],
    });
    expect(simpleTags).toHaveLength(1);

    // list with non-array data => no paragraphs
    expect(convertSectionToDocx({ type: 'list', data: null })).toHaveLength(0);

    // list object item with only name
    const listNameOnly = convertSectionToDocx({
      type: 'list',
      data: [{ name: 'Cert only' }],
    });
    expect(listNameOnly).toHaveLength(1);
  });

  it('converts cards section with all card fields', () => {
    const cards = convertSectionToDocx({
      type: 'cards',
      data: [
        {
          title: 'Project A',
          description: 'A great project',
          tags: ['React', 'Node'],
          metadata: { Role: 'Lead', Year: 2024 },
        },
        {},
      ],
    });
    // title + description + tags + 2 metadata entries from first card = 5 paragraphs
    expect(cards.length).toBeGreaterThanOrEqual(5);
  });

  it('handles cards with non-array data', () => {
    expect(convertSectionToDocx({ type: 'cards', data: 'nope' })).toHaveLength(0);
  });

  it('falls back to JOHN DOE name and skips invisible/personal-info sections', () => {
    const paragraphs = convertDataToDocxParagraphs({
      sections: [
        { id: 'personal-info', type: 'keyValue', data: {} },
        { id: 'hidden', type: 'paragraph', title: 'Hidden', visible: false, data: 'secret' },
        { id: 'shown', type: 'paragraph', title: 'Shown', data: 'visible content' },
      ],
    });
    // name heading (JOHN DOE) should be first
    const nameRun = paragraphs[0].config.children[0];
    expect(nameRun.config.text).toBe('JOHN DOE');
    // hidden section title should not appear
    const allText = JSON.stringify(paragraphs);
    expect(allText).not.toContain('Hidden');
    expect(allText).toContain('Shown');
  });

  it('builds full contact info line when all contact fields present', () => {
    const paragraphs = convertDataToDocxParagraphs({
      sections: [
        {
          id: 'personal-info',
          type: 'keyValue',
          data: {
            Name: 'Jane Smith',
            Email: 'jane@x.com',
            Phone: '123',
            LinkedIn: 'linkedin/jane',
            Location: 'NYC',
          },
        },
      ],
    });
    const contactLine = paragraphs[1].config.children[0].config.text;
    expect(contactLine).toContain('jane@x.com');
    expect(contactLine).toContain('123');
    expect(contactLine).toContain('linkedin/jane');
    expect(contactLine).toContain('NYC');
  });

  it('builds document with fetched logo and section paragraphs', async () => {
    const doc = await professionalDlTemplate({
      documentData: {
        metadata: { author: 'Jane' },
        sections: [
          { id: 'personal-info', type: 'keyValue', data: { Name: 'John Doe', Email: 'a@b.com' } },
          { id: 'summary', type: 'paragraph', title: 'Summary', data: 'Long summary' },
        ],
      },
    });

    expect(window.fetch).toHaveBeenCalledWith('mock-logo-uri');
    expect(doc.type).toBe('Document');

    const section = doc.config.sections[0];
    expect(section.headers.default.type).toBe('Header');
    expect(Array.isArray(section.children)).toBe(true);
    expect(section.children.length).toBeGreaterThan(0);

    const firstPara = section.children[0];
    expect(firstPara.type).toBe('Paragraph');
  });
});
