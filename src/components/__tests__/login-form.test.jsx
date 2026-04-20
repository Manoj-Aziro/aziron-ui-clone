import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { LoginForm } from '../login-form';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
  }),
}));

vi.mock('../team-switcher', () => ({
  TeamSwitcher: () => <div data-testid="team-switcher" />,
}));

const baseProps = {
  values: { username: 'user@demo.com', password: 'secret' },
  errors: {},
  touched: {},
  formError: '',
  isSubmitting: false,
  onChange: vi.fn(),
  onBlur: vi.fn(),
  onSSOLogin: vi.fn(),
  onSubmit: vi.fn((e) => e.preventDefault()),
};

describe('LoginForm', () => {
  it('submits the form and triggers SSO action', async () => {
    const user = userEvent.setup();
    render(<LoginForm {...baseProps} />);

    await user.click(screen.getByRole('button', { name: 'login.signInButton' }));
    expect(baseProps.onSubmit).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'login.continueWithMicrosoft' }));
    expect(baseProps.onSSOLogin).toHaveBeenCalled();
  });

  it('toggles password visibility', async () => {
    const user = userEvent.setup();
    render(<LoginForm {...baseProps} />);

    const passwordInput = screen.getByLabelText('login.passwordLabel');
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'login.showPassword' }));
    expect(passwordInput).toHaveAttribute('type', 'text');
  });
});
