import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DynamicMetadataViewer from '../DynamicMetadataViewer';

// The component relies on the real @json-render/react createRenderer, which
// renders the generated spec into real DOM in jsdom (verified). We therefore
// exercise behavior end-to-end rather than mocking the renderer.

function renderViewer(props = {}) {
  return render(
    <DynamicMetadataViewer
      fileInfo={{ documentType: 'Contract', extractionStatus: 'completed' }}
      metadata={{}}
      loading={false}
      {...props}
    />
  );
}

describe('DynamicMetadataViewer — loading & empty states', () => {
  it('renders skeleton file info when no fileInfo is provided', () => {
    const { container } = render(
      <DynamicMetadataViewer fileInfo={null} metadata={{}} loading={false} />
    );
    // SkeletonFileInfo uses animate-pulse
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
  });

  it('renders skeleton cards while loading', () => {
    const { container } = renderViewer({
      loading: true,
      metadata: { parties: { client: 'Acme' } },
    });
    // 4 SkeletonCard + (fileInfo provided so no skeleton file info)
    const pulses = container.querySelectorAll('.animate-pulse');
    expect(pulses.length).toBe(4);
  });

  it('shows the empty placeholder when metadata is empty and not loading', () => {
    renderViewer({ metadata: {} });
    expect(screen.getByText('No metadata extracted yet.')).toBeInTheDocument();
  });

  it('shows the empty placeholder when metadata is null', () => {
    renderViewer({ metadata: null });
    expect(screen.getByText('No metadata extracted yet.')).toBeInTheDocument();
  });

  it('skips top-level keys whose value is null/undefined', () => {
    renderViewer({ metadata: { ignored: null, also: undefined, real: { name: 'X' } } });
    // null/undefined sections are skipped; only the real one renders
    expect(screen.getByText('Real')).toBeInTheDocument();
    expect(screen.queryByText('Ignored')).not.toBeInTheDocument();
    expect(screen.queryByText('Also')).not.toBeInTheDocument();
  });

  it('skips a section whose object expands to no children', () => {
    // empty object → no children → section skipped
    renderViewer({ metadata: { emptySection: {}, kept: { v: 1 } } });
    expect(screen.queryByText('Empty Section')).not.toBeInTheDocument();
    expect(screen.getByText('Kept')).toBeInTheDocument();
  });
});

describe('DynamicMetadataViewer — FileInfoStrip', () => {
  it('renders doc type, status, version, file name and size', () => {
    renderViewer({
      fileInfo: {
        documentType: 'Service Agreement',
        version: '2',
        fileName: 'agreement.pdf',
        fileSize: 2048,
        extractionStatus: 'completed',
      },
    });
    expect(screen.getByText('Service Agreement')).toBeInTheDocument();
    expect(screen.getByText('v2')).toBeInTheDocument();
    expect(screen.getByText('agreement.pdf')).toBeInTheDocument();
    expect(screen.getByText('completed')).toBeInTheDocument();
    // 2048 bytes -> 2 KB
    expect(screen.getByText('2 KB')).toBeInTheDocument();
  });

  it('formats bytes in B, KB and MB ranges', () => {
    const { rerender } = render(
      <DynamicMetadataViewer
        fileInfo={{ documentType: 'D', fileSize: 512, extractionStatus: 'pending' }}
        metadata={{}}
        loading={false}
      />
    );
    expect(screen.getByText('512 B')).toBeInTheDocument();

    rerender(
      <DynamicMetadataViewer
        fileInfo={{ documentType: 'D', fileSize: 5 * 1024 * 1024, extractionStatus: 'pending' }}
        metadata={{}}
        loading={false}
      />
    );
    expect(screen.getByText('5.0 MB')).toBeInTheDocument();
  });

  it('uses the fallback status style when status is unknown', () => {
    renderViewer({
      fileInfo: { documentType: 'D', extractionStatus: 'weird-status' },
    });
    const badge = screen.getByText('weird-status');
    // fallback is the pending (yellow) style
    expect(badge.className).toMatch(/yellow/);
  });

  it('renders the id/collectionId/createdAt secondary row', () => {
    renderViewer({
      fileInfo: {
        documentType: 'D',
        extractionStatus: 'completed',
        id: 'abcdef1234567890',
        azironCollectionId: 'collectionXYZ123',
        createdAt: '2024-01-15T10:30:00Z',
      },
    });
    // id is sliced to first 8 chars
    expect(screen.getByText(/doc: abcdef12/)).toBeInTheDocument();
    expect(screen.getByText(/kb: collecti/)).toBeInTheDocument();
  });
});

