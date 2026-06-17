import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ProfileHeader from '@/components/profile/ProfileHeader';
import { PROFILE_HEADER_GRADIENT } from '@/constants/profile.constants';

// Stub the lucide-react icons used by the component so we can assert on them.
// Keep the rest of the module intact since profile.constants.js imports other icons.
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    MapPin: (props) => <svg data-testid="icon-map-pin" {...props} />,
    Building2: (props) => <svg data-testid="icon-building" {...props} />,
  };
});

const baseProps = {
  displayName: 'Jane Doe',
  userTitle: 'Senior Engineer',
  userLocation: 'San Francisco',
  userDepartment: 'Engineering',
};

describe('ProfileHeader', () => {
  it('renders the display name', () => {
    render(<ProfileHeader {...baseProps} />);
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('Jane Doe');
  });

  it('renders the full details (expanded) when not collapsed', () => {
    const { container } = render(<ProfileHeader {...baseProps} />);

    // Title, location and department are visible in the expanded state.
    expect(screen.getByText('Senior Engineer')).toBeInTheDocument();
    expect(screen.getByText('San Francisco')).toBeInTheDocument();
    expect(screen.getByText('Engineering')).toBeInTheDocument();

    // Both icons are rendered in the expanded layout.
    expect(screen.getByTestId('icon-map-pin')).toBeInTheDocument();
    expect(screen.getByTestId('icon-building')).toBeInTheDocument();

    // The expanded gradient block should use the h-44 height class.
    expect(container.querySelector('.h-44')).toBeTruthy();
    expect(container.querySelector('.h-20')).toBeFalsy();

    // Expanded padding is applied to the text wrapper.
    expect(container.querySelector('.pl-28')).toBeTruthy();
  });

  it('defaults isCollapsed to false (renders expanded details)', () => {
    // No isCollapsed prop passed -> default value should keep details visible.
    render(<ProfileHeader {...baseProps} />);
    expect(screen.getByText('Senior Engineer')).toBeInTheDocument();
    expect(screen.getByText('Engineering')).toBeInTheDocument();
  });

  it('hides the secondary details when collapsed', () => {
    const { container } = render(<ProfileHeader {...baseProps} isCollapsed />);

    // Display name still renders.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Jane Doe');

    // Title/location/department and icons are hidden in collapsed state.
    expect(screen.queryByText('Senior Engineer')).not.toBeInTheDocument();
    expect(screen.queryByText('San Francisco')).not.toBeInTheDocument();
    expect(screen.queryByText('Engineering')).not.toBeInTheDocument();
    expect(screen.queryByTestId('icon-map-pin')).not.toBeInTheDocument();
    expect(screen.queryByTestId('icon-building')).not.toBeInTheDocument();

    // Collapsed gradient block uses the h-20 height and pl-0 padding.
    expect(container.querySelector('.h-20')).toBeTruthy();
    expect(container.querySelector('.h-44')).toBeFalsy();
    expect(container.querySelector('.pl-0')).toBeTruthy();
  });

  it('applies the profile header gradient background', () => {
    const { container } = render(<ProfileHeader {...baseProps} />);
    const gradientBlock = container.querySelector('[style]');
    expect(gradientBlock).toBeTruthy();
    expect(gradientBlock.style.background).toBe(PROFILE_HEADER_GRADIENT);
  });
});
