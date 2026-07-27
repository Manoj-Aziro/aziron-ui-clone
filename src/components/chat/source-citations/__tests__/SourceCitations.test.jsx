import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent, within } from '@testing-library/react';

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
  afterEach(() => {
    vi.useRealTimers();
  });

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

  it('renders the first source label with overflow count for section pills', () => {
    render(
      <SourceCitations
        sources={[
          makeWebSource(),
          makeWebSource({ title: 'AP News', domain: 'apnews.com', dedupeKey: 'url:ap' }),
        ]}
        labelVariant="first-source"
      />
    );

    const pill = screen.getByTestId('source-citations');
    expect(pill).toHaveTextContent('UN-based series via Worldometer');
    expect(pill).toHaveTextContent('+1');
    expect(pill).not.toHaveTextContent('2 sources');
    expect(pill).toHaveClass('w-fit');
    expect(pill).toHaveClass('bg-muted/40');
    const label = pill.querySelector('.truncate');
    expect(label).toBeInTheDocument();
    expect(label).toHaveClass('max-w-24');
    expect(label).not.toHaveClass('flex-1');
    expect(document.querySelectorAll('img[src*="favicons"]').length).toBe(1);
  });

  it('shows a paged hover preview for section pills without opening the drawer', () => {
    vi.useFakeTimers();
    const onOpen = vi.fn();
    const secondSource = makeWebSource({
      title: 'Caching - Progressive web apps | MDN',
      domain: 'developer.mozilla.org',
      url: 'https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching',
      date: '2026-06-08',
      page: 2,
      dedupeKey: 'url:mdn-cache',
    });

    render(
      <SourceCitations
        sources={[makeWebSource({ date: '2025-11-07', page: 1 }), secondSource]}
        labelVariant="first-source"
        onOpen={onOpen}
      />
    );

    const pill = screen.getByTestId('source-citations');
    expect(pill).toHaveClass('w-fit');
    expect(pill).toHaveClass('bg-muted/40');
    expect(pill).not.toHaveClass('bg-foreground');

    fireEvent.mouseEnter(pill);
    expect(screen.queryByTestId('source-citation-preview')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(120);
    });

    expect(pill).toHaveClass('bg-foreground');

    const preview = screen.getByTestId('source-citation-preview');
    expect(preview).toHaveClass('w-72');
    expect(preview).toHaveClass('duration-150');
    expect(preview).toHaveTextContent('1/2');
    expect(preview).toHaveTextContent('worldometers.info');
    expect(preview).toHaveTextContent('UN-based series via Worldometer');
    expect(preview).toHaveTextContent('7 November 2025');
    expect(preview).toHaveTextContent('Page 1');
    expect(preview).not.toHaveTextContent(
      'https://www.worldometers.info/world-population/russia-population/'
    );
    expect(
      within(preview).getByRole('link', { name: 'UN-based series via Worldometer' })
    ).toHaveAttribute('target', '_blank');
    expect(
      within(preview).getByRole('link', { name: 'UN-based series via Worldometer' })
    ).toHaveAttribute('href', 'https://www.worldometers.info/world-population/russia-population/');

    fireEvent.click(pill);
    expect(onOpen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Next source' }));
    expect(pill).toHaveTextContent('Caching - Progressive web apps | MDN');
    expect(pill).toHaveTextContent('+1');
    expect(pill).toHaveClass('w-fit');
    expect(pill.querySelector('.truncate')).toHaveClass('max-w-24');
    expect(within(pill).getByRole('presentation')).toHaveAttribute(
      'src',
      expect.stringContaining('developer.mozilla.org')
    );
    expect(preview).toHaveTextContent('2/2');
    expect(preview).toHaveTextContent('developer.mozilla.org');
    expect(preview).toHaveTextContent('Caching - Progressive web apps | MDN');
    expect(preview).toHaveTextContent('8 June 2026');
    expect(preview).toHaveTextContent('Page 2');
    expect(preview).not.toHaveTextContent(secondSource.url);
    expect(
      within(preview).getByRole('link', { name: 'Caching - Progressive web apps | MDN' })
    ).toHaveAttribute('target', '_blank');
    expect(
      within(preview).getByRole('link', { name: 'Caching - Progressive web apps | MDN' })
    ).toHaveAttribute(
      'href',
      'https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching'
    );
  });

  it('does not flash the hover preview when the pointer leaves before the delay', () => {
    vi.useFakeTimers();

    render(<SourceCitations sources={[makeWebSource()]} labelVariant="first-source" />);

    const pill = screen.getByTestId('source-citations');
    fireEvent.mouseEnter(pill);
    fireEvent.mouseLeave(pill);

    act(() => {
      vi.advanceTimersByTime(240);
    });

    expect(screen.queryByTestId('source-citation-preview')).not.toBeInTheDocument();
    expect(pill).not.toHaveClass('bg-foreground');
  });

  it('renders the aggregate label for final response pills', () => {
    render(
      <SourceCitations
        sources={[makeWebSource(), makeWebSource({ domain: 'apnews.com', dedupeKey: 'url:ap' })]}
        labelVariant="aggregate"
      />
    );

    const pill = screen.getByTestId('source-citations');
    expect(pill).toHaveTextContent('Sources');
    expect(pill).not.toHaveTextContent('2 sources');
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
