import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulseRepoBoard from '@/components/pulse/PulseRepoBoard';

describe('PulseRepoBoard', () => {
  it('stretches small repo sets across the board width', () => {
    render(
      <PulseRepoBoard
        groups={[
          { repo: 'MsysTechnologiesllc/aziron-ui', items: [] },
          { repo: 'MsysTechnologiesllc/Aziron', items: [] },
          { repo: 'MsysTechnologiesllc/frr', items: [] },
        ]}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );

    expect(screen.getByTestId('pulse-repo-board-lanes')).toHaveClass('xl:grid-cols-3');
    expect(screen.getByText('MsysTechnologiesllc/aziron-ui')).toBeInTheDocument();
    expect(screen.getByText('MsysTechnologiesllc/Aziron')).toBeInTheDocument();
    expect(screen.getByText('MsysTechnologiesllc/frr')).toBeInTheDocument();
  });

  it('uses horizontal lanes when more than three repos are visible', () => {
    render(
      <PulseRepoBoard
        groups={Array.from({ length: 4 }, (_, index) => ({
          repo: `MsysTechnologiesllc/repo-${index + 1}`,
          items: [],
        }))}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );

    expect(screen.getByTestId('pulse-repo-board-lanes')).toHaveClass('flex');
    expect(screen.getByTestId('pulse-repo-board-lanes')).toHaveClass('w-max');
  });

  it('switches large repo sets into an accordion board', () => {
    render(
      <PulseRepoBoard
        groups={Array.from({ length: 11 }, (_, index) => ({
          repo: `MsysTechnologiesllc/repo-${index + 1}`,
          items: [],
        }))}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );

    expect(screen.getByTestId('pulse-repo-board-accordion')).toBeInTheDocument();
    expect(screen.queryByTestId('pulse-repo-board-lanes')).not.toBeInTheDocument();
    expect(screen.getByText('11 repos · accordion view for large inboxes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /expand visible/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /collapse visible/i })).toBeInTheDocument();
  });

  it('shows only Review for pull requests and keeps RCA/Fix for non-PR items', () => {
    render(
      <PulseRepoBoard
        groups={[
          {
            repo: 'MsysTechnologiesllc/aziron-ui',
            items: [
              {
                id: 'pr-1',
                item_type: 'pull_request',
                title: 'Support context listing',
                status: 'new',
                author: 'dev-a',
                created_at: '2026-06-17T08:00:00Z',
              },
              {
                id: 'issue-1',
                item_type: 'issue',
                title: 'API incident',
                status: 'new',
                author: 'dev-b',
                created_at: '2026-06-17T08:05:00Z',
              },
            ],
          },
        ]}
        startingItem={null}
        onStart={vi.fn()}
        repoStatusByName={new Map()}
        sessionByItemId={new Map()}
        onViewSession={vi.fn()}
      />
    );

    const prCard = screen.getByTitle('Support context listing').closest('.rounded-lg');
    expect(within(prCard).getByRole('button', { name: /review/i })).toBeInTheDocument();
    expect(within(prCard).queryByRole('button', { name: /^rca$/i })).not.toBeInTheDocument();
    expect(within(prCard).queryByRole('button', { name: /^fix$/i })).not.toBeInTheDocument();

    const issueCard = screen.getByTitle('API incident').closest('.rounded-lg');
    expect(within(issueCard).getByRole('button', { name: /^rca$/i })).toBeInTheDocument();
    expect(within(issueCard).getByRole('button', { name: /^fix$/i })).toBeInTheDocument();
    expect(within(issueCard).queryByRole('button', { name: /review/i })).not.toBeInTheDocument();
  });
});
