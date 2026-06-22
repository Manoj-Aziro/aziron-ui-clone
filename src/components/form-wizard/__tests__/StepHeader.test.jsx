import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StepHeader } from '../StepHeader';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      if (key === 'stepOf') return `Step ${options.current} of ${options.total}`;
      return `t:${key}`;
    },
  }),
}));

describe('StepHeader (re-export of WizardStepper)', () => {
  const steps = [
    { id: 'one', title: 'General' },
    { id: 'two', titleKey: 'persona' },
    { id: 'three', title: 'Review' },
  ];

  it('re-exports WizardStepper and renders without throwing', () => {
    render(<StepHeader steps={steps} currentStepIndex={0} title="Agent Wizard" />);

    expect(screen.getByText('Agent Wizard')).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
  });
});
