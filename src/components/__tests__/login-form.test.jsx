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

    // Toggling back hits the hidePassword aria-label branch
    await user.click(screen.getByRole('button', { name: 'login.hidePassword' }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('shows the loading spinner while submitting and hides the form', () => {
    render(<LoginForm {...baseProps} isSubmitting />);

    expect(screen.getByText('login.authInProgress')).toBeInTheDocument();
    expect(screen.getByText('login.authInProgressSubtitle')).toBeInTheDocument();
    expect(screen.queryByTestId('login-heading')).not.toBeInTheDocument();
  });

  it('renders the form error banner when formError is set', () => {
    render(<LoginForm {...baseProps} formError="Invalid credentials" />);

    expect(screen.getByTestId('login-form-error')).toHaveTextContent('Invalid credentials');
  });

  it('renders username and password field errors when touched and invalid', () => {
    render(
      <LoginForm
        {...baseProps}
        touched={{ username: true, password: true }}
        errors={{ username: 'Username required', password: 'Password required' }}
      />
    );

    expect(screen.getByTestId('username-error')).toHaveTextContent('Username required');
    expect(screen.getByTestId('password-error')).toHaveTextContent('Password required');

    const usernameInput = screen.getByLabelText('login.emailLabel');
    expect(usernameInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('does not render field errors when fields are untouched', () => {
    render(
      <LoginForm
        {...baseProps}
        touched={{}}
        errors={{ username: 'Username required', password: 'Password required' }}
      />
    );

    expect(screen.queryByTestId('username-error')).not.toBeInTheDocument();
    expect(screen.queryByTestId('password-error')).not.toBeInTheDocument();
  });
});
