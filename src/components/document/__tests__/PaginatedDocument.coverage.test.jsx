import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';

import '@testing-library/jest-dom';

import PaginatedDocument from '../PaginatedDocument';

// sanitizeHTML is mocked to passthrough so we can assert on generated markup.
const sanitizeHTML = vi.fn((html) => html);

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

// availableHeight in the component is:
//   pageHeight - headerH - footerH - PAGE_PADDING*2 - 20 - 10
// With heightFor returning 24 for the (empty) hidden header/footer and
// PAGE_PADDING = 24, a pageHeight of 400 yields ~274px of usable content
// height. 150px per repeated item means one item fits but two overflow, which
// deterministically forces the pagination + splitLargeElement code paths.
const PAGE_HEIGHT_FOR_SPLIT = 400;
const ITEM_HEIGHT = 150;

/**
 * Height oracle used by every test. We drive the layout-measurement code path
 * by deriving a deterministic "height" from the markup inside an element. Each
 * test registers a custom heuristic by setting `heightFor`.
 */
let heightFor = () => 24;

function installHeightMeasurement() {
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() {
      return heightFor(this.outerHTML || '', this.innerHTML || '');
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get() {
      return heightFor(this.outerHTML || '', this.innerHTML || '');
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    value: 595,
  });
}

beforeEach(() => {
  sanitizeHTML.mockClear();
  heightFor = () => 24;
  installHeightMeasurement();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PaginatedDocument splitLargeElement coverage', () => {
  // A single <ul> taller than a page forces the list-split branch inside
  // splitLargeElement. The outer div contains a list, so extractElements
  // recurses and emits individual <li> elements with a list context.
  it('splits an oversized list (ul) across multiple pages', async () => {
    const ListTemplate = () => (
      <div>
        <section>
          <ul className="big-list">
            <li>item-1</li>
            <li>item-2</li>
            <li>item-3</li>
            <li>item-4</li>
            <li>item-5</li>
            <li>item-6</li>
          </ul>
        </section>
      </div>
    );

    heightFor = (outerHTML, innerHTML) => {
      const html = outerHTML || innerHTML || '';
      const liCount = (html.match(/<li/gi) || []).length;
      if (liCount > 0) {
        return liCount * ITEM_HEIGHT; // 1 li fits, 2 li overflow
      }
      return 24;
    };

    render(
      <PaginatedDocument
        Template={ListTemplate}
        documentData={{ header: { name: 'List Person' } }}
        styleConfig={styleConfig}
        pageHeight={PAGE_HEIGHT_FOR_SPLIT}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const pages = document.querySelectorAll('[data-page]');
      expect(pages.length).toBeGreaterThan(1);
    });

    // Every list item should appear somewhere across the rendered pages.
    await waitFor(() => {
      const body = document.body.innerHTML;
      for (let i = 1; i <= 6; i += 1) {
        expect(body).toContain(`item-${i}`);
      }
    });
  });

  // A single <table> taller than a page exercises the table-split branch inside
  // splitLargeElement. The root div has >1 children, so extractElements
  // recurses; the <table> is then emitted as its own element and split by rows.
  it('splits an oversized table across multiple pages', async () => {
    const TableTemplate = () => (
      <div>
        <h2>table-title</h2>
        <section>
          <table className="big-table">
            <tbody>
              <tr>
                <td>cell-1</td>
              </tr>
              <tr>
                <td>cell-2</td>
              </tr>
              <tr>
                <td>cell-3</td>
              </tr>
              <tr>
                <td>cell-4</td>
              </tr>
              <tr>
                <td>cell-5</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    );

    heightFor = (outerHTML, innerHTML) => {
      const html = outerHTML || innerHTML || '';
      const rowCount = (html.match(/<tr/gi) || []).length;
      if (rowCount > 0) {
        return rowCount * ITEM_HEIGHT; // 1 row fits, 2 rows overflow
      }
      if (html.includes('table-title')) return 30;
      return 24;
    };

    render(
      <PaginatedDocument
        Template={TableTemplate}
        documentData={{ header: { name: 'Table Person' } }}
        styleConfig={styleConfig}
        pageHeight={PAGE_HEIGHT_FOR_SPLIT}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const pages = document.querySelectorAll('[data-page]');
      expect(pages.length).toBeGreaterThan(1);
    });

    await waitFor(() => {
      const body = document.body.innerHTML;
      for (let i = 1; i <= 5; i += 1) {
        expect(body).toContain(`cell-${i}`);
      }
    });
  });

  // A single-child div is kept as one unit by extractElements (the "single
  // child div - keep as unit" path). When it overflows, it is passed to
  // splitLargeElement, which keeps non-(ul/ol/table/multi-child-div) elements
  // as-is (the fallback branch).
  it('keeps an oversized single-child div as one unit', async () => {
    const SingleChildDivTemplate = () => (
      <div>
        <h2>unit-title</h2>
        <section>
          <div className="single-unit">
            <p>only-child-paragraph with a lot of text content here</p>
          </div>
        </section>
      </div>
    );

    heightFor = (outerHTML, innerHTML) => {
      const html = outerHTML || innerHTML || '';
      if (html.includes('only-child-paragraph')) {
        return 900; // larger than any page -> overflow + split attempt
      }
      if (html.includes('unit-title')) return 30;
      return 24;
    };

    render(
      <PaginatedDocument
        Template={SingleChildDivTemplate}
        documentData={{ header: { name: 'Unit Person' } }}
        styleConfig={styleConfig}
        pageHeight={PAGE_HEIGHT_FOR_SPLIT}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const pages = document.querySelectorAll('[data-page]');
      expect(pages.length).toBeGreaterThanOrEqual(1);
    });

    await waitFor(() => {
      const body = document.body.innerHTML;
      expect(body).toContain('only-child-paragraph');
      expect(body).toContain('unit-title');
    });
  });

  // An oversized non-splittable element (a single <p>) hits the "else" branch
  // which keeps it as-is, plus the final fallback return.
  it('keeps an oversized non-splittable element (p) as a single block', async () => {
    const ParagraphTemplate = () => (
      <div>
        <h2>para-title</h2>
        <section>
          <p className="giant-para">{'word '.repeat(50)}</p>
        </section>
      </div>
    );

    heightFor = (outerHTML, innerHTML) => {
      const html = outerHTML || innerHTML || '';
      if (html.includes('giant-para')) {
        return 900; // always larger than any page -> triggers split attempt
      }
      if (html.includes('para-title')) return 30;
      return 24;
    };

    render(
      <PaginatedDocument
        Template={ParagraphTemplate}
        documentData={{ header: { name: 'Para Person' } }}
        styleConfig={styleConfig}
        pageHeight={PAGE_HEIGHT_FOR_SPLIT}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const pages = document.querySelectorAll('[data-page]');
      expect(pages.length).toBeGreaterThanOrEqual(1);
    });

    await waitFor(() => {
      const body = document.body.innerHTML;
      expect(body).toContain('giant-para');
    });
  });
});

