import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseChangesDiff from '../PulseChangesDiff';

const mocks = vi.hoisted(() => ({ getChanges: vi.fn(), getBranches: vi.fn() }));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    getChanges: (...a) => mocks.getChanges(...a),
    getBranches: (...a) => mocks.getBranches(...a),
  },
}));

describe('PulseChangesDiff', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBranches.mockResolvedValue({
      branches: [
        { name: 'main', sha: 'abc1234', committed_at: '2026-06-09T10:00:00Z', is_default: true },
        { name: 'develop', sha: 'def5678', committed_at: '2026-06-08T10:00:00Z' },
      ],
    });
  });

  it('renders the file list and unified diff from getChanges', async () => {
    mocks.getChanges.mockResolvedValue({
      base: 'main',
      head: 'ai/fix-1',
      files: [
        { path: 'internal/auth/registry.go', status: 'modified', additions: 5, deletions: 2 },
      ],
      diffs: [
        {
          path: 'internal/auth/registry.go',
          unified: '@@ -41,3 +41,4 @@\n-  old line\n+  new line\n   ctx',
        },
      ],
    });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getAllByText('internal/auth/registry.go').length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/new line/)).toBeInTheDocument();
    expect(screen.getByText(/read straight from GitHub/i)).toBeInTheDocument();
  });

  it('shows an empty state when there are no changes yet', async () => {
    mocks.getChanges.mockResolvedValue({ base: 'main', head: 'ai/fix-1', files: [], diffs: [] });
    render(<PulseChangesDiff sessionId="s1" />);
    await waitFor(() => {
      expect(screen.getByText(/No changes vs this branch/i)).toBeInTheDocument();
    });
  });
});
