import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import LanguageSelector from '../LanguageSelector';

const mockChangeLanguage = vi.fn();

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: {
      resolvedLanguage: 'en',
      changeLanguage: mockChangeLanguage,
    },
  }),
}));

vi.mock('@/components/ui/radio-group', () => ({
  RadioGroup: ({ children, onValueChange, value }) => (
    <div data-testid="radio-group" data-value={value} onClick={() => onValueChange('fr')}>
      {children}
    </div>
  ),
  RadioGroupItem: ({ value, id }) => <input type="radio" value={value} id={id} readOnly />,
}));

vi.mock('@/components/ui/label', () => ({
  Label: ({ children, ...props }) => <label {...props}>{children}</label>,
}));

describe('LanguageSelector', () => {
  it('renders language title and description', () => {
    render(<LanguageSelector />);

    expect(screen.getByText('language.title')).toBeInTheDocument();
    expect(screen.getByText('language.description')).toBeInTheDocument();
  });

  it('renders available language options', () => {
    render(<LanguageSelector />);

    expect(screen.getByTestId('radio-group')).toBeInTheDocument();
    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0);
  });

  it('changes language on radio group value change', () => {
    render(<LanguageSelector />);

    fireEvent.click(screen.getByTestId('radio-group'));
    expect(mockChangeLanguage).toHaveBeenCalledWith('fr');
  });
});
