import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PrReviewReadinessPanel from '../PrReviewReadinessPanel';

describe('PrReviewReadinessPanel', () => {
  it('renders blocking findings as a merge blocker', () => {
    render(
      <PrReviewReadinessPanel
        output={{
          verdict: 'request_changes',
          review_status: 'posted',
          changed_files: 2,
          findings: {
            comments: [{ severity: 'error', body: 'An authorization check is missing.' }],
          },
        }}
      />
    );

    const panel = screen.getByRole('region', { name: 'Merge readiness' });
    expect(panel).toHaveTextContent('Merge blocked');
    expect(panel).toHaveTextContent('1 blocking finding requires action.');
    expect(panel).toHaveTextContent('The review has been posted to GitHub.');
  });

  it('renders a clean posted approval as ready to merge', () => {
    render(
      <PrReviewReadinessPanel
        output={{
          verdict: 'approve',
          review_status: 'posted',
          changed_files: 1,
          findings: { comments: [] },
        }}
      />
    );

    expect(screen.getByRole('region', { name: 'Merge readiness' })).toHaveTextContent(
      'Ready to merge'
    );
  });
});
