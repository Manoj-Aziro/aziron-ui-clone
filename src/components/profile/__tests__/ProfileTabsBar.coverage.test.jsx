import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import ProfileTabsBar from '@/components/profile/ProfileTabsBar';

// Stub the Settings icon so we can assert on it without pulling the full SVG.
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    Settings: (props) => <svg data-testid="icon-settings" {...props} />,
  };
});

// Simple translation helper mirroring repo convention: use the provided
// defaultValue when given, otherwise echo the key.
const t = (key, defaultValue) => defaultValue || key;

function renderBar(props = {}, { route = '/profile' } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ProfileTabsBar t={t} {...props} />
    </MemoryRouter>,
  );
}

describe('ProfileTabsBar', () => {
  it('renders both navigation tabs with translated labels', () => {
    renderBar();

    const overview = screen.getByRole('link', { name: 'Overview' });
    const insurance = screen.getByRole('link', { name: 'Insurance' });

    expect(overview).toBeInTheDocument();
    expect(overview).toHaveAttribute('href', '/profile');
    expect(insurance).toBeInTheDocument();
    // Default insuranceNavLink prop value.
    expect(insurance).toHaveAttribute('href', '/profile/insurance');
  });

  it('renders the settings button with icon and accessible label', () => {
    renderBar();

    const button = screen.getByRole('button', { name: 'Settings' });
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-label', 'Settings');
    expect(within(button).getByTestId('icon-settings')).toBeInTheDocument();
  });

  it('invokes onSettingsClick when the settings button is clicked', () => {
    const onSettingsClick = vi.fn();
    renderBar({ onSettingsClick });

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(onSettingsClick).toHaveBeenCalledTimes(1);
  });

  it('applies active classes to the overview NavLink on the /profile route', () => {
    renderBar({}, { route: '/profile' });

    const overview = screen.getByRole('link', { name: 'Overview' });
    // The activeClasses string is applied when isActive is true.
    expect(overview.className).toContain('border-primary');
    expect(overview.className).toContain('text-primary');

    // Insurance link is not active on this route.
    const insurance = screen.getByRole('link', { name: 'Insurance' });
    expect(insurance.className).not.toContain('border-primary');
  });

  it('applies active classes to the insurance NavLink on the insurance route', () => {
    renderBar({}, { route: '/profile/insurance' });

    const insurance = screen.getByRole('link', { name: 'Insurance' });
    expect(insurance.className).toContain('border-primary');
    expect(insurance.className).toContain('text-primary');

    // Overview uses `end`, so it is not active on the insurance route.
    const overview = screen.getByRole('link', { name: 'Overview' });
    expect(overview.className).not.toContain('border-primary');
  });

  it('honors a custom insuranceNavLink prop', () => {
    renderBar({ insuranceNavLink: '/profile/custom-insurance' });

    const insurance = screen.getByRole('link', { name: 'Insurance' });
    expect(insurance).toHaveAttribute('href', '/profile/custom-insurance');
  });

  it('uses the insurance padding layout when isInsurance is true', () => {
    const { container } = renderBar({ isInsurance: true });

    // Insurance branch applies the px-4 layout classes.
    expect(container.querySelector('.px-4')).toBeTruthy();
    // Non-insurance padding (pl-28) should be absent.
    expect(container.querySelector('.pl-28')).toBeFalsy();
  });

  it('uses the default padding layout when isInsurance is false', () => {
    const { container } = renderBar({ isInsurance: false });

    // Default (non-insurance) branch applies the pl-28 layout class.
    expect(container.querySelector('.pl-28')).toBeTruthy();
    expect(container.querySelector('.px-4')).toBeFalsy();
  });
});
