import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseSessionDetail from '../PulseSessionDetail';

const mocks = vi.hoisted(() => ({
  pulseApi: {
    session: vi.fn(),
    sessionEvents: vi.fn(),
    prReview: vi.fn(),
    rca: vi.fn(),
    fix: vi.fn(),
    sessionContext: vi.fn(),
    sessionEvidence: vi.fn(),
  },
  pulseEventsUrl: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
  pulseEventsUrl: mocks.pulseEventsUrl,
}));

vi.mock('@/components/pulse/PulseIDE', () => ({
  PulseIDE: ({ pulseId }) => <div data-testid="pulse-ide">workspace:{pulseId}</div>,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ token: 'jwt-token' }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
  },
}));

describe('PulseSessionDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    import.meta.env.VITE_BACKEND_BASE_URL = 'http://localhost:8080';
    mocks.pulseEventsUrl.mockResolvedValue('http://localhost:8080/events');
    global.EventSource = vi.fn(() => ({
      addEventListener: vi.fn(),
      close: vi.fn(),
    }));
  });

  it('embeds the proxied vscode.dev workspace for fix sessions', async () => {
    mocks.pulseApi.session.mockResolvedValue({
      id: 'session-1',
      session_type: 'fix',
      status: 'running',
      title: 'Fix issue',
    });
    mocks.pulseApi.sessionEvents.mockResolvedValue({ events: [] });
    mocks.pulseApi.fix.mockResolvedValue({
      branch_name: 'ai/fix-123',
      tests_status: 'not_run',
      approval_status: 'pending',
      metadata: {
        workspace: {
          pulse_id: 'pulse-123',
          runtime: 'vscode.dev+fusionx',
          branch_name: 'ai/fix-123',
          workspace_url: '/api/v1/pulse/workspaces/pulse-123/ide/',
        },
      },
    });
    mocks.pulseApi.sessionContext.mockResolvedValue({ bundles: [] });
    mocks.pulseApi.sessionEvidence.mockResolvedValue({ evidence: [] });

    render(
      <MemoryRouter initialEntries={['/pulse/sessions/session-1']}>
        <Routes>
          <Route path="/pulse/sessions/:sessionId" element={<PulseSessionDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('pulse-ide')).toHaveTextContent('workspace:pulse-123');
    });

    expect(screen.getByRole('link', { name: /open workspace/i })).toHaveAttribute(
      'href',
      'http://localhost:8080/api/v1/pulse/workspaces/pulse-123/ide/?token=jwt-token'
    );
  });
});
