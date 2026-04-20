import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { TeamSwitcher } from '../team-switcher';

const navigateMock = vi.fn();

vi.mock('next-themes', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
}));

vi.mock('../ui/sidebar', () => ({
  SidebarMenu: ({ children }) => <div>{children}</div>,
  SidebarMenuItem: ({ children }) => <div>{children}</div>,
  useSidebar: () => ({ isMobile: false, state: 'expanded' }),
}));

describe('TeamSwitcher', () => {
  it('navigates to dashboard on click', async () => {
    const user = userEvent.setup();
    render(<TeamSwitcher />);

    await user.click(screen.getByRole('button', { name: 'Go to dashboard' }));

    expect(navigateMock).toHaveBeenCalledWith('/dashboard');
  });
});
