import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  putDelivery: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: { putDelivery: (...a) => mocks.putDelivery(...a) },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

import DeliveryCard from '../DeliveryCard';

describe('DeliveryCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders empty inputs when delivery is undefined', () => {
    render(<DeliveryCard />);
    expect(screen.getByPlaceholderText('SIG')).toHaveValue('');
    expect(screen.getByPlaceholderText('#incidents')).toHaveValue('');
  });

  it('seeds inputs from the delivery prop', () => {
    render(<DeliveryCard delivery={{ jira_project: 'OPS', slack_channel: '#ops-alerts' }} />);
    expect(screen.getByPlaceholderText('SIG')).toHaveValue('OPS');
    expect(screen.getByPlaceholderText('#incidents')).toHaveValue('#ops-alerts');
  });

  it('re-seeds inputs when the polled delivery prop changes', () => {
    const { rerender } = render(
      <DeliveryCard delivery={{ jira_project: 'OPS', slack_channel: '#ops-alerts' }} />
    );
    rerender(<DeliveryCard delivery={{ jira_project: 'SIG', slack_channel: '#incidents-2' }} />);
    expect(screen.getByPlaceholderText('SIG')).toHaveValue('SIG');
    expect(screen.getByPlaceholderText('#incidents')).toHaveValue('#incidents-2');
  });

  it('does not clobber in-progress edits when re-rendered with the same delivery values', () => {
    const { rerender } = render(
      <DeliveryCard delivery={{ jira_project: 'OPS', slack_channel: '#ops-alerts' }} />
    );
    fireEvent.change(screen.getByPlaceholderText('SIG'), { target: { value: 'EDITED' } });
    // A re-render with the SAME delivery values (e.g. an unrelated poll tick) must not
    // stomp the user's in-progress edit.
    rerender(<DeliveryCard delivery={{ jira_project: 'OPS', slack_channel: '#ops-alerts' }} />);
    expect(screen.getByPlaceholderText('SIG')).toHaveValue('EDITED');
  });

  it('updates local state as the user types', () => {
    render(<DeliveryCard />);
    fireEvent.change(screen.getByPlaceholderText('SIG'), { target: { value: 'NEW' } });
    fireEvent.change(screen.getByPlaceholderText('#incidents'), {
      target: { value: '#new-channel' },
    });
    expect(screen.getByPlaceholderText('SIG')).toHaveValue('NEW');
    expect(screen.getByPlaceholderText('#incidents')).toHaveValue('#new-channel');
  });

  it('applies the routing, toasts success, and calls onSaved', async () => {
    mocks.putDelivery.mockResolvedValue({});
    const onSaved = vi.fn();
    render(<DeliveryCard onSaved={onSaved} />);
    fireEvent.change(screen.getByPlaceholderText('SIG'), { target: { value: 'SIG' } });
    fireEvent.change(screen.getByPlaceholderText('#incidents'), {
      target: { value: '#incidents' },
    });
    fireEvent.click(screen.getByRole('button', { name: /apply/i }));

    await waitFor(() => expect(mocks.putDelivery).toHaveBeenCalled());
    expect(mocks.putDelivery).toHaveBeenCalledWith({
      jira_project: 'SIG',
      slack_channel: '#incidents',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Delivery routing applied');
    expect(onSaved).toHaveBeenCalled();
  });

  it('toasts the error message on a failed save', async () => {
    mocks.putDelivery.mockRejectedValue(new Error('rejected by service'));
    render(<DeliveryCard />);
    fireEvent.click(screen.getByRole('button', { name: /apply/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('rejected by service');
    });
  });

  it('falls back to a generic error toast when the rejection has no message', async () => {
    mocks.putDelivery.mockRejectedValue({});
    render(<DeliveryCard />);
    fireEvent.click(screen.getByRole('button', { name: /apply/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to save delivery routing');
    });
  });

  it('renders delivery health without mutation controls for a read-only viewer', () => {
    render(
      <DeliveryCard
        delivery={{
          jira_project: 'SIG',
          slack_channel: '#incidents',
          mode: 'shadow',
          durable_outbox: true,
        }}
        readOnly
      />
    );
    expect(screen.getByPlaceholderText('SIG')).toHaveAttribute('readonly');
    expect(screen.getByPlaceholderText('#incidents')).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: /apply/i })).not.toBeInTheDocument();
    expect(screen.getByText(/shadow mode · durable outbox/)).toBeInTheDocument();
  });
});
