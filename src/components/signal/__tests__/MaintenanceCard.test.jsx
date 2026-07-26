import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MaintenanceCard from '../MaintenanceCard';

const nameInput = () => screen.getByLabelText('Name');
const servicesInput = () => screen.getByLabelText(/Services/);
const minutesInput = () => screen.getByLabelText('Minutes');
const startButton = () => screen.getByRole('button', { name: /start/i });

describe('MaintenanceCard', () => {
  it('renders the empty state with default field values and no crash without callbacks', () => {
    render(<MaintenanceCard />);
    expect(screen.getByText('No maintenance windows yet.')).toBeInTheDocument();
    expect(nameInput()).toHaveValue('');
    expect(servicesInput()).toHaveValue('');
    expect(minutesInput()).toHaveValue('30');
  });

  it('adds a window with defaults when the name and services are left blank', async () => {
    const onAdd = vi.fn().mockResolvedValue();
    render(<MaintenanceCard onAdd={onAdd} />);
    fireEvent.click(startButton());
    await waitFor(() =>
      expect(onAdd).toHaveBeenCalledWith({ name: 'maintenance', services: [], minutes: 30 })
    );
  });

  it('adds a window with a typed name, csv services, and custom minutes, then resets the form', async () => {
    const onAdd = vi.fn().mockResolvedValue();
    render(<MaintenanceCard onAdd={onAdd} />);
    fireEvent.change(nameInput(), { target: { value: 'db patch' } });
    fireEvent.change(servicesInput(), { target: { value: 'orders-db, orders-api,' } });
    fireEvent.change(minutesInput(), { target: { value: '45' } });
    fireEvent.click(startButton());

    await waitFor(() =>
      expect(onAdd).toHaveBeenCalledWith({
        name: 'db patch',
        services: ['orders-db', 'orders-api'],
        minutes: 45,
      })
    );
    await waitFor(() => expect(nameInput()).toHaveValue(''));
    expect(servicesInput()).toHaveValue('');
    expect(minutesInput()).toHaveValue('30');
  });

  it('defaults minutes to 30 when the field is cleared', async () => {
    const onAdd = vi.fn().mockResolvedValue();
    render(<MaintenanceCard onAdd={onAdd} />);
    fireEvent.change(minutesInput(), { target: { value: '' } });
    fireEvent.click(startButton());
    await waitFor(() =>
      expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ minutes: 30 }))
    );
  });

  it('defaults minutes to 30 when the field is not a number', async () => {
    const onAdd = vi.fn().mockResolvedValue();
    render(<MaintenanceCard onAdd={onAdd} />);
    fireEvent.change(minutesInput(), { target: { value: 'abc' } });
    fireEvent.click(startButton());
    await waitFor(() =>
      expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ minutes: 30 }))
    );
  });

  it('disables Start while an add is in flight and re-enables after it resolves', async () => {
    let resolveAdd;
    const onAdd = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveAdd = resolve;
        })
    );
    render(<MaintenanceCard onAdd={onAdd} />);
    fireEvent.click(startButton());
    expect(startButton()).toBeDisabled();
    resolveAdd();
    await waitFor(() => expect(startButton()).not.toBeDisabled());
  });

  it('renders an active window with its services, absorbed count, and an End now action', () => {
    const onEnd = vi.fn();
    const windows = [
      {
        id: 'mw-1',
        name: 'db maintenance',
        until: '2099-01-01T00:00:00Z',
        services: ['orders-db', 'orders-api'],
        suppressed: 7,
      },
    ];
    render(<MaintenanceCard windows={windows} onEnd={onEnd} />);
    expect(screen.getByText('db maintenance')).toBeInTheDocument();
    expect(screen.getByText(/ACTIVE · until 00:00:00Z/)).toBeInTheDocument();
    // The services join and the "N alerts absorbed" text are siblings within the
    // same element, so match on the row's full text rather than an exact node.
    const row = screen.getByText('db maintenance').closest('li');
    expect(row).toHaveTextContent('orders-db, orders-api');
    expect(row).toHaveTextContent('7 alerts absorbed');

    fireEvent.click(screen.getByRole('button', { name: /end now/i }));
    expect(onEnd).toHaveBeenCalledWith('mw-1');
  });

  it('renders an ended window with no services as "all services", no suppressed count, and no End now action', () => {
    const windows = [
      {
        id: 'mw-2',
        name: 'network patch',
        until: '2000-01-01T00:00:00Z',
        services: [],
      },
    ];
    render(<MaintenanceCard windows={windows} />);
    expect(screen.getByText('network patch')).toBeInTheDocument();
    expect(screen.getByText('ended')).toBeInTheDocument();
    const row = screen.getByText('network patch').closest('li');
    expect(row).toHaveTextContent('all services');
    expect(row).toHaveTextContent('0 alerts absorbed');
    expect(screen.queryByRole('button', { name: /end now/i })).not.toBeInTheDocument();
  });
});
