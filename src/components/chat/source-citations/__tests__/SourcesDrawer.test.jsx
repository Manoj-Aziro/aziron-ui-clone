import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { SourcesDrawer } from '../SourcesDrawer';

const SOURCES = [
  {
    id: '1',
    title: 'Worldometer',
    fileType: 'website',
    url: 'https://www.worldometers.info/x',
    domain: 'worldometers.info',
    page: null,
    snippet: null,
    dedupeKey: 'url:1',
  },
];

describe('SourcesDrawer', () => {
  it('is mounted but collapsed with no content when there are no sources', () => {
    render(<SourcesDrawer sources={null} />);
    const drawer = screen.getByTestId('sources-drawer');
    expect(drawer).toBeInTheDocument();
    expect(drawer.className).toContain('w-0');
    expect(screen.queryByTestId('sources-panel')).not.toBeInTheDocument();
  });

  it('treats an empty array as closed', () => {
    render(<SourcesDrawer sources={[]} />);
    expect(screen.getByTestId('sources-drawer').className).toContain('w-0');
    expect(screen.queryByTestId('sources-panel')).not.toBeInTheDocument();
  });

  it('opens to the target width and renders the panel when given sources', () => {
    render(<SourcesDrawer sources={SOURCES} />);
    const drawer = screen.getByTestId('sources-drawer');
    expect(drawer.className).toContain('md:w-[25rem]');
    expect(drawer.className).not.toContain('w-0');
    expect(screen.getByTestId('sources-panel')).toBeInTheDocument();
    expect(screen.getByText('Worldometer')).toBeInTheDocument();
  });

  it('keeps content mounted while collapsing, then unmounts on width transition end', () => {
    const { rerender } = render(<SourcesDrawer sources={SOURCES} />);
    expect(screen.getByTestId('sources-panel')).toBeInTheDocument();

    // Close: the wrapper collapses but the content stays during the animation.
    rerender(<SourcesDrawer sources={null} />);
    expect(screen.getByTestId('sources-drawer').className).toContain('w-0');
    expect(screen.getByTestId('sources-panel')).toBeInTheDocument();

    // Only when the width transition finishes does the content unmount.
    fireEvent.transitionEnd(screen.getByTestId('sources-drawer'), { propertyName: 'width' });
    expect(screen.queryByTestId('sources-panel')).not.toBeInTheDocument();
  });

  it('wires the panel close button to onClose', () => {
    const onClose = vi.fn();
    render(<SourcesDrawer sources={SOURCES} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close sources' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
