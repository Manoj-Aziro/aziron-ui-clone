import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { SourceCitations } from '../SourceCitations';

const makeWebSource = (overrides = {}) => ({
  id: null,
  title: 'UN-based series via Worldometer',
  fileType: 'website',
  page: null,
  url: 'https://www.worldometers.info/world-population/russia-population/',
  domain: 'worldometers.info',
  snippet: null,
  dedupeKey: 'url:https://www.worldometers.info/world-population/russia-population/',
  ...overrides,
});

describe('SourceCitations (pill)', () => {
  it('renders nothing when there are no sources', () => {
    const { container } = render(<SourceCitations sources={[]} />);
    expect(container.firstChild).toBeNull();
    const { container: c2 } = render(<SourceCitations sources={undefined} />);
    expect(c2.firstChild).toBeNull();
  });

  it('renders a compact "N sources" pill with the count', () => {
    render(
      <SourceCitations
        sources={[makeWebSource(), makeWebSource({ domain: 'apnews.com', dedupeKey: 'url:ap' })]}
      />
    );
    const pill = screen.getByTestId('source-citations');
    expect(pill).toBeInTheDocument();
    expect(pill).toHaveTextContent('2 sources');
  });

  it('uses the singular label for a single source', () => {
    render(<SourceCitations sources={[makeWebSource()]} />);
    expect(screen.getByTestId('source-citations')).toHaveTextContent('1 source');
  });

  it('shows stacked site favicons for web sources', () => {
    render(
      <SourceCitations
        sources={[makeWebSource(), makeWebSource({ domain: 'apnews.com', dedupeKey: 'url:ap' })]}
      />
    );
    const favicons = document.querySelectorAll('img[src*="google.com/s2/favicons"]');
    expect(favicons.length).toBe(2);
    expect(favicons[0].getAttribute('src')).toContain('worldometers.info');
  });

  it('caps the stacked favicons at three but keeps the full count', () => {
    const sources = Array.from({ length: 5 }, (_, i) =>
      makeWebSource({ domain: `site${i}.com`, dedupeKey: `url:${i}` })
    );
    render(<SourceCitations sources={sources} />);
    expect(document.querySelectorAll('img[src*="favicons"]').length).toBe(3);
    expect(screen.getByTestId('source-citations')).toHaveTextContent('5 sources');
  });

  it('calls onOpen when clicked', () => {
    const onOpen = vi.fn();
    render(<SourceCitations sources={[makeWebSource()]} onOpen={onOpen} />);
    fireEvent.click(screen.getByTestId('source-citations'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
