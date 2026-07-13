import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../insurance-tab/PolicyAssistantChat', () => ({
  default: () => <div data-testid="policy-chat">chat</div>,
}));

import SubmittedEnrollmentView from '../SubmittedEnrollmentView';

const submission = {
  premium: '₹4,200',
  coverageAmount: '₹5,00,000',
  plan: 'Family floater',
  submittedOn: 'Jun 10, 2026',
  provider: 'Acme Health',
  policyStartDate: 'Jul 01, 2026',
  validity: 'Till Jun 30, 2027',
  members: [
    { id: 'self', name: 'Jane', relation: 'Employee (Self)', dob: '1990-01-01', gender: 'Female' },
    { id: 'd1', name: 'Spouse', relation: 'Wife', dob: '1992-02-02', gender: 'Female' },
  ],
};

describe('SubmittedEnrollmentView', () => {
  it('renders summary metrics and insured members', () => {
    render(<SubmittedEnrollmentView submission={submission} policyAgentId="a1" />);

    expect(screen.getByText('₹4,200')).toBeInTheDocument();
    expect(screen.getByText('₹5,00,000')).toBeInTheDocument();
    expect(screen.getByText('Family floater')).toBeInTheDocument();
    expect(screen.getByText('Acme Health')).toBeInTheDocument();
    expect(screen.getByText('2 insured')).toBeInTheDocument();
    expect(screen.getByText('Jane')).toBeInTheDocument();
    expect(screen.getByText('Spouse')).toBeInTheDocument();
  });

  it('opens and closes the policy assistant chat overlay', () => {
    render(<SubmittedEnrollmentView submission={submission} policyAgentId="a1" />);

    // FAB visible, chat not yet open
    expect(screen.queryByTestId('policy-chat')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Open policy assistant'));
    expect(screen.getByTestId('policy-chat')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Close'));
    expect(screen.queryByTestId('policy-chat')).not.toBeInTheDocument();
  });

  it('closes overlay via backdrop click', () => {
    render(<SubmittedEnrollmentView submission={submission} policyAgentId="a1" />);
    fireEvent.click(screen.getByLabelText('Open policy assistant'));
    fireEvent.click(screen.getByLabelText('Close policy assistant'));
    expect(screen.queryByTestId('policy-chat')).not.toBeInTheDocument();
  });

  it('defaults policyAgentId to empty string', () => {
    render(<SubmittedEnrollmentView submission={submission} />);
    expect(screen.getByText('Insured members')).toBeInTheDocument();
  });
});
