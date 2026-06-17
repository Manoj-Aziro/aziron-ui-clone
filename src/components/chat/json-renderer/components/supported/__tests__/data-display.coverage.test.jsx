import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

// Mock the content module so we don't pull in ChatImage / lucide / auth hooks.
// data-display.jsx only consumes ListRenderer from here.
vi.mock('../content', () => ({
  ListRenderer: ({ element }) => (
    <ul data-testid="list-renderer">
      {(element?.props?.items || []).map((item, index) => (
        <li key={`mock-li-${index}`}>{String(item)}</li>
      ))}
    </ul>
  ),
}));

import {
  TableBodyRenderer,
  TableRenderer,
  TimelineRenderer,
  AccordionRenderer,
  TabsRenderer,
  TreeRenderer,
  MenuRenderer,
} from '../data-display';

describe('TableRenderer', () => {
  it('renders headers (object form) and object rows mapped by header keys', () => {
    const element = {
      props: {
        headers: [
          { key: 'name', label: 'Name' },
          { key: 'age', label: 'Age' },
        ],
        rows: [
          { name: 'Alice', age: 30 },
          { name: 'Bob', age: 25 },
        ],
      },
    };
    render(<TableRenderer element={element} />);

    // header labels render in thead
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Age')).toBeInTheDocument();

    // cells resolved from header keys
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();

    // exactly two header cells
    const headerCells = document.querySelectorAll('thead th');
    expect(headerCells).toHaveLength(2);
  });

  it('handles header objects with accessor/id/title/label fallbacks', () => {
    const element = {
      props: {
        // first uses accessor + title, second uses id only, third uses label only
        columns: [
          { accessor: 'col_a', title: 'Column A' },
          { id: 'col_b' },
          { label: 'Just Label' },
        ],
        data: [{ col_a: 'va', col_b: 'vb', 'Just Label': 'vc' }],
      },
    };
    render(<TableRenderer element={element} />);

    expect(screen.getByText('Column A')).toBeInTheDocument();
    // header with only id => key=col_b, label falls back to key
    expect(screen.getByText('col_b')).toBeInTheDocument();
    expect(screen.getByText('Just Label')).toBeInTheDocument();

    expect(screen.getByText('va')).toBeInTheDocument();
    expect(screen.getByText('vb')).toBeInTheDocument();
    expect(screen.getByText('vc')).toBeInTheDocument();
  });

  it('uses col-index fallback when header object has no identifying fields', () => {
    const element = {
      props: {
        headers: [{}],
        rows: [{ 'col-0': 'zero' }],
      },
    };
    render(<TableRenderer element={element} />);
    // label falls back to key "col-0"
    expect(screen.getByText('col-0')).toBeInTheDocument();
    expect(screen.getByText('zero')).toBeInTheDocument();
  });

  it('renders string/primitive headers', () => {
    const element = {
      props: {
        headers: ['First', 'Second'],
        rows: [['a', 'b']],
      },
    };
    render(<TableRenderer element={element} />);
    expect(screen.getByText('First')).toBeInTheDocument();
    expect(screen.getByText('Second')).toBeInTheDocument();
    expect(screen.getByText('a')).toBeInTheDocument();
    expect(screen.getByText('b')).toBeInTheDocument();
  });

  it('renders no thead when there are no headers and infers header defs from object rows', () => {
    const element = {
      props: {
        rows: [{ x: 1, y: 2 }],
      },
    };
    render(<TableRenderer element={element} />);
    // No header definitions -> no thead element
    expect(document.querySelector('thead')).toBeNull();
    // inferHeaderDefs -> object values still rendered
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('renders an empty table when props are missing entirely', () => {
    render(<TableRenderer element={{}} />);
    expect(document.querySelector('table')).toBeInTheDocument();
    expect(document.querySelector('thead')).toBeNull();
    expect(document.querySelectorAll('tbody tr')).toHaveLength(0);
  });
});

describe('TableBodyRenderer', () => {
  it('renders array rows directly as cells', () => {
    render(
      <table>
        <TableBodyRenderer rows={[['p', 'q']]} headerDefs={[]} />
      </table>
    );
    expect(screen.getByText('p')).toBeInTheDocument();
    expect(screen.getByText('q')).toBeInTheDocument();
  });

  it('renders object rows by Object.values when no header defs and rows are objects', () => {
    // inferHeaderDefs finds the first object row; cells map by inferred keys
    render(
      <table>
        <TableBodyRenderer rows={[{ a: 'one', b: 'two' }]} headerDefs={[]} />
      </table>
    );
    expect(screen.getByText('one')).toBeInTheDocument();
    expect(screen.getByText('two')).toBeInTheDocument();
  });

  it('falls back to Object.values when headerDefs empty but inferHeaderDefs cannot find object row', () => {
    // A non-array, non-object primitive row -> resolveRowCells returns [row]
    render(
      <table>
        <TableBodyRenderer rows={['scalar']} headerDefs={[]} />
      </table>
    );
    expect(screen.getByText('scalar')).toBeInTheDocument();
  });

  it('handles null/undefined rows by rendering an empty cell', () => {
    render(
      <table>
        <TableBodyRenderer rows={[null]} headerDefs={[]} />
      </table>
    );
    const tds = document.querySelectorAll('tbody td');
    // resolveRowCells(null) -> [null]; str(null) -> ''
    expect(tds).toHaveLength(1);
    expect(tds[0].textContent).toBe('');
  });

  // NOTE: line 42 of data-display.jsx (`return Object.values(row)` inside
  // resolveRowCells) is effectively unreachable via the exported components:
  // TableBodyRenderer always computes effectiveHeaderDefs via inferHeaderDefs,
  // which returns a non-empty list whenever ANY row is an object. So an object
  // row can never reach resolveRowCells with empty headerDefs. The earlier
  // "Object.values when no header defs" body test still exercises the rest of
  // that branch; line 42 itself remains uncovered (defensive/dead).

  it('uses provided headerDefs to pull values from object rows', () => {
    render(
      <table>
        <TableBodyRenderer
          rows={[{ name: 'Z', extra: 'ignored' }]}
          headerDefs={[{ key: 'name', label: 'Name' }]}
        />
      </table>
    );
    expect(screen.getByText('Z')).toBeInTheDocument();
    expect(screen.queryByText('ignored')).toBeNull();
  });

  it('renders missing object values as empty cells when header key absent', () => {
    render(
      <table>
        <TableBodyRenderer
          rows={[{ other: 'x' }]}
          headerDefs={[{ key: 'name', label: 'Name' }]}
        />
      </table>
    );
    const tds = document.querySelectorAll('tbody td');
    expect(tds).toHaveLength(1);
    expect(tds[0].textContent).toBe('');
  });
});

describe('TimelineRenderer', () => {
  it('renders items using title/description fields', () => {
    const element = {
      props: {
        items: [{ title: 'Start', description: 'Began work' }],
      },
    };
    render(<TimelineRenderer element={element} />);
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(screen.getByText('Began work')).toBeInTheDocument();
  });

  it('falls back to label/content fields and reads events prop', () => {
    const element = {
      props: {
        events: [{ label: 'Event L', content: 'Content C' }],
      },
    };
    render(<TimelineRenderer element={element} />);
    expect(screen.getByText('Event L')).toBeInTheDocument();
    expect(screen.getByText('Content C')).toBeInTheDocument();
  });

  it('renders empty strings for missing fields and null items', () => {
    const element = { props: { items: [null, {}] } };
    const { container } = render(<TimelineRenderer element={element} />);
    // two timeline rows
    expect(container.querySelectorAll('.flex.gap-2')).toHaveLength(2);
  });

  it('renders nothing extra when no items present', () => {
    const { container } = render(<TimelineRenderer element={{}} />);
    expect(container.querySelectorAll('.flex.gap-2')).toHaveLength(0);
  });
});

describe('AccordionRenderer', () => {
  it('renders summary and content from title/content', () => {
    const element = {
      props: { items: [{ title: 'Section', content: 'Body' }] },
    };
    render(<AccordionRenderer element={element} />);
    expect(screen.getByText('Section')).toBeInTheDocument();
    expect(screen.getByText('Body')).toBeInTheDocument();
    expect(document.querySelector('details')).toBeInTheDocument();
  });

  it('falls back to label/description', () => {
    const element = {
      props: { items: [{ label: 'Lbl', description: 'Desc' }] },
    };
    render(<AccordionRenderer element={element} />);
    expect(screen.getByText('Lbl')).toBeInTheDocument();
    expect(screen.getByText('Desc')).toBeInTheDocument();
  });

  it('renders empty accordion when items missing', () => {
    render(<AccordionRenderer element={{}} />);
    expect(document.querySelector('details')).toBeNull();
  });
});

describe('TabsRenderer', () => {
  it('renders tab pills and first tab content', () => {
    const element = {
      props: {
        tabs: [
          { label: 'Tab 1', content: 'First content' },
          { title: 'Tab 2' },
        ],
      },
    };
    render(<TabsRenderer element={element} />);
    expect(screen.getByText('Tab 1')).toBeInTheDocument();
    expect(screen.getByText('Tab 2')).toBeInTheDocument();
    expect(screen.getByText('First content')).toBeInTheDocument();
  });

  it('reads items prop and renders no content panel when first tab has no content', () => {
    const element = {
      props: {
        items: [{ title: 'Only Tab' }],
      },
    };
    const { container } = render(<TabsRenderer element={element} />);
    expect(screen.getByText('Only Tab')).toBeInTheDocument();
    // content panel (the bordered p-3 box) should not exist
    expect(container.querySelector('.p-3')).toBeNull();
  });

  it('renders no content panel when there are no tabs at all', () => {
    const { container } = render(<TabsRenderer element={{}} />);
    expect(container.querySelector('.p-3')).toBeNull();
  });
});

describe('TreeRenderer', () => {
  it('dumps nodes prop as JSON', () => {
    const element = { props: { nodes: { a: 1 } } };
    render(<TreeRenderer element={element} />);
    const pre = document.querySelector('pre');
    expect(pre).toBeInTheDocument();
    expect(pre.textContent).toContain('"a": 1');
  });

  it('falls back to tree prop', () => {
    const element = { props: { tree: { b: 2 } } };
    render(<TreeRenderer element={element} />);
    expect(document.querySelector('pre').textContent).toContain('"b": 2');
  });

  it('falls back to dumping the whole props object', () => {
    const element = { props: { something: 'else' } };
    render(<TreeRenderer element={element} />);
    expect(document.querySelector('pre').textContent).toContain('"something": "else"');
  });
});

describe('MenuRenderer', () => {
  it('maps item objects to label strings and delegates to ListRenderer', () => {
    const element = {
      props: { items: [{ label: 'Home' }, { label: 'About' }] },
    };
    render(<MenuRenderer element={element} />);
    const list = screen.getByTestId('list-renderer');
    expect(within(list).getByText('Home')).toBeInTheDocument();
    expect(within(list).getByText('About')).toBeInTheDocument();
  });

  it('handles primitive items (no label) by stringifying them', () => {
    const element = { props: { items: ['Plain', 42] } };
    render(<MenuRenderer element={element} />);
    const list = screen.getByTestId('list-renderer');
    expect(within(list).getByText('Plain')).toBeInTheDocument();
    expect(within(list).getByText('42')).toBeInTheDocument();
  });

  it('renders an empty list when items missing', () => {
    render(<MenuRenderer element={{}} />);
    const list = screen.getByTestId('list-renderer');
    expect(list.querySelectorAll('li')).toHaveLength(0);
  });
});
