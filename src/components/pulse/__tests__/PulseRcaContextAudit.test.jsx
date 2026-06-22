import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PulseRcaContextAudit from '../PulseRcaContextAudit';
import pr686 from '@/pages/Pulse/__tests__/fixtures/pr686Review.json';

describe('PulseRcaContextAudit', () => {
  it('renders PR-review evidence refs when no context bundle row exists', () => {
    render(
      <PulseRcaContextAudit events={[]} contextBundles={[]} variant="pr_review" output={pr686} />
    );

    expect(screen.queryByText('No audit data yet')).not.toBeInTheDocument();
    expect(screen.getByText('PR review context audit')).toBeInTheDocument();
    expect(screen.getByText('Context enrichment — signal map')).toBeInTheDocument();
    expect(screen.getByText('Code index provenance')).toBeInTheDocument();
    expect(screen.getByText('changed diff files')).toBeInTheDocument();
    expect(screen.getByText('context files')).toBeInTheDocument();
    expect(screen.getByText('src/pages/invoice/shared/projectCode.js')).toBeInTheDocument();
    expect(screen.getByText('6,319')).toBeInTheDocument();
  });
});
