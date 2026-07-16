import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Tile } from '../shared';

afterEach(cleanup);

const valueEl = (container, metric) => container.querySelector(`[data-metric="${metric}"] .value`);

describe('Tile', () => {
  it('shimmers only the value slot while the first fetch is in flight (no data yet)', () => {
    const { container } = render(
      <Tile metric="prs_reviewed" label="PRs reviewed" value={null} hint="repos" loading />
    );

    const el = valueEl(container, 'prs_reviewed');
    expect(el).toHaveClass('animate-pulse'); // Skeleton's shimmer class
    expect(el.textContent).toBe(''); // no fabricated "0" / "—" while genuinely loading
    // Label and hint are static chrome, not data — they must never shimmer.
    expect(container.querySelector('.text-xs.text-muted-foreground')).not.toHaveClass(
      'animate-pulse'
    );
  });

  it('shows the "—" pending state, not a shimmer, when there is no active fetch', () => {
    const { container } = render(
      <Tile metric="ttfr_p50_minutes" label="Median TTFR" value={null} hint="pending" />
    );

    const el = valueEl(container, 'ttfr_p50_minutes');
    expect(el).not.toHaveClass('animate-pulse');
    expect(el.textContent).toBe('—');
  });

  it('shows real data (not a shimmer) during a background refetch once data has arrived', () => {
    const { container } = render(
      <Tile metric="prs_reviewed" label="PRs reviewed" value="9" hint="repos" loading />
    );

    const el = valueEl(container, 'prs_reviewed');
    expect(el).not.toHaveClass('animate-pulse');
    expect(el.textContent).toBe('9');
  });

  it('shows real data with no shimmer once loading settles', () => {
    const { container } = render(
      <Tile metric="prs_reviewed" label="PRs reviewed" value="9" hint="repos" loading={false} />
    );

    const el = valueEl(container, 'prs_reviewed');
    expect(el).not.toHaveClass('animate-pulse');
    expect(el.textContent).toBe('9');
  });
});
