import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LaunchChecklistStep } from '../LaunchChecklistStep';

describe('LaunchChecklistStep', () => {
  const onFieldChange = vi.fn();

  const baseProps = {
    values: {
      notifyTeam: false,
      requireHumanReview: false,
      launchNotes: '',
      confirmLaunch: false,
    },
    errors: {},
    showValidation: false,
    onFieldChange,
  };

  it('handles all checkbox and notes updates', () => {
    render(<LaunchChecklistStep {...baseProps} />);

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    fireEvent.change(screen.getByLabelText('Launch notes'), {
      target: { value: 'Notify support and sales.' },
    });
    fireEvent.click(checkboxes[2]);

    expect(onFieldChange).toHaveBeenCalledWith('notifyTeam', true);
    expect(onFieldChange).toHaveBeenCalledWith('requireHumanReview', true);
    expect(onFieldChange).toHaveBeenCalledWith('launchNotes', 'Notify support and sales.');
    expect(onFieldChange).toHaveBeenCalledWith('confirmLaunch', true);
  });

  it('shows validation message for confirm launch and notes', () => {
    render(
      <LaunchChecklistStep
        {...baseProps}
        showValidation
        errors={{
          launchNotes: 'Launch notes missing',
          confirmLaunch: 'Please confirm before launch',
        }}
      />
    );

    expect(screen.getByText('Launch notes missing')).toBeInTheDocument();
    expect(screen.getByText('Please confirm before launch')).toBeInTheDocument();
    expect(screen.getByLabelText('Launch notes')).toHaveAttribute('aria-invalid', 'true');
  });
});
