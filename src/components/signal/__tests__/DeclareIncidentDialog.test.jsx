import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  declare: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: { declare: (...a) => mocks.declare(...a) },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

import DeclareIncidentDialog from '../DeclareIncidentDialog';

// Finds a Select trigger <button> by the text currently displayed inside it
// (placeholder or selected value) — the shared Select is a plain button, not a
// native <select>, so this is the reliable way to grab a specific one when
// several triggers are on screen at once.
const triggerShowing = (text) =>
  screen.getAllByRole('button').find((btn) => btn.textContent.includes(text));

describe('DeclareIncidentDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing (dialog closed) when open is false', () => {
    render(<DeclareIncidentDialog open={false} services={['orders-api']} />);
    expect(screen.queryByText('Declare an incident')).not.toBeInTheDocument();
  });

  it('defaults the service to the first topology node and severity to P3', () => {
    render(<DeclareIncidentDialog open services={['orders-api', 'orders-db']} />);
    expect(triggerShowing('orders-api')).toBeTruthy();
    expect(triggerShowing('P3')).toBeTruthy();
  });

  it('blocks submit with a toast when no service is available and title is empty', async () => {
    render(<DeclareIncidentDialog open services={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /declare/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Pick a service and describe what is broken');
    });
    expect(mocks.declare).not.toHaveBeenCalled();
  });

  it('submits the declare payload with the typed title and default service/severity', async () => {
    mocks.declare.mockResolvedValue({ incident: { id: 'INC-9' } });
    const onDeclared = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <DeclareIncidentDialog
        open
        services={['orders-api']}
        onOpenChange={onOpenChange}
        onDeclared={onDeclared}
      />
    );
    fireEvent.change(screen.getByLabelText('What is broken?'), {
      target: { value: 'checkout errors after the 14:00 deploy' },
    });
    fireEvent.click(screen.getByRole('button', { name: /declare/i }));

    await waitFor(() => expect(mocks.declare).toHaveBeenCalled());
    expect(mocks.declare).toHaveBeenCalledWith({
      service: 'orders-api',
      severity: 'P3',
      title: 'checkout errors after the 14:00 deploy',
      reporter: 'dominic@aziro.com',
      channel: 'ui',
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Incident declared on orders-api');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onDeclared).toHaveBeenCalledWith({ id: 'INC-9' });
  });

  it('trims whitespace from the title before submitting', async () => {
    mocks.declare.mockResolvedValue({});
    render(<DeclareIncidentDialog open services={['orders-api']} onDeclared={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('What is broken?'), {
      target: { value: '  padded title  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /declare/i }));
    await waitFor(() => expect(mocks.declare).toHaveBeenCalled());
    expect(mocks.declare.mock.calls[0][0].title).toBe('padded title');
  });

  it('submits on Enter in the title field', async () => {
    mocks.declare.mockResolvedValue({});
    render(<DeclareIncidentDialog open services={['orders-api']} />);
    const input = screen.getByLabelText('What is broken?');
    fireEvent.change(input, { target: { value: 'enter-triggered submit' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(mocks.declare).toHaveBeenCalled());
  });

  it('shows a toast and does not close on a failed declare', async () => {
    mocks.declare.mockRejectedValue(new Error('backend unavailable'));
    const onOpenChange = vi.fn();
    render(<DeclareIncidentDialog open services={['orders-api']} onOpenChange={onOpenChange} />);
    fireEvent.change(screen.getByLabelText('What is broken?'), {
      target: { value: 'will fail' },
    });
    fireEvent.click(screen.getByRole('button', { name: /declare/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('backend unavailable');
    });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('calls onOpenChange(false) when Cancel is clicked', () => {
    const onOpenChange = vi.fn();
    render(<DeclareIncidentDialog open services={['orders-api']} onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('lets the user override the default severity', async () => {
    mocks.declare.mockResolvedValue({});
    render(<DeclareIncidentDialog open services={['orders-api']} />);
    fireEvent.click(triggerShowing('P3'));
    fireEvent.click(screen.getByText('P1'));
    fireEvent.change(screen.getByLabelText('What is broken?'), {
      target: { value: 'sev override' },
    });
    fireEvent.click(screen.getByRole('button', { name: /declare/i }));
    await waitFor(() => expect(mocks.declare).toHaveBeenCalled());
    expect(mocks.declare.mock.calls[0][0].severity).toBe('P1');
  });

  it("disables the service select and shows 'No services' when the topology is empty", () => {
    render(<DeclareIncidentDialog open services={[]} />);
    expect(triggerShowing('No services')).toBeDisabled();
  });
});
