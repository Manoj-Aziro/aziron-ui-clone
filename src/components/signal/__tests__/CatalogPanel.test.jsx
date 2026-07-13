import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  event: vi.fn(),
  apiPost: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: { catalog: (...a) => mocks.catalog(...a), event: (...a) => mocks.event(...a) },
}));

vi.mock('@/lib/apiClient', () => ({
  default: { post: (...a) => mocks.apiPost(...a) },
}));

vi.mock('sonner', () => ({
  toast: { success: (...a) => mocks.toastSuccess(...a), error: vi.fn() },
}));

import CatalogPanel from '../CatalogPanel';

const TOOL_CATALOG = {
  tool: {
    envelope: 'CloudWatch delivers alarm-state-change events via EventBridge.',
    evidence: ['cloudwatch:DescribeAlarms', 'cloudwatch:GetMetricData'],
  },
  entries: [
    {
      event_type: 'HighCPU',
      name: 'High CPU alarm',
      severity: 'critical',
      canonical: true,
      detect: 'CloudWatch alarm transitions to ALARM',
      payload: '{"AlarmName":"orders-api--HighCPU","NewStateValue":"ALARM"}',
      class: 'resource-saturation',
      correlate: 'attaches to the open storm on orders-api',
      remediation: 'scale the service or roll back the last deploy',
    },
  ],
};

function renderPanel(sourceKey = 'cloudwatch') {
  return render(
    <MemoryRouter>
      <CatalogPanel sourceKey={sourceKey} />
    </MemoryRouter>
  );
}

describe('CatalogPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a loading state before the catalog resolves', () => {
    mocks.catalog.mockReturnValue(new Promise(() => {})); // never resolves
    renderPanel();
    expect(screen.queryByText(/Incident types/)).not.toBeInTheDocument();
  });

  it('renders the tool envelope, evidence APIs, and incident-type entries', async () => {
    mocks.catalog.mockResolvedValue(TOOL_CATALOG);
    renderPanel();
    await waitFor(() => expect(screen.getByText(/Incident types \(1\)/)).toBeInTheDocument());
    expect(screen.getByText(TOOL_CATALOG.tool.envelope)).toBeInTheDocument();
    // The bullet ("· ") and the API name are separate JSX text nodes in the same div.
    expect(screen.getByText(/cloudwatch:DescribeAlarms/)).toBeInTheDocument();
    expect(screen.getByText('High CPU alarm')).toBeInTheDocument();
  });

  it("shows a 'no incident types' message when entries is empty", async () => {
    mocks.catalog.mockResolvedValue({ tool: { envelope: 'x', evidence: [] }, entries: [] });
    renderPanel();
    await waitFor(() =>
      expect(screen.getByText('No incident types for this source.')).toBeInTheDocument()
    );
  });

  it('shows the error message when the catalog request fails', async () => {
    mocks.catalog.mockRejectedValue(new Error('catalog unavailable'));
    renderPanel();
    await waitFor(() => expect(screen.getByText('catalog unavailable')).toBeInTheDocument());
  });

  it('falls back to a generic error message when the rejection has none', async () => {
    mocks.catalog.mockRejectedValue({});
    renderPanel();
    await waitFor(() => expect(screen.getByText('Failed to load catalog')).toBeInTheDocument());
  });

  it('reloads the catalog when sourceKey changes', async () => {
    mocks.catalog.mockResolvedValue(TOOL_CATALOG);
    const { rerender } = render(
      <MemoryRouter>
        <CatalogPanel sourceKey="cloudwatch" />
      </MemoryRouter>
    );
    await waitFor(() => expect(mocks.catalog).toHaveBeenCalledWith('cloudwatch'));
    rerender(
      <MemoryRouter>
        <CatalogPanel sourceKey="fluentbit" />
      </MemoryRouter>
    );
    await waitFor(() => expect(mocks.catalog).toHaveBeenCalledWith('fluentbit'));
  });

  describe('a loaded incident-type entry', () => {
    beforeEach(async () => {
      mocks.catalog.mockResolvedValue(TOOL_CATALOG);
      renderPanel();
      await waitFor(() => expect(screen.getByText('High CPU alarm')).toBeInTheDocument());
    });

    it('is collapsed by default and expands to the 5-step workflow on click', () => {
      expect(screen.queryByText('1 · Detect')).not.toBeInTheDocument();
      fireEvent.click(screen.getByText('High CPU alarm'));
      expect(screen.getByText('1 · Detect')).toBeInTheDocument();
      expect(screen.getByText(TOOL_CATALOG.entries[0].detect)).toBeInTheDocument();
      expect(screen.getByText('5 · Remediate')).toBeInTheDocument();
    });

    it('collapses again on a second click', () => {
      fireEvent.click(screen.getByText('High CPU alarm'));
      expect(screen.getByText('1 · Detect')).toBeInTheDocument();
      fireEvent.click(screen.getByText('High CPU alarm'));
      expect(screen.queryByText('1 · Detect')).not.toBeInTheDocument();
    });

    it('copies a curl command for the payload to the clipboard', () => {
      const writeText = vi.fn();
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      fireEvent.click(screen.getByText('High CPU alarm'));
      fireEvent.click(screen.getByRole('button', { name: /copy curl/i }));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('curl -s -X POST'));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/signal/ingest/cloudwatch'));
      expect(mocks.toastSuccess).toHaveBeenCalledWith('curl copied');
    });

    it('fires the payload through the live pipeline and shows an accepted result with no event id', async () => {
      mocks.apiPost.mockResolvedValue({ data: {} });
      fireEvent.click(screen.getByText('High CPU alarm'));
      fireEvent.click(screen.getByRole('button', { name: /fire through live pipeline/i }));
      expect(mocks.apiPost).toHaveBeenCalledWith(
        '/signal/ingest/cloudwatch',
        JSON.parse(TOOL_CATALOG.entries[0].payload)
      );
      await waitFor(() =>
        expect(screen.getByText(/accepted — view in Event Stream/)).toBeInTheDocument()
      );
    });

    it('shows a rejected-ingest result on a failed fire', async () => {
      mocks.apiPost.mockRejectedValue({ response: { data: { error: 'bad signature' } } });
      fireEvent.click(screen.getByText('High CPU alarm'));
      fireEvent.click(screen.getByRole('button', { name: /fire through live pipeline/i }));
      await waitFor(() => expect(screen.getByText(/✗ bad signature/)).toBeInTheDocument());
    });

    it('traces a fired event to the incident it joined and links to it', async () => {
      vi.useFakeTimers();
      mocks.apiPost.mockResolvedValue({ data: { event_id: 'ev-1' } });
      mocks.event.mockResolvedValue({ decision: 'new_incident', incident_id: 'INC-9' });

      fireEvent.click(screen.getByText('High CPU alarm'));
      fireEvent.click(screen.getByRole('button', { name: /fire through live pipeline/i }));

      // trackFired's first poll waits 1400ms before calling signalApi.event.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1400);
      });

      expect(screen.getByText(/new incident → open INC-9/)).toBeInTheDocument();
      fireEvent.click(screen.getByText(/new incident → open INC-9/));
      // Navigation happened via useNavigate; nothing further to assert without a router spy,
      // but the click handler must not throw.
    });
  });
});
