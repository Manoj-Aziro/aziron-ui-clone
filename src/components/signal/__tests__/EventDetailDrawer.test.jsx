import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ event: vi.fn() }));

vi.mock('@/services/signalApiService', () => ({
  signalApi: { event: (...args) => mocks.event(...args) },
}));

import EventDetailDrawer from '../EventDetailDrawer';

const EVENT = {
  event_id: 'EVT-7',
  source: 'prometheus',
  status: 'firing',
  observed_at: '2026-07-15T08:00:00Z',
  received_at: '2026-07-15T08:00:02Z',
  external_id: 'am-42',
  fingerprint: 'fp-42',
  environment: 'stg01',
  service: 'canvas',
  resource: 'deployment/canvas-api',
  event_type: 'CanvasBuildFailureRate',
  class: 'error-rate',
  severity: 'critical',
  decision: 'attached',
  incident_id: 'INC-42',
  score: 0.9412,
  reason: 'same service and alert fingerprint',
  dimensions: { temporal: 0.98 },
  labels: { owner: 'canvas-oncall' },
  annotations: { summary: 'Canvas builds are failing' },
  raw_payload: {
    alert: 'CanvasBuildFailureRate',
    nested: { access_token: 'must-not-render', safe: 'visible' },
  },
};

function renderDrawer(props = {}) {
  return render(
    <MemoryRouter>
      <EventDetailDrawer eventId="EVT-7" onClose={vi.fn()} {...props} />
    </MemoryRouter>
  );
}

describe('EventDetailDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.event.mockResolvedValue(EVENT);
  });

  it('loads the selected event and renders lifecycle, resource, correlation, and incident link', async () => {
    renderDrawer();

    expect(screen.getByLabelText('Loading event detail')).toBeInTheDocument();
    await waitFor(() => expect(mocks.event).toHaveBeenCalledWith('EVT-7'));
    expect(await screen.findByText('deployment/canvas-api')).toBeInTheDocument();
    expect(screen.getByText('same service and alert fingerprint')).toBeInTheDocument();
    expect(screen.getByText('0.941')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open incident INC-42/i })).toHaveAttribute(
      'href',
      '/signal/incidents/INC-42'
    );
  });

  it('masks secret-like payload fields again before rendering them', async () => {
    renderDrawer();

    expect(await screen.findByText('Redacted payload')).toBeInTheDocument();
    expect(screen.getByText(/"access_token": "\[REDACTED\]"/)).toBeInTheDocument();
    expect(screen.getByText(/"safe": "visible"/)).toBeInTheDocument();
    expect(screen.queryByText(/must-not-render/)).not.toBeInTheDocument();
  });

  it('keeps an actionable retry state when the detail request fails', async () => {
    mocks.event.mockRejectedValueOnce(new Error('event unavailable')).mockResolvedValueOnce(EVENT);
    renderDrawer();

    expect(await screen.findByText('event unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('deployment/canvas-api')).toBeInTheDocument();
    expect(mocks.event).toHaveBeenCalledTimes(2);
  });
});
