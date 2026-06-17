import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StepNavigator } from '../StepNavigator';

const mockNavigate = vi.fn();
const mockDispatch = vi.fn();

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) =>
      ({ cancel: 'Cancel', back: 'Back', next: 'Next', createAgent: 'Create Agent' })[key] || key,
  }),
}));

vi.mock('react-router-dom', () => ({
  useLocation: () => ({ search: '?back=/dashboard' }),
  useNavigate: () => mockNavigate,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
}));

vi.mock('@/redux/slices/createAgentSlice', () => ({
  clearToolsCat: () => ({ type: 'clear' }),
}));

describe('StepNavigator (re-export of WizardFooter)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('re-exports WizardFooter and triggers next handler', () => {
    const onNext = vi.fn();
    render(
      <StepNavigator isFirstStep onNext={onNext} isNextDisabled={false} isFinalStep={false} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
