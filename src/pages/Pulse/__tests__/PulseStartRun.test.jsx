import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PulseStartRunDialog } from '../PulseStartRun';

const mocks = vi.hoisted(() => ({
  createTestRun: vi.fn(),
  fleet: vi.fn(),
  gitConnections: vi.fn(),
  testControlSettings: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    createTestRun: (...args) => mocks.createTestRun(...args),
    fleet: (...args) => mocks.fleet(...args),
    gitConnections: (...args) => mocks.gitConnections(...args),
    testControlSettings: (...args) => mocks.testControlSettings(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

function renderDialog() {
  return render(
    <MemoryRouter>
      <PulseStartRunDialog open onOpenChange={vi.fn()} onCreated={vi.fn()} />
    </MemoryRouter>
  );
}

describe('PulseStartRunDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.gitConnections.mockResolvedValue({
      connections: [{ id: 'repo-1', repo_full_name: 'acme/demo' }],
    });
    mocks.testControlSettings.mockResolvedValue({ settings: {} });
    mocks.fleet.mockResolvedValue(null);
    mocks.createTestRun.mockResolvedValue({ run: { id: 'run-new' } });
  });

  it('uses the four-step wizard and preserves the existing run payload', async () => {
    renderDialog();

    fireEvent.change(screen.getByPlaceholderText('https://github.com/org/repo/pull/123'), {
      target: { value: 'https://github.com/acme/demo/pull/42' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByRole('heading', { name: 'Test scope' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByRole('heading', { name: 'Runtime' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(screen.getByRole('heading', { name: 'Review & run' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Start run/i }));

    await waitFor(() => {
      expect(mocks.createTestRun).toHaveBeenCalledWith(
        expect.objectContaining({
          triggerSource: 'manual',
          source: expect.objectContaining({
            type: 'pr',
            prUrl: 'https://github.com/acme/demo/pull/42',
          }),
          scope: { unit: true, e2e: false },
          selectionMode: 'pulse_selected',
        })
      );
    });
  });
});
