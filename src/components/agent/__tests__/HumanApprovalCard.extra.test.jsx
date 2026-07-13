import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import HumanApprovalCard from '../HumanApprovalCard';

describe('HumanApprovalCard - Extended Coverage', () => {
  it('renders approve button with correct styling and icon', () => {
    const onApprove = vi.fn();
    render(<HumanApprovalCard onApprove={onApprove} onReject={vi.fn()} />);

    const approveBtn = screen.getByRole('button', { name: 'Approve' });
    expect(approveBtn).toHaveClass('bg-[#067647]');
    expect(approveBtn).toHaveClass('text-white');
  });

  it('renders reject button with destructive styling', () => {
    const onReject = vi.fn();
    render(<HumanApprovalCard onApprove={vi.fn()} onReject={onReject} />);

    const rejectBtn = screen.getByRole('button', { name: 'Reject' });
    expect(rejectBtn).toHaveClass('border-destructive/40');
    expect(rejectBtn).toHaveClass('text-destructive');
  });

  it('disables both buttons when disabled prop is true', () => {
    render(<HumanApprovalCard disabled onApprove={vi.fn()} onReject={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();
  });

  it('keeps buttons enabled when disabled prop is false', () => {
    render(<HumanApprovalCard disabled={false} onApprove={vi.fn()} onReject={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Approve' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).not.toBeDisabled();
  });

  it('has animation slide-in from bottom styling', () => {
    const { container } = render(<HumanApprovalCard onApprove={vi.fn()} onReject={vi.fn()} />);

    const wrapper = container.querySelector('.animate-in');
    expect(wrapper).toHaveClass('slide-in-from-bottom-4');
    expect(wrapper).toHaveClass('fade-in');
  });

  it('renders in a card container with border', () => {
    const { container } = render(<HumanApprovalCard onApprove={vi.fn()} onReject={vi.fn()} />);

    const cardDiv = container.querySelector('.rounded-2xl');
    expect(cardDiv).toHaveClass('border');
    expect(cardDiv).toHaveClass('border-border');
    expect(cardDiv).toHaveClass('bg-card');
  });

  it('both buttons default to type="button" to prevent form submission on click', () => {
    render(<HumanApprovalCard onApprove={vi.fn()} onReject={vi.fn()} />);

    const approveBtn = screen.getByRole('button', { name: 'Approve' });
    const rejectBtn = screen.getByRole('button', { name: 'Reject' });

    expect(approveBtn).toHaveAttribute('type', 'button');
    expect(rejectBtn).toHaveAttribute('type', 'button');
  });

  it('handles multiple rapid approve/reject clicks', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onReject = vi.fn();

    render(<HumanApprovalCard onApprove={onApprove} onReject={onReject} />);

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(onApprove).toHaveBeenCalledTimes(2);
    expect(onReject).toHaveBeenCalledTimes(1);
  });
});
