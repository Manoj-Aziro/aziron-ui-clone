import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const i18nState = vi.hoisted(() => ({
  language: 'en-US',
  changeLanguage: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: i18nState }),
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ children, onValueChange }) => (
    <div>
      {children}
      <button type="button" onClick={() => onValueChange?.('ja')}>
        trigger-language-change
      </button>
    </div>
  ),
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectValue: ({ children }) => <div>{children}</div>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children }) => <div>{children}</div>,
}));

import LanguageSelect from '../LanguageSelect';

describe('LanguageSelect', () => {
  beforeEach(() => {
    i18nState.language = 'en-US';
    i18nState.changeLanguage.mockReset();
  });

  it('renders fallback english language when i18n language is empty', () => {
    i18nState.language = '';

    render(<LanguageSelect />);

    expect(document.querySelector('span.tracking-wide.lowercase')).toHaveTextContent('en');
    expect(screen.getAllByText('🇺🇸').length).toBeGreaterThan(0);
  });

  it('renders japanese language state based on i18n code', () => {
    i18nState.language = 'ja-JP';

    render(<LanguageSelect />);

    expect(document.querySelector('span.tracking-wide.lowercase')).toHaveTextContent('ja');
    expect(screen.getAllByText('🇯🇵').length).toBeGreaterThan(0);
  });

  it('falls back language metadata when code is unknown and still shows code text', () => {
    i18nState.language = 'zz-ZZ';

    render(<LanguageSelect className="custom-language-select" />);

    expect(document.querySelector('span.tracking-wide.lowercase')).toHaveTextContent('zz');
    expect(screen.getAllByText('🇺🇸').length).toBeGreaterThan(0);
    expect(document.querySelector('.custom-language-select')).toBeInTheDocument();
  });

  it('changes language through onValueChange callback', () => {
    render(<LanguageSelect />);

    fireEvent.click(screen.getByRole('button', { name: 'trigger-language-change' }));
    expect(i18nState.changeLanguage).toHaveBeenCalledWith('ja');
  });
});