describe('DynamicMetadataViewer — scalar formatting', () => {
  it('formats booleans as Yes / No', () => {
    renderViewer({ metadata: { flags: { active: true, archived: false } } });
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('No')).toBeInTheDocument();
  });

  it('renders an em-dash for empty-string scalar values', () => {
    renderViewer({ metadata: { info: { note: '' } } });
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('formats ISO dates using en-IN locale', () => {
    renderViewer({ metadata: { dates: { start_date: '2024-03-05' } } });
    // 5 Mar 2024
    expect(screen.getByText(/Mar/)).toBeInTheDocument();
    expect(screen.getByText(/2024/)).toBeInTheDocument();
  });

  it('formats percent-keyed numbers with a % suffix', () => {
    renderViewer({ metadata: { tax: { gst_rate: 18 } } });
    expect(screen.getByText('18%')).toBeInTheDocument();
  });

  it('formats currency-keyed numbers as INR currency', () => {
    renderViewer({ metadata: { financial: { total_amount: 50000 } } });
    // Intl currency INR -> contains ₹ and grouped digits
    expect(screen.getByText(/₹/)).toBeInTheDocument();
  });

  it('formats plain numbers with locale grouping', () => {
    renderViewer({ metadata: { counts: { items: 12345 } } });
    // en-IN grouping for 12345 -> 12,345
    expect(screen.getByText('12,345')).toBeInTheDocument();
  });

  it('renders plain string scalars as-is', () => {
    renderViewer({ metadata: { meta: { label_text: 'Hello World' } } });
    expect(screen.getByText('Hello World')).toBeInTheDocument();
  });
});

describe('DynamicMetadataViewer — arrays', () => {
  it('renders a primitive array as a tag list', () => {
    renderViewer({ metadata: { scope: { tags_list: ['alpha', 'beta', 'gamma'] } } });
    expect(screen.getByText('alpha')).toBeInTheDocument();
    expect(screen.getByText('beta')).toBeInTheDocument();
    expect(screen.getByText('gamma')).toBeInTheDocument();
  });

  it('renders an array of objects as a data table', () => {
    renderViewer({
      metadata: {
        signatories: {
          people: [
            { name: 'Alice', role: 'CEO' },
            { name: 'Bob', role: 'CTO' },
          ],
        },
      },
    });
    // table columns
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('name')).toBeInTheDocument();
    expect(screen.getByText('role')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('unions columns across rows with differing shapes and fills missing cells', () => {
    renderViewer({
      metadata: {
        records: {
          rows: [{ a: 1 }, { b: 2 }],
        },
      },
    });
    const table = screen.getByRole('table');
    expect(within(table).getByText('a')).toBeInTheDocument();
    expect(within(table).getByText('b')).toBeInTheDocument();
  });

  it('renders a mixed (objects + primitives) array as a stringified tag list', () => {
    renderViewer({
      metadata: {
        mixed: {
          items: ['plain', { nested: true }],
        },
      },
    });
    expect(screen.getByText('plain')).toBeInTheDocument();
    // object stringified via String() -> [object Object]
    expect(screen.getByText('[object Object]')).toBeInTheDocument();
  });

  it('ignores empty arrays', () => {
    renderViewer({ metadata: { section: { emptyArr: [], kept: 'value' } } });
    expect(screen.getByText('value')).toBeInTheDocument();
    expect(screen.queryByText('Empty Arr')).not.toBeInTheDocument();
  });

  it('renders a top-level scalar metadata value as its own section', () => {
    renderViewer({ metadata: { summary: 'A short summary' } });
    // Both the section header and the fact-row label read "Summary"
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.getByText('A short summary')).toBeInTheDocument();
  });

  it('renders a top-level array metadata value as a section', () => {
    renderViewer({ metadata: { keywords: ['x', 'y'] } });
    expect(screen.getByRole('heading', { name: 'Keywords' })).toBeInTheDocument();
    expect(screen.getByText('x')).toBeInTheDocument();
    expect(screen.getByText('y')).toBeInTheDocument();
  });
});

describe('DynamicMetadataViewer — nested objects & table cell coercion', () => {
  it('renders a nested object as a NestedCard', () => {
    renderViewer({
      metadata: {
        parties: {
          client: { name: 'Acme', address: { city: 'NYC', zip: '10001' } },
        },
      },
    });
    // NestedCard titles
    expect(screen.getByText('Client')).toBeInTheDocument();
    expect(screen.getByText('Address')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('NYC')).toBeInTheDocument();
  });

  it('joins nested object values when used inside a table cell', () => {
    renderViewer({
      metadata: {
        list: {
          entries: [{ detail: { a: 'one', b: 'two', empty: '' } }],
        },
      },
    });
    const table = screen.getByRole('table');
    // formatScalar joins non-empty leaf values with " · "
    expect(within(table).getByText('one · two')).toBeInTheDocument();
  });

  it('comma-joins array values when used inside a table cell', () => {
    renderViewer({
      metadata: {
        list: {
          entries: [{ tags: ['a', 'b', null, 'c'] }],
        },
      },
    });
    const table = screen.getByRole('table');
    expect(within(table).getByText('a, b, c')).toBeInTheDocument();
  });
});

describe('DynamicMetadataViewer — section icons', () => {
  it.each([
    ['financial', 'Financial'],
    ['dates', 'Dates'],
    ['legal', 'Legal'],
    ['scope', 'Scope'],
    ['document', 'Document'],
    ['signatories', 'Signatories'],
    ['unknown_section', 'Unknown Section'],
  ])('renders an icon for the %s section', (key, title) => {
    renderViewer({ metadata: { [key]: { field_one: 'v' } } });
    const heading = screen.getByText(title);
    // Each SectionCard header contains an svg icon sibling
    const header = heading.closest('div');
    expect(header.querySelector('svg')).toBeInTheDocument();
  });
});

describe('DynamicMetadataViewer — inline editing', () => {
  it('does NOT show edit affordances when not editable', () => {
    renderViewer({ metadata: { parties: { client_name: 'Acme' } } });
    expect(screen.queryByTitle('Edit value')).not.toBeInTheDocument();
  });

  it('does NOT show edit affordances when editable but no onMetadataChange', () => {
    renderViewer({ metadata: { parties: { client_name: 'Acme' } }, editable: true });
    expect(screen.queryByTitle('Edit value')).not.toBeInTheDocument();
  });

  it('shows a pencil edit button when editable and onMetadataChange provided', () => {
    renderViewer({
      metadata: { parties: { client_name: 'Acme' } },
      editable: true,
      onMetadataChange: vi.fn(),
    });
    expect(screen.getByTitle('Edit value')).toBeInTheDocument();
  });

  it('enters edit mode, commits a string change and reports updated metadata', async () => {
    const user = userEvent.setup();
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { parties: { client_name: 'Acme' } },
      editable: true,
      onMetadataChange,
    });

    await user.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('Acme');

    await user.clear(input);
    await user.type(input, 'Globex');
    await user.click(screen.getByTitle('Save'));

    expect(onMetadataChange).toHaveBeenCalledWith({ parties: { client_name: 'Globex' } });
  });

  it('commits on Enter keypress', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { parties: { client_name: 'Acme' } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Initech' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onMetadataChange).toHaveBeenCalledWith({ parties: { client_name: 'Initech' } });
  });

  it('cancels on Escape without reporting a change', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { parties: { client_name: 'Acme' } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Discarded' } });
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(onMetadataChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('cancels via the cancel (X) button', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { parties: { client_name: 'Acme' } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    // mouseDown on the cancel button calls preventDefault (so the input's onBlur
    // does not fire first) — exercise that handler before the click.
    fireEvent.mouseDown(screen.getByTitle('Cancel'));
    fireEvent.click(screen.getByTitle('Cancel'));

    expect(onMetadataChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('commits via the save button with its mouseDown preventDefault handler', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { parties: { client_name: 'Acme' } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Pied Piper' } });
    fireEvent.mouseDown(screen.getByTitle('Save'));
    fireEvent.click(screen.getByTitle('Save'));

    expect(onMetadataChange).toHaveBeenCalledWith({ parties: { client_name: 'Pied Piper' } });
  });

  it('commits on blur of the input', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { parties: { client_name: 'Acme' } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Hooli' } });
    fireEvent.blur(input);

    expect(onMetadataChange).toHaveBeenCalledWith({ parties: { client_name: 'Hooli' } });
  });

  it('preserves numeric type when editing a number field', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { financial: { count_items: 5 } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '42' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onMetadataChange).toHaveBeenCalledWith({ financial: { count_items: 42 } });
  });

  it('keeps the raw string when a number field is edited to a non-number', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { financial: { count_items: 5 } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'not-a-number' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onMetadataChange).toHaveBeenCalledWith({
      financial: { count_items: 'not-a-number' },
    });
  });

  it('preserves boolean type when editing a boolean field', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { flags: { is_active: false } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'true' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onMetadataChange).toHaveBeenCalledWith({ flags: { is_active: true } });
  });

  it('initializes the editor with an empty string when rawValue is empty', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { info: { note_field: '' } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    expect(screen.getByRole('textbox')).toHaveValue('');
  });

  it('renders a long value in stacked layout and supports editing it', () => {
    const longValue = 'x'.repeat(120);
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { notes: { long_field: longValue } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue(longValue);
    fireEvent.change(input, { target: { value: 'short' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onMetadataChange).toHaveBeenCalledWith({ notes: { long_field: 'short' } });
  });

  it('edits a deeply nested scalar and rebuilds the full metadata via setDeep', () => {
    const onMetadataChange = vi.fn();
    renderViewer({
      metadata: { parties: { client: { contact: { email_id: 'a@b.com' } } } },
      editable: true,
      onMetadataChange,
    });

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'new@b.com' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onMetadataChange).toHaveBeenCalledWith({
      parties: { client: { contact: { email_id: 'new@b.com' } } },
    });
  });
});

describe('DynamicMetadataViewer — recompute on prop changes', () => {
  it('rebuilds the spec when metadata changes', () => {
    const { rerender } = render(
      <DynamicMetadataViewer
        fileInfo={{ documentType: 'D', extractionStatus: 'completed' }}
        metadata={{ a: { first_field: 'one' } }}
        loading={false}
      />
    );
    expect(screen.getByText('one')).toBeInTheDocument();

    rerender(
      <DynamicMetadataViewer
        fileInfo={{ documentType: 'D', extractionStatus: 'completed' }}
        metadata={{ b: { second_field: 'two' } }}
        loading={false}
      />
    );
    expect(screen.getByText('two')).toBeInTheDocument();
    expect(screen.queryByText('one')).not.toBeInTheDocument();
  });
});
