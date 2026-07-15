import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const serviceMocks = vi.hoisted(() => ({
  startPulseFix: vi.fn(),
  getPulseFixStatus: vi.fn(),
  navigateToPublishedPR: vi.fn(),
}));

vi.mock('@/services/pulseFixService', () => serviceMocks);

import PulseFixConfirm from './PulseFixConfirm';

const tokenFor = (overrides = {}) => {
  const encode = (value) =>
    globalThis
      .btoa(JSON.stringify(value))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '');
  const claims = {
    jti: '3dc8e980-8cc4-4699-9c16-c2b21a26b9f8',
    repo_full_name: 'org/repo',
    pr_number: 42,
    finding_id: 'finding-7',
    source_head_sha: 'abc123def456',
    source_head_ref: 'feature/fix',
    source_base_ref: 'main',
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}.signature`;
};

const renderPage = (token = tokenFor()) =>
  render(
    <MemoryRouter initialEntries={[`/pulse/fix/confirm?token=${encodeURIComponent(token)}`]}>
      <PulseFixConfirm />
    </MemoryRouter>
  );

describe('PulseFixConfirm', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('submits once, polls progress, and navigates only after PR publication', async () => {
    let releaseStart;
    serviceMocks.startPulseFix.mockReturnValue(
      new Promise((resolve) => {
        releaseStart = resolve;
      })
    );
    serviceMocks.getPulseFixStatus
      .mockResolvedValueOnce({ status: 'running' })
      .mockResolvedValueOnce({
        status: 'completed',
        pr_url: 'https://github.com/org/repo/pull/99',
      });
    renderPage();

    expect(screen.getByText('finding-7')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: /confirm and start fix/i });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(serviceMocks.startPulseFix).toHaveBeenCalledTimes(1);

    await act(async () => {
      releaseStart({
        command_id: 'command-1',
        status: 'queued',
        status_url: '/api/v1/pulse/fix/requests/command-1',
        reused: true,
      });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(serviceMocks.getPulseFixStatus).toHaveBeenCalledTimes(1);
    expect(serviceMocks.navigateToPublishedPR).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersToNextTimerAsync();
    });
    expect(screen.getByText(/published successfully/i)).toBeInTheDocument();
    expect(serviceMocks.navigateToPublishedPR).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersToNextTimerAsync();
    });
    expect(serviceMocks.navigateToPublishedPR).toHaveBeenCalledWith(
      'https://github.com/org/repo/pull/99'
    );
  });

  it('renders a controlled source-head error', async () => {
    serviceMocks.startPulseFix.mockRejectedValue({
      response: { data: { error: 'source PR head changed' } },
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /confirm and start fix/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/source pull request changed/i)).toBeInTheDocument();
    expect(serviceMocks.getPulseFixStatus).not.toHaveBeenCalled();
  });

  it('fails closed for an expired token without submitting', () => {
    renderPage(tokenFor({ exp: 1 }));
    expect(screen.getByText(/fix link has expired/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /confirm and start fix/i })
    ).not.toBeInTheDocument();
    expect(serviceMocks.startPulseFix).not.toHaveBeenCalled();
  });
});
