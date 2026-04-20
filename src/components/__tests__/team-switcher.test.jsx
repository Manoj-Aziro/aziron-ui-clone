import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { TeamSwitcher } from '../team-switcher';

const navigateMock = vi.fn();
const themeState = { theme: 'light' };
const sidebarState = { isMobile: false, state: 'expanded' };

vi.mock('next-themes', () => ({
  useTheme: () => themeState,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
}));

vi.mock('../ui/sidebar', () => ({
  SidebarMenu: ({ children }) => <div>{children}</div>,
  SidebarMenuItem: ({ children }) => <div>{children}</div>,
  useSidebar: () => sidebarState,
}));

describe('TeamSwitcher', () => {
  it('renders provided azironName when passed', () => {
    render(<TeamSwitcher azironName="Aziron AI" />);
    expect(screen.getByRole('img', { name: 'Aziron label' })).toHaveAttribute('src', 'Aziron AI');
  });

  it('uses dark label when theme includes dark and no custom name is provided', () => {
    themeState.theme = 'light';
    const { unmount } = render(<TeamSwitcher />);
    const lightSrc = screen.getByRole('img', { name: 'Aziron label' }).getAttribute('src');
    unmount();

    themeState.theme = 'dark';
    render(<TeamSwitcher />);
    const darkSrc = screen.getByRole('img', { name: 'Aziron label' }).getAttribute('src');

    expect(darkSrc).not.toBe(lightSrc);
    themeState.theme = 'light';
  });

  it('hides label in collapsed desktop mode', () => {
    sidebarState.state = 'collapsed';
    sidebarState.isMobile = false;
    render(<TeamSwitcher />);
    expect(screen.queryByRole('img', { name: 'Aziron label' })).not.toBeInTheDocument();
    sidebarState.state = 'expanded';
  });

  it('shows label in collapsed mobile mode', () => {
    sidebarState.state = 'collapsed';
    sidebarState.isMobile = true;
    render(<TeamSwitcher />);
    expect(screen.getByRole('img', { name: 'Aziron label' })).toBeInTheDocument();
    sidebarState.state = 'expanded';
    sidebarState.isMobile = false;
  });

  it('navigates to dashboard on click', async () => {
    const user = userEvent.setup();
    render(<TeamSwitcher />);

    await user.click(screen.getByRole('button', { name: 'Go to dashboard' }));

    expect(navigateMock).toHaveBeenCalledWith('/dashboard');
  });
});
