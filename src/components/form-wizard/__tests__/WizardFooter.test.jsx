import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { WizardFooter } from '../WizardFooter';

const mockNavigate = vi.fn();
const mockDispatch = vi.fn();
const mockClearToolsCat = vi.fn(() => ({ type: 'clear' }));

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
  clearToolsCat: () => mockClearToolsCat(),
}));

describe('WizardFooter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders only next button on first step and handles cancel', () => {
    const onNext = vi.fn();

    render(<WizardFooter isFirstStep onNext={onNext} isNextDisabled={false} isFinalStep={false} />);

    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(mockDispatch).toHaveBeenCalledWith({ type: 'clear' });
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('renders back button on later steps and supports final label', () => {
    const onBack = vi.fn();

    render(
      <WizardFooter
        isFirstStep={false}
        isFinalStep
        onBack={onBack}
        onNext={vi.fn()}
        isNextDisabled={false}
        finalLabel="Launch"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Launch' })).toBeInTheDocument();
  });

  it('disables next button when requested', () => {
    render(<WizardFooter isFirstStep isFinalStep={false} onNext={vi.fn()} isNextDisabled />);

    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
});
