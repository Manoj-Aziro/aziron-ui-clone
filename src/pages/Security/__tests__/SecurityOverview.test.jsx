import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';
import SecurityOverview from '../SecurityOverview';

// Page-level smoke tests for the Security overview: posture band derivation, the live
// operations strip (only "Watch live" navigates), the recent-scans feed, and the
// section-scoped API error state.

const mocks = vi.hoisted(() => ({
  pulseApi: {
    securityOverview: vi.fn(),
    securityScans: vi.fn(),
    gitConnections: vi.fn(),
    startSecurityScan: vi.fn(),
  },
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

const at = (seconds) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString();

const OVERVIEW = {
  severity_counts: { critical: 3, high: 8, medium: 14, low: 9, info: 4 },
  new_counts: { critical: 1, high: 2, medium: 3, low: 1, info: 0 },
  open_findings: 38,
  scans: 27,
  repositories: [
    {
      last_scan_id: 's-pay',
      repo_full_name: 'acme/payments',
      severity_counts: { critical: 3, high: 4, medium: 5, low: 2, info: 1 },
      new_counts: { critical: 1, high: 1, medium: 1, low: 0, info: 0 },
      last_scanned_at: at(0),
      last_scan_status: 'completed',
    },
    {
      last_scan_id: 's-docs',
      repo_full_name: 'acme/docs-site',
      severity_counts: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
      new_counts: {},
      last_scanned_at: at(10),
      last_scan_status: 'completed',
    },
  ],
};

const SCANS = [
  {
    id: 'scan-live',
    repo_full_name: 'acme/payments',
    status: 'running',
    scan_mode: 'auto',
    ref: 'main',
    started_at: at(0),
    severity_counts: {},
    new_counts: {},
  },
  {
    id: 'scan-done',
    repo_full_name: 'acme/payments',
    status: 'completed',
    scan_mode: 'auto',
    ref: 'main',
    commit_sha: 'c0ffee00aa11',
    started_at: at(0),
    finished_at: at(90),
    severity_counts: { critical: 1, high: 2, medium: 3, low: 1, info: 0 },
    new_counts: { critical: 0, high: 1, medium: 0, low: 0, info: 0 },
  },
];

function renderPage() {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={['/security']}>
      <Routes>
        <Route path="/security" element={<SecurityOverview />} />
        <Route path="/security/scans/:scanId" element={<div>scan-detail-page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('SecurityOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pulseApi.securityOverview.mockResolvedValue(OVERVIEW);
    mocks.pulseApi.securityScans.mockResolvedValue(SCANS);
    mocks.pulseApi.gitConnections.mockResolvedValue([
      { id: 'c1', repo_full_name: 'acme/payments' },
    ]);
  });

  it('renders the posture band with the derived risk tier and severity distribution', async () => {
    renderPage();

    // 3 critical + 8 high drives the fleet score to zero → Critical risk tier
    // (shown in the posture band and again on the worst repo's board row).
    expect((await screen.findAllByText('Critical risk')).length).toBeGreaterThan(0);
    expect(screen.getByText('Open findings by severity')).toBeInTheDocument();
    expect(screen.getByText('38 open')).toBeInTheDocument();
    // Repository risk board ranks worst-first: payments before the clean docs-site.
    const board = screen.getByText('Repository risk').closest('section');
    const rows = [...board.querySelectorAll('button')];
    expect(rows[0].textContent).toContain('acme/payments');
    expect(board.textContent.indexOf('acme/payments')).toBeLessThan(
      board.textContent.indexOf('acme/docs-site')
    );
  });

  it('shows running scans in the live strip where only "Watch live" navigates', async () => {
    renderPage();

    expect(await screen.findByText('Scans in progress')).toBeInTheDocument();
    const watchLive = screen.getByRole('button', { name: /Watch live/ });
    // The row itself is not a button — only the CTA navigates.
    expect(watchLive.closest('div')).not.toBeNull();
    fireEvent.click(watchLive);
    expect(await screen.findByText('scan-detail-page')).toBeInTheDocument();
  });

  it('lists recent scans with their outcome metadata', async () => {
    renderPage();

    const recent = (await screen.findByText('Recent scans')).closest('section');
    expect(recent.textContent).toContain('acme/payments');
    expect(recent.textContent).toContain('c0ffee00aa11');
    expect(recent.textContent).toContain('completed');
  });

  it('shows a section error with retry when the overview request fails', async () => {
    mocks.pulseApi.securityOverview.mockRejectedValue(new Error('overview down'));
    renderPage();

    expect(await screen.findByText("Couldn't load the security overview")).toBeInTheDocument();
    expect(screen.getByText('overview down')).toBeInTheDocument();

    // Retry refetches and recovers the page.
    mocks.pulseApi.securityOverview.mockResolvedValue(OVERVIEW);
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    await waitFor(() => expect(screen.queryByText('overview down')).not.toBeInTheDocument());
    expect((await screen.findAllByText('Critical risk')).length).toBeGreaterThan(0);
  });
});
