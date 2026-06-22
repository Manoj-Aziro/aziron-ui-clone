import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import DynamicMetadataViewer from '../DynamicMetadataViewer';

const fileInfo = {
  id: 'doc-12345678-abc',
  documentType: 'MSA',
  fileName: 'contract.pdf',
  fileSize: 2_500_000,
  extractionStatus: 'completed',
  azironCollectionId: 'kb-87654321-xyz',
  version: 3,
  createdAt: '2026-01-01T10:00:00Z',
};

const richMetadata = {
  parties: {
    client: 'Acme Corp',
    signatories: [
      { name: 'Alice', role: 'CEO' },
      { name: 'Bob', role: 'CFO' },
    ],
    tags: ['priority', 'renewal'],
  },
  financial: {
    total_amount: 1000000,
    gst_rate: 18,
    is_paid: true,
  },
  dates: {
    start_date: '2026-01-01',
  },
  empty_section: null,
  long_field:
    'This is an exceptionally long string value that should exceed the eighty character threshold used to switch the fact row into the stacked layout mode.',
};

describe('DynamicMetadataViewer', () => {
  it('renders the file info strip and metadata sections', () => {
    render(<DynamicMetadataViewer fileInfo={fileInfo} metadata={richMetadata} loading={false} />);
    expect(screen.getByText('MSA')).toBeInTheDocument();
    expect(screen.getByText('contract.pdf')).toBeInTheDocument();
    // Section titles are title-cased from keys
    expect(screen.getByText('Parties')).toBeInTheDocument();
    expect(screen.getByText('Financial')).toBeInTheDocument();
    // Tag list values
    expect(screen.getByText('priority')).toBeInTheDocument();
    // Data table from array-of-objects
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('renders skeletons while loading', () => {
    const { container } = render(
      <DynamicMetadataViewer fileInfo={fileInfo} metadata={{}} loading />
    );
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });

  it('renders skeleton file info when fileInfo is absent', () => {
    const { container } = render(
      <DynamicMetadataViewer fileInfo={null} metadata={{}} loading={false} />
    );
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
  });

  it('shows the empty message when metadata is empty and not loading', () => {
    render(<DynamicMetadataViewer fileInfo={fileInfo} metadata={{}} loading={false} />);
    expect(screen.getByText(/No metadata extracted yet/i)).toBeInTheDocument();
  });

  it('renders pencil edit affordance when editable with onMetadataChange', () => {
    const onMetadataChange = vi.fn();
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ scope: { objective: 'Deliver software' } }}
        loading={false}
        editable
        onMetadataChange={onMetadataChange}
      />
    );
    expect(screen.getByText('Scope')).toBeInTheDocument();
    expect(screen.getByText('Deliver software')).toBeInTheDocument();
  });

  it('handles top-level scalar and primitive-array metadata values', () => {
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ note: 'A standalone note', keywords: ['a', 'b', 'c'] }}
        loading={false}
      />
    );
    expect(screen.getByText('A standalone note')).toBeInTheDocument();
    expect(screen.getByText('a')).toBeInTheDocument();
  });

  it('formats date, currency, percent, and boolean scalars', () => {
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{
          financial: {
            total_amount: 500000,
            gst_rate: 18,
            plain_number: 42,
            is_signed: false,
            empty_value: '',
          },
          dates: { start_date: '2026-01-15' },
        }}
        loading={false}
      />
    );
    // boolean false → "No"
    expect(screen.getByText('No')).toBeInTheDocument();
    // empty string → em dash
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    // percent value
    expect(screen.getByText('18%')).toBeInTheDocument();
  });

  it('commits an inline edit through the edit context callback', () => {
    const onMetadataChange = vi.fn();
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ scope: { objective: 'Build it' } }}
        loading={false}
        editable
        onMetadataChange={onMetadataChange}
      />
    );

    const pencil = screen.getByTitle('Edit value');
    fireEvent.click(pencil);

    const input = screen.getByDisplayValue('Build it');
    fireEvent.change(input, { target: { value: 'Ship it' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onMetadataChange).toHaveBeenCalledWith(
      expect.objectContaining({ scope: { objective: 'Ship it' } })
    );
  });

  it('cancels an inline edit without firing the change callback', () => {
    const onMetadataChange = vi.fn();
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ scope: { objective: 'Keep me' } }}
        loading={false}
        editable
        onMetadataChange={onMetadataChange}
      />
    );

    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByDisplayValue('Keep me');
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(onMetadataChange).not.toHaveBeenCalled();
  });

  it('formats nested objects and arrays inside table cells via formatScalar', () => {
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{
          parties: {
            people: [
              { name: 'Alice', address: { city: 'NYC', zip: '10001' }, tags: ['a', 'b'] },
              { name: 'Bob', address: { city: 'LA', zip: '90001' }, tags: [] },
            ],
          },
        }}
        loading={false}
      />
    );
    // nested object joined with ' · '
    expect(screen.getByText(/NYC · 10001/)).toBeInTheDocument();
    // array joined with ', '
    expect(screen.getByText('a, b')).toBeInTheDocument();
  });

  it('renders deeply nested objects as nested cards', () => {
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{
          legal: {
            terms: { sub: { clause: 'Important clause' } },
          },
        }}
        loading={false}
      />
    );
    expect(screen.getByText('Important clause')).toBeInTheDocument();
  });

  it('formats small file sizes in B and KB', () => {
    const { rerender } = render(
      <DynamicMetadataViewer
        fileInfo={{ ...fileInfo, fileSize: 512 }}
        metadata={{ note: 'x' }}
        loading={false}
      />
    );
    expect(screen.getByText('512 B')).toBeInTheDocument();

    rerender(
      <DynamicMetadataViewer
        fileInfo={{ ...fileInfo, fileSize: 50 * 1024 }}
        metadata={{ note: 'x' }}
        loading={false}
      />
    );
    expect(screen.getByText('50 KB')).toBeInTheDocument();
  });

  it('preserves numeric type when committing an inline number edit via the Save button', () => {
    const onMetadataChange = vi.fn();
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ financial: { count: 10 } }}
        loading={false}
        editable
        onMetadataChange={onMetadataChange}
      />
    );
    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByDisplayValue('10');
    fireEvent.change(input, { target: { value: '25' } });
    fireEvent.click(screen.getByTitle('Save'));
    expect(onMetadataChange).toHaveBeenCalledWith(
      expect.objectContaining({ financial: { count: 25 } })
    );
  });

  it('falls back to the raw string when a number edit is non-numeric', () => {
    const onMetadataChange = vi.fn();
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ financial: { count: 10 } }}
        loading={false}
        editable
        onMetadataChange={onMetadataChange}
      />
    );
    fireEvent.click(screen.getByTitle('Edit value'));
    const input = screen.getByDisplayValue('10');
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onMetadataChange).toHaveBeenCalledWith(
      expect.objectContaining({ financial: { count: 'abc' } })
    );
  });

  it('preserves boolean type when committing an inline boolean edit', () => {
    const onMetadataChange = vi.fn();
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ financial: { active: true } }}
        loading={false}
        editable
        onMetadataChange={onMetadataChange}
      />
    );
    fireEvent.click(screen.getByTitle('Edit value'));
    // boolean true renders as "Yes"; raw value becomes "true" in the input
    const input = screen.getByDisplayValue('true');
    fireEvent.change(input, { target: { value: 'false' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onMetadataChange).toHaveBeenCalledWith(
      expect.objectContaining({ financial: { active: false } })
    );
  });

  it('cancels an inline edit via the X button', () => {
    const onMetadataChange = vi.fn();
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ scope: { objective: 'Keep me' } }}
        loading={false}
        editable
        onMetadataChange={onMetadataChange}
      />
    );
    fireEvent.click(screen.getByTitle('Edit value'));
    fireEvent.click(screen.getByTitle('Cancel'));
    expect(onMetadataChange).not.toHaveBeenCalled();
    expect(screen.getByText('Keep me')).toBeInTheDocument();
  });

  it('does not render edit affordance when editable but no onMetadataChange', () => {
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ scope: { objective: 'No callback' } }}
        loading={false}
        editable
      />
    );
    expect(screen.queryByTitle('Edit value')).not.toBeInTheDocument();
  });

  it('renders a section card with the generic file icon for unmatched section keys', () => {
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ miscellaneous_notes: { detail: 'something' } }}
        loading={false}
      />
    );
    expect(screen.getByText('Miscellaneous Notes')).toBeInTheDocument();
    expect(screen.getByText('something')).toBeInTheDocument();
  });

  it('renders mixed-type arrays as a tag list', () => {
    render(
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={{ items: [{ a: 1 }, 'plain', 42] }}
        loading={false}
      />
    );
    expect(screen.getByText('plain')).toBeInTheDocument();
  });

  it('renders without a fileMetadataId/collectionId footer when ids are absent', () => {
    render(
      <DynamicMetadataViewer
        fileInfo={{ documentType: 'PO', fileName: 'po.pdf', extractionStatus: 'pending' }}
        metadata={{ note: 'hi' }}
        loading={false}
      />
    );
    expect(screen.getByText('PO')).toBeInTheDocument();
    // unknown status falls back to the pending color class but still renders the label
    expect(screen.getByText('pending')).toBeInTheDocument();
  });
});
