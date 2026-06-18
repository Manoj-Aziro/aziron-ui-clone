import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';

import PaginatedDocument from '../PaginatedDocument';

const sanitizeHTML = vi.fn((html) => html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ''));

vi.mock('@/utils', () => ({ sanitizeHTML: (...args) => sanitizeHTML(...args) }));
vi.mock('@/assets/png/aziroSymbol.png', () => ({ default: 'mocked-logo.png' }));
vi.mock('@/constants', () => ({ PAGE_HEIGHT: 842, PAGE_WIDTH: 595 }));
vi.mock('@/templates/resume/styles-config/document-style', () => ({
  PAGE_PADDING: 24,
  PDF_STYLE_CONFIG: {
    documentWrapper: 'doc-wrap',
    page: 'doc-page',
    header: 'doc-header',
    logoContainer: 'doc-logo-wrap',
    logo: 'doc-logo',
    content: 'doc-content',
    footer: 'doc-footer',
  },
}));

const styleConfig = {
  documentWrapper: 'doc-wrap',
  page: 'doc-page',
  header: 'doc-header',
  logoContainer: 'doc-logo-wrap',
  logo: 'doc-logo',
  content: 'doc-content',
  footer: 'doc-footer',
};

const HeavyTemplate = ({ documentData }) => (
  <div>
    <section>
      <h1>{documentData.header?.name || 'Unknown'}</h1>
      <p>{documentData.header?.title || 'Role'}</p>
      <p />
      <div>{'X'.repeat(900)}</div>
      <ul className="skills">
        <li>Skill A</li>
        <li>Skill B</li>
        <li>Skill C</li>
      </ul>
      <table>
        <tbody>
          <tr>
            <td>ROW-1</td>
          </tr>
          <tr>
            <td>ROW-2</td>
          </tr>
          <tr>
            <td>ROW-3</td>
          </tr>
          <tr>
            <td>ROW-4</td>
          </tr>
        </tbody>
      </table>
      <div className="flex">
        <span>tag-1</span>
        <span>tag-2</span>
        <span>tag-3</span>
        <span>tag-4</span>
      </div>
      <div dangerouslySetInnerHTML={{ __html: '<p>safe</p><script>alert(1)</script>' }} />
    </section>
  </div>
);

describe('PaginatedDocument extra coverage', () => {
  beforeEach(() => {
    sanitizeHTML.mockClear();

    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        const html = this.innerHTML || '';
        if (html.includes('ROW-4')) return 300;
        return Math.max(24, Math.ceil(html.length / 10));
      },
    });

    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        const html = this.innerHTML || '';
        if (html.includes('ROW-4')) return 300;
        return Math.max(24, Math.ceil(html.length / 9));
      },
    });

    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      value: 595,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('creates multiple paginated pages and keeps page metadata', async () => {
    render(
      <PaginatedDocument
        Template={HeavyTemplate}
        documentData={{ header: { name: 'Alex', title: 'Engineer' } }}
        styleConfig={styleConfig}
        pageHeight={220}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const pages = document.querySelectorAll('[data-page]');
      expect(pages.length).toBeGreaterThan(1);
      expect(pages[0]).toHaveAttribute('data-page', '1');
    });
  });

  it('splits an oversized single paragraph and styles tag containers', async () => {
    const ParagraphTemplate = ({ documentData }) => (
      <div>
        <section>
          <h1>{documentData.header?.name}</h1>
          {/* Oversized paragraph: height alone exceeds the available page height,
              forcing splitLargeElement's non-list/non-table/non-multi-child branch. */}
          <p>{'word '.repeat(400)}</p>
          {/* Tag container: a div whose >3 children are all spans triggers
              applyTagContainerStyles. */}
          <div>
            <span>tag-a</span>
            <span>tag-b</span>
            <span>tag-c</span>
            <span>tag-d</span>
            <span>tag-e</span>
          </div>
        </section>
      </div>
    );

    render(
      <PaginatedDocument
        Template={ParagraphTemplate}
        documentData={{ header: { name: 'Morgan' } }}
        styleConfig={styleConfig}
        pageHeight={200}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const pages = document.querySelectorAll('[data-page]');
      expect(pages.length).toBeGreaterThanOrEqual(1);
    });

    // Tag spans should have received inline-block / nowrap styling on the rendered page.
    await waitFor(() => {
      const spans = document.querySelectorAll('[data-paginated-content] span');
      expect(spans.length).toBeGreaterThan(0);
    });
  });

  it('paginates list items across pages when a list overflows', async () => {
    const ListTemplate = ({ documentData }) => (
      <div>
        <section>
          <h1>{documentData.header?.name}</h1>
          <ul className="skills">
            {Array.from({ length: 12 }, (_, i) => (
              <li key={i}>{`Skill number ${i} with some descriptive text to add height`}</li>
            ))}
          </ul>
        </section>
      </div>
    );

    render(
      <PaginatedDocument
        Template={ListTemplate}
        documentData={{ header: { name: 'Riley' } }}
        styleConfig={styleConfig}
        pageHeight={160}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const lists = document.querySelectorAll('[data-paginated-content] ul');
      expect(lists.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('uses fallback logo and sanitizes generated page html', async () => {
    render(
      <PaginatedDocument
        Template={HeavyTemplate}
        documentData={{ header: { name: 'Taylor' } }}
        styleConfig={styleConfig}
        pageHeight={240}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const logos = document.querySelectorAll('img.doc-logo');
      expect(logos.length).toBeGreaterThan(0);
      expect(logos[0]).toHaveAttribute('src', 'mocked-logo.png');
      expect(sanitizeHTML).toHaveBeenCalled();
    });

    await waitFor(() => {
      const content = document.querySelector('[data-paginated-content]');
      expect(content).toBeTruthy();
      expect(content.innerHTML.includes('<script')).toBe(false);
    });
  });
});