describe('PaginatedDocument extraction + styling branches', () => {
  // Drives applyTagContainerStyles: a div with >3 span children that are ALL
  // spans. Wrapped so it is the single child of a parent div and is kept as a
  // unit, preserving the tag container in page output.
  it('applies tag-container flex styling to a div of spans', async () => {
    const TagTemplate = () => (
      <div>
        <section>
          <div className="tag-wrapper">
            <div className="tags">
              <span>tag-a</span>
              <span>tag-b</span>
              <span>tag-c</span>
              <span>tag-d</span>
            </div>
          </div>
        </section>
      </div>
    );

    heightFor = () => 24; // everything fits on one page

    render(
      <PaginatedDocument
        Template={TagTemplate}
        documentData={{ header: { name: 'Tag Person' } }}
        styleConfig={styleConfig}
        pageHeight={842}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      expect(sanitizeHTML).toHaveBeenCalled();
    });

    await waitFor(() => {
      const content = document.querySelector('[data-paginated-content]');
      expect(content).toBeTruthy();
      expect(content.innerHTML).toContain('tag-a');
      // applyTagContainerStyles writes display:flex onto the container.
      expect(content.innerHTML).toMatch(/display:\s*flex/);
      // and white-space: nowrap onto each span child.
      expect(content.innerHTML).toMatch(/white-space:\s*nowrap/);
    });
  });

  // Drives applyFlexContainerStyles: a page containing an element with a class
  // matching [class*="flex"].
  it('applies flex-wrap styling to flex containers', async () => {
    const FlexTemplate = () => (
      <div>
        <section>
          <div className="row-flex">
            <p>flex-child-1</p>
            <p>flex-child-2</p>
          </div>
        </section>
      </div>
    );

    heightFor = () => 24;

    render(
      <PaginatedDocument
        Template={FlexTemplate}
        documentData={{ header: { name: 'Flex Person' } }}
        styleConfig={styleConfig}
        pageHeight={842}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const content = document.querySelector('[data-paginated-content]');
      expect(content).toBeTruthy();
      expect(content.innerHTML).toContain('flex-child-1');
    });

    await waitFor(() => {
      const content = document.querySelector('[data-paginated-content]');
      // applyFlexContainerStyles appends flex-wrap: wrap to matched containers.
      expect(content.innerHTML).toMatch(/flex-wrap:\s*wrap/);
    });
  });

  // Drives the empty-element skip: elements without text and without an <img>
  // are skipped, while a list with NO <li> children hits the appendListItems
  // early return.
  it('skips empty elements and lists without list items', async () => {
    const EmptyTemplate = () => (
      <div>
        <section>
          <p>{' '}</p>
          <p />
          <ul className="weird-list">
            <div>not-an-li-but-has-text</div>
          </ul>
          <h2>visible-heading</h2>
        </section>
      </div>
    );

    heightFor = () => 24;

    render(
      <PaginatedDocument
        Template={EmptyTemplate}
        documentData={{ header: { name: 'Empty Person' } }}
        styleConfig={styleConfig}
        pageHeight={842}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const content = document.querySelector('[data-paginated-content]');
      expect(content).toBeTruthy();
      expect(content.innerHTML).toContain('visible-heading');
    });
  });

  // Drives the img-bearing empty element keep path: an element with no text but
  // containing an <img> is NOT skipped.
  it('keeps an otherwise-empty element that contains an image', async () => {
    const ImgTemplate = () => (
      <div>
        <section>
          <div className="img-only">
            <img src="x.png" alt="pic" />
          </div>
          <h2>after-image</h2>
        </section>
      </div>
    );

    heightFor = () => 24;

    render(
      <PaginatedDocument
        Template={ImgTemplate}
        documentData={{ header: { name: 'Img Person' } }}
        styleConfig={styleConfig}
        pageHeight={842}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const content = document.querySelector('[data-paginated-content]');
      expect(content?.innerHTML).toContain('after-image');
    });

    await waitFor(() => {
      const content = document.querySelector('[data-paginated-content]');
      expect(content.querySelector('img[alt="pic"]')).toBeTruthy();
    });
  });
});

