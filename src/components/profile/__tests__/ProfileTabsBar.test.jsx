import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';

import ProfileTabsBar from '../ProfileTabsBar';

const t = vi.fn((key, fallback) => fallback ?? key);

describe('ProfileTabsBar', () => {
  it('renders Overview and Insurance tabs (insurance layout)', () => {
    render(
      <MemoryRouter initialEntries={['/profile/insurance']}>
        <ProfileTabsBar isInsurance t={t} />
      </MemoryRouter>
    );

    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByText('Insurance')).toBeInTheDocument();
  });

  it('renders non-insurance layout with custom insuranceNavLink', () => {
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <ProfileTabsBar isInsurance={false} t={t} insuranceNavLink="/profile/insurance/submitted" />
      </MemoryRouter>
    );

    const insuranceLink = screen.getByText('Insurance').closest('a');
    expect(insuranceLink).toHaveAttribute('href', '/profile/insurance/submitted');
  });
});
