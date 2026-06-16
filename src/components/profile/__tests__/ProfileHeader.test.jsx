import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

import ProfileHeader from '../ProfileHeader';

describe('ProfileHeader', () => {
  it('renders expanded with all meta', () => {
    render(
      <ProfileHeader
        displayName="Jane Doe"
        userTitle="Engineer"
        userLocation="Bangalore"
        userDepartment="Platform"
      />
    );

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Engineer')).toBeInTheDocument();
    expect(screen.getByText('Bangalore')).toBeInTheDocument();
    expect(screen.getByText('Platform')).toBeInTheDocument();
  });

  it('renders collapsed without meta rows', () => {
    render(
      <ProfileHeader
        displayName="Jane Doe"
        userTitle="Engineer"
        userLocation="Bangalore"
        userDepartment="Platform"
        isCollapsed
      />
    );

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.queryByText('Engineer')).not.toBeInTheDocument();
    expect(screen.queryByText('Bangalore')).not.toBeInTheDocument();
  });
});