describe('PaginatedDocument list pagination + wrapper branches', () => {
  // Drives list wrapper styling with an inline style attribute, switching list
  // contexts (ul -> ol), and list-item overflow that empties and removes the
  // current wrapper before starting a new page.
  it('paginates list items, carrying inline list styles and overflow', async () => {
    const StyledListTemplate = () => (
      <div>
        <section>
          {/* a heading first so a non-list element resets the wrapper */}
          <h2>skills-heading</h2>
          {/* inline style object renders as a style attribute on the <ul> */}
          <ul className="styled-list" style={{ marginLeft: '12px' }}>
            <li>li-1</li>
            <li>li-2</li>
            <li>li-3</li>
            <li>li-4</li>
          </ul>
          {/* a second list with a DIFFERENT class to force a new wrapper */}
          <ol className="other-list">
            <li>oli-1</li>
            <li>oli-2</li>
          </ol>
        </section>
      </div>
    );

    heightFor = (outerHTML, innerHTML) => {
      const html = outerHTML || innerHTML || '';
      const liCount = (html.match(/<li/gi) || []).length;
      if (liCount > 0) {
        return liCount * ITEM_HEIGHT; // 1 li fits, 2 li overflow
      }
      if (html.includes('skills-heading')) return 30;
      return 24;
    };

    render(
      <PaginatedDocument
        Template={StyledListTemplate}
        documentData={{ header: { name: 'Styled Person' } }}
        styleConfig={styleConfig}
        pageHeight={PAGE_HEIGHT_FOR_SPLIT}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const pages = document.querySelectorAll('[data-page]');
      expect(pages.length).toBeGreaterThan(1);
    });

    await waitFor(() => {
      const body = document.body.innerHTML;
      expect(body).toContain('li-1');
      expect(body).toContain('oli-1');
      // The inline style attribute should be carried onto a rebuilt wrapper.
      expect(body).toContain('margin-left: 12px');
    });
  });
});

describe('PaginatedDocument guard branches', () => {
  // When the template renders nothing structural, the effect still runs and
  // produces zero/one page without throwing.
  it('handles a template with no extractable content', async () => {
    const BlankTemplate = () => <div />;

    heightFor = () => 24;

    render(
      <PaginatedDocument
        Template={BlankTemplate}
        documentData={{ header: { name: 'Blank' } }}
        styleConfig={styleConfig}
        pageHeight={842}
        pageWidth={595}
      />
    );

    await waitFor(() => {
      const wrapper = document.querySelector('.doc-wrap');
      expect(wrapper).toBeInTheDocument();
    });
  });
});
