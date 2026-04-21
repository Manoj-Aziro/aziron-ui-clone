import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { WorkflowStep } from '../WorkflowStep';

describe('WorkflowStep', () => {
  const onFieldChange = vi.fn();

  const baseProps = {
    values: {
      enableTools: false,
      escalationContact: '',
      goal: '',
      handoff: '',
    },
    errors: {},
    showValidation: false,
    onFieldChange,
  };

  it('updates checkbox, input and textareas', () => {
    render(<WorkflowStep {...baseProps} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /allow tool execution/i }));
    fireEvent.change(screen.getByLabelText('Escalation contact'), {
      target: { value: 'ops@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Primary goal'), {
      target: { value: 'Resolve billing quickly.' },
    });
    fireEvent.change(screen.getByLabelText('Human hand-off instructions'), {
      target: { value: 'Escalate after two failed attempts.' },
    });

    expect(onFieldChange).toHaveBeenCalledWith('enableTools', true);
    expect(onFieldChange).toHaveBeenCalledWith('escalationContact', 'ops@example.com');
    expect(onFieldChange).toHaveBeenCalledWith('goal', 'Resolve billing quickly.');
    expect(onFieldChange).toHaveBeenCalledWith('handoff', 'Escalate after two failed attempts.');
  });

  it('renders error hints and aria-invalid fields', () => {
    render(
      <WorkflowStep
        {...baseProps}
        showValidation
        errors={{
          escalationContact: 'Contact is required',
          goal: 'Goal is required',
          handoff: 'Handoff instructions required',
        }}
      />
    );

    expect(screen.getByText('Contact is required')).toBeInTheDocument();
    expect(screen.getByText('Goal is required')).toBeInTheDocument();
    expect(screen.getByText('Handoff instructions required')).toBeInTheDocument();

    expect(screen.getByLabelText('Escalation contact')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Primary goal')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Human hand-off instructions')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
  });
});
