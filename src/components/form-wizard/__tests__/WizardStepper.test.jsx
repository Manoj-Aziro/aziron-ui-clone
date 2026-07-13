import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { WizardStepper } from '../WizardStepper';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      if (key === 'stepOf') return `Step ${options.current} of ${options.total}`;
      return `t:${key}`;
    },
  }),
}));

describe('WizardStepper', () => {
  const steps = [
    { id: 'one', title: 'General' },
    { id: 'two', titleKey: 'persona' },
    { id: 'three', title: 'Review' },
  ];

  it('renders progress label and desktop/mobile step text', () => {
    render(<WizardStepper steps={steps} currentStepIndex={1} title="Agent Wizard" />);

    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Agent Wizard')).toBeInTheDocument();
    expect(screen.getAllByText('t:persona').length).toBeGreaterThan(0);
  });

  it('marks completed and current circles with primary classes', () => {
    const { container } = render(
      <WizardStepper steps={steps} currentStepIndex={2} title="Agent Wizard" />
    );

    expect(container.querySelectorAll('.bg-primary').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.border-primary').length).toBeGreaterThan(0);
  });
});
