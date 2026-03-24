import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import HumanApprovalCard from '../HumanApprovalCard';

describe('HumanApprovalCard', () => {
  it('shows only action buttons and fires approve/reject handlers', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onReject = vi.fn();

    render(<HumanApprovalCard onApprove={onApprove} onReject={onReject} />);

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Approval Required/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Human Approval/i)).not.toBeInTheDocument();
  });
});
