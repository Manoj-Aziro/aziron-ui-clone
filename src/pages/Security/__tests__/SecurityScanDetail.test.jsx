import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';
import SecurityScanDetail from '../SecurityScanDetail';

// Page-level smoke tests for the redesigned scan detail: the live hero band + findings rail
// while a scan runs, the phase timeline placement, and the in-place fix drawer (fix runs must
// no longer navigate away to Pulse).

const mocks = vi.hoisted(() => ({
  pulseApi: {
    securityScan: vi.fn(),
    securityFindings: vi.fn(),
    sessionEvents: vi.fn(),
    session: vi.fn(),
    fixSecurityFindings: vi.fn(),
    updateSecurityFinding: vi.fn(),
    cancelSecurityScan: vi.fn(),
    securityDefectDojoExport: vi.fn(),
  },
  securityScanEventsUrl: vi.fn(),
  pulseEventsUrl: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
  securityScanEventsUrl: (...args) => mocks.securityScanEventsUrl(...args),
  pulseEventsUrl: (...args) => mocks.pulseEventsUrl(...args),
}));

vi.mock('@/hooks/useSSE', () => ({
  useSSE: () => ({ data: null, error: null, isConnected: true }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

const at = (seconds) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString();

const RUNNING_SCAN = {
  id: 'scan-1',
  status: 'running',
  repo_full_name: 'acme/payments',
  scan_mode: 'auto',
  ref: 'main',
  commit_sha: 'abc1234def5678',
  session_id: 'sess-1',
  started_at: at(0),
  severity_counts: { critical: 1, high: 2, medium: 0, low: 0, info: 0 },
};

const EVENTS = [
  { id: 'e1', event_type: 'session.created', title: 'Session created', created_at: at(0) },
  { id: 'e2', event_type: 'security.scan.started', title: 'Scan started', created_at: at(5) },
];

const FINDING = {
  id: 'f-1',
  title: 'Hardcoded AWS key',
  severity: 'critical',
  file_path: 'src/config.js',
  start_line: 12,
  source: 'gitleaks',
  baseline_status: 'new',
};

function renderPage() {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={['/security/scans/scan-1']}>
      <Routes>
        <Route path="/security/scans/:scanId" element={<SecurityScanDetail />} />
        <Route path="/security" element={<div>overview</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('SecurityScanDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.securityScanEventsUrl.mockResolvedValue('http://localhost:8080/events');
    mocks.pulseEventsUrl.mockResolvedValue('http://localhost:8080/events');
    mocks.pulseApi.securityScan.mockResolvedValue(RUNNING_SCAN);
    mocks.pulseApi.securityFindings.mockResolvedValue([FINDING]);
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: EVENTS });
    mocks.pulseApi.session.mockResolvedValue({ id: 'fix-1', status: 'running' });
    window.EventSource = vi.fn(function MockEventSource() {
      return { addEventListener: vi.fn(), close: vi.fn() };
    });
  });

  it('shows the live hero band, findings rail, and phase timeline while a scan runs', async () => {
    renderPage();

    expect(await screen.findByText('acme/payments')).toBeInTheDocument();
    // The live unit is one card: SCAN ACTIVITY header with the live badge and the run clock.
    expect(await screen.findByText('Scan activity')).toBeInTheDocument();
    expect(screen.getByText('live')).toBeInTheDocument();
    expect(screen.getAllByText('Prepare').length).toBeGreaterThan(0);
    expect(screen.getAllByText('AI triage').length).toBeGreaterThan(0);
    // The posture band renders with LIVE values — same layout as a finished scan.
    expect(screen.getByText('New vs baseline')).toBeInTheDocument();
    expect(screen.getByText('still running')).toBeInTheDocument();
    // Findings stream into the defects table below.
    expect(await screen.findByText('Hardcoded AWS key')).toBeInTheDocument();
  });

  it('starts a fix run in the in-page drawer instead of navigating away', async () => {
    mocks.pulseApi.fixSecurityFindings.mockResolvedValue({ id: 'fix-1' });
    renderPage();

    const fixButton = (await screen.findAllByRole('button', { name: 'Fix' }))[0];
    fireEvent.click(fixButton);

    await waitFor(() => expect(mocks.pulseApi.fixSecurityFindings).toHaveBeenCalled());
    // The drawer opens in place with the fix session timeline and a Pulse escape hatch.
    expect(await screen.findByText('AI fix run')).toBeInTheDocument();
    expect(screen.getByText('Open in Pulse')).toBeInTheDocument();
    expect(screen.getByText(/Fixing this finding/)).toBeInTheDocument();
    // Still on the scan page — the header is intact.
    expect(screen.getByText('acme/payments')).toBeInTheDocument();
  });

  it('filters the defects table by free-text search and resets it with the reset button', async () => {
    mocks.pulseApi.securityFindings.mockResolvedValue([
      FINDING,
      {
        id: 'f-2',
        title: 'SQL string concatenation',
        severity: 'high',
        file_path: 'src/payments/handler.js',
        start_line: 88,
        source: 'semgrep',
        baseline_status: 'new',
      },
    ]);
    renderPage();

    expect(await screen.findByText('Hardcoded AWS key')).toBeInTheDocument();
    expect(screen.getByText('SQL string concatenation')).toBeInTheDocument();

    // Search matches title/location/scanner text and narrows the rows.
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search defects' }), {
      target: { value: 'payments/handler' },
    });
    expect(screen.queryByText('Hardcoded AWS key')).not.toBeInTheDocument();
    expect(screen.getByText('SQL string concatenation')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 shown')).toBeInTheDocument();

    // Reset restores the full list and clears the box.
    fireEvent.click(screen.getByRole('button', { name: /Reset filters/ }));
    expect(await screen.findByText('Hardcoded AWS key')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search defects' })).toHaveValue('');
  });

  it('shows a page-level error with retry when the scan request fails', async () => {
    mocks.pulseApi.securityScan.mockRejectedValue(new Error('backend unreachable'));
    renderPage();

    expect(await screen.findByText("Couldn't load this scan")).toBeInTheDocument();
    expect(screen.getByText('backend unreachable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/ })).toBeInTheDocument();
  });

  it('shows an inline error in the defects table when findings fail to load', async () => {
    mocks.pulseApi.securityFindings.mockRejectedValue(new Error('findings exploded'));
    renderPage();

    expect(await screen.findByText("Couldn't load defects")).toBeInTheDocument();
    expect(screen.getByText('findings exploded')).toBeInTheDocument();
    // The rest of the page still renders around the failed section.
    expect(screen.getByText('acme/payments')).toBeInTheDocument();
  });

  it('keeps the scan activity in place as a collapsed accordion for a finished scan', async () => {
    mocks.pulseApi.securityScan.mockResolvedValue({
      ...RUNNING_SCAN,
      status: 'completed',
      finished_at: at(90),
      summary: 'Scan finished with 3 findings.',
    });
    renderPage();

    expect(await screen.findByText('acme/payments')).toBeInTheDocument();
    // The summary shows in the AI summary card and as the collapsed hero's subline recap.
    expect((await screen.findAllByText('Scan finished with 3 findings.')).length).toBeGreaterThan(
      0
    );
    // The posture band summarizes the run and the hotspots panel ranks affected files.
    expect(screen.getByText('New vs baseline')).toBeInTheDocument();
    expect(screen.getByText('Hotspots')).toBeInTheDocument();
    expect(await screen.findByText('src/config.js')).toBeInTheDocument();
    // Scan activity stays at the top but collapses to its accordion header once finished.
    expect(screen.getByText('Scan activity')).toBeInTheDocument();
    expect(screen.queryByText('Prepare')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /toggle scan activity/i }));
    expect((await screen.findAllByText('Prepare')).length).toBeGreaterThan(0);
  });
});
