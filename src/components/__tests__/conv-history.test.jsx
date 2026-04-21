import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ConvHistory from '../conv-history';

const dispatchMock = vi.fn();
const navigateMock = vi.fn();
const selectAgentMock = vi.fn();
const handleHistorySelectMock = vi.fn();

const sidebarMock = {
  state: 'expanded',
  isMobile: false,
  setOpen: vi.fn(),
  setOpenMobile: vi.fn(),
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => dispatchMock,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
  useLocation: () => ({ pathname: '/agents' }),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: [{ id: '1', title: 'My Conversation' }],
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@/components/ui/collapsible', () => ({
  Collapsible: ({ children }) => <div>{children}</div>,
  CollapsibleContent: ({ children }) => <div>{children}</div>,
  CollapsibleTrigger: ({ children, asChild }) =>
    asChild ? children : <button type="button">{children}</button>,
}));

vi.mock('../ui/sidebar', () => ({
  SidebarGroup: ({ children }) => <div>{children}</div>,
  SidebarGroupLabel: ({ children }) => <div>{children}</div>,
  SidebarMenu: ({ children }) => <div>{children}</div>,
  SidebarMenuItem: ({ children }) => <div>{children}</div>,
  SidebarMenuButton: ({ children, onClick, ...props }) => (
    <button type="button" onClick={onClick} {...props}>
      {children}
    </button>
  ),
  SidebarMenuSub: ({ children }) => <div>{children}</div>,
  SidebarMenuSubItem: ({ children }) => <div>{children}</div>,
  SidebarMenuSubButton: ({ children, onClick, ...props }) => (
    <button type="button" onClick={onClick} {...props}>
      {children}
    </button>
  ),
  useSidebar: () => sidebarMock,
}));

vi.mock('./state-renderer', () => ({
  default: ({ children }) => <>{children}</>,
}));

vi.mock('@/lib/conv-hist-utils', () => ({
  getAndProcessConvHistory: vi.fn(async () => []),
  handleHistorySelect: (...args) => handleHistorySelectMock(...args),
}));

vi.mock('./app-layout/useAgentSidebar', () => ({
  useAgentSidebar: () => ({ selectAgent: selectAgentMock }),
}));

describe('ConvHistory', () => {
  beforeEach(() => {
    sidebarMock.state = 'expanded';
    sidebarMock.isMobile = false;
    sidebarMock.setOpen.mockClear();
    sidebarMock.setOpenMobile.mockClear();
    handleHistorySelectMock.mockClear();
  });

  it('renders collapsed icon button and expands sidebar on click', async () => {
    const user = userEvent.setup();
    sidebarMock.state = 'collapsed';

    render(<ConvHistory />);

    await user.click(screen.getByRole('button', { name: 'Recent Conversations' }));
    expect(sidebarMock.setOpen).toHaveBeenCalledWith(true);
  });

  it('handles history item selection and mobile close', async () => {
    const user = userEvent.setup();
    sidebarMock.state = 'expanded';
    sidebarMock.isMobile = true;

    render(<ConvHistory />);

    await user.click(screen.getByRole('button', { name: 'My Conversation' }));

    expect(handleHistorySelectMock).toHaveBeenCalled();
    expect(sidebarMock.setOpenMobile).toHaveBeenCalledWith(false);
  });
});
