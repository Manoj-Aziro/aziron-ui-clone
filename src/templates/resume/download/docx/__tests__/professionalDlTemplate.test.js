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
