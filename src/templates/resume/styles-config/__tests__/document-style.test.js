import { describe, expect, it } from 'vitest';

import { PAGE_PADDING, PDF_STYLE_CONFIG } from '../document-style';

describe('document-style config', () => {
  it('exports expected page padding and required class keys', () => {
    expect(PAGE_PADDING).toBe(75);

    expect(PDF_STYLE_CONFIG).toMatchObject({
      documentWrapper: expect.any(String),
      page: expect.stringContaining('w-[900px]'),
      name: expect.stringContaining('text-[24pt]'),
      sectionTitle: expect.stringContaining('text-[18pt]'),
      paragraph: expect.stringContaining('text-justify'),
      footer: expect.stringContaining('text-center'),
    });
  });

  it('keeps timeline/list/tag/card style fragments as strings', () => {
    expect(PDF_STYLE_CONFIG.timelineContainer).toContain('space-y-3.5');
    expect(PDF_STYLE_CONFIG.listItem).toContain('list-disc');
    expect(PDF_STYLE_CONFIG.tag).toContain('rounded');
    expect(PDF_STYLE_CONFIG.card).toContain('bg-gray-50');
  });
});
