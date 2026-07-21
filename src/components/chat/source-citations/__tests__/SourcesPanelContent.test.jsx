import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { SourcesPanelContent } from '../SourcesPanelContent';

const SOURCES = [
  {
    id: null,
    title: 'UN-based series via Worldometer',
    fileType: 'website',
    url: 'https://www.worldometers.info/world-population/',
    domain: 'worldometers.info',
    page: null,
    snippet: 'Russia population figures.',
    dedupeKey: 'url:worldometers',
  },
  {
    id: 'doc-1',
    title: 'Report.pdf',
    fileType: 'pdf',
    url: null,
    domain: null,
    page: 4,
    snippet: null,
    dedupeKey: 'doc:report#4',
  },
];

describe('SourcesPanelContent', () => {
  it('renders nothing when there are no sources', () => {
    const { container } = render(<SourcesPanelContent sources={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a header with count and a row per source', () => {
    render(<SourcesPanelContent sources={SOURCES} />);

    expect(screen.getByTestId('sources-panel')).toBeInTheDocument();
    expect(screen.getByText('Sources')).toBeInTheDocument();
    expect(screen.getAllByTestId('sources-panel-row')).toHaveLength(2);
    expect(screen.getByText('UN-based series via Worldometer')).toBeInTheDocument();
    expect(screen.getByText('Russia population figures.')).toBeInTheDocument();
    expect(screen.getByText('Report.pdf')).toBeInTheDocument();
    expect(screen.getByText('p. 4')).toBeInTheDocument();
  });

  it('opens a web source in a new tab when its row is clicked', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<SourcesPanelContent sources={SOURCES} />);

    fireEvent.click(screen.getAllByTestId('sources-panel-row')[0]);
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.worldometers.info/world-population/',
      '_blank',
      'noopener,noreferrer'
    );
    openSpy.mockRestore();
  });

  it('invokes onClose from the header close button', () => {
    const onClose = vi.fn();
    render(<SourcesPanelContent sources={SOURCES} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Close sources' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('omits the close button when no onClose is provided', () => {
    render(<SourcesPanelContent sources={SOURCES} />);
    expect(screen.queryByRole('button', { name: 'Close sources' })).not.toBeInTheDocument();
  });
});
