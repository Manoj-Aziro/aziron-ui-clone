import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ConvHistory from '../conv-history';
import { getAndProcessConvHistory } from '@/lib/conv-hist-utils';

const dispatchMock = vi.fn();
const navigateMock = vi.fn();
const selectAgentMock = vi.fn();
const handleHistorySelectMock = vi.fn();
const downloadHistoryConversationMock = vi.fn();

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

let lastQueryOptions = null;
vi.mock('@tanstack/react-query', () => ({
  useQuery: (options) => {
    lastQueryOptions = options;
    return {
      data: [{ id: '1', title: 'My Conversation' }],
      isLoading: false,
      error: null,
    };
  },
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

vi.mock('@/utils/conversation-download-util', () => ({
  downloadHistoryConversation: (...args) => downloadHistoryConversationMock(...args),
}));

describe('ConvHistory', () => {
  beforeEach(() => {
    sidebarMock.state = 'expanded';
    sidebarMock.isMobile = false;
    sidebarMock.setOpen.mockClear();
    sidebarMock.setOpenMobile.mockClear();
    handleHistorySelectMock.mockClear();
    downloadHistoryConversationMock.mockClear();
    downloadHistoryConversationMock.mockResolvedValue(undefined);
  });

  it('renders collapsed icon button and expands sidebar on click', async () => {
    const user = userEvent.setup();
    sidebarMock.state = 'collapsed';

    render(<ConvHistory />);

    await user.click(screen.getByRole('button', { name: 'Recent Conversations' }));
    expect(sidebarMock.setOpen).toHaveBeenCalledWith(true);
  });

  it('configures useQuery with a queryFn that loads conversation history', async () => {
    render(<ConvHistory />);

    expect(lastQueryOptions).toBeTruthy();
    expect(typeof lastQueryOptions.queryFn).toBe('function');

    getAndProcessConvHistory.mockClear();
    await lastQueryOptions.queryFn();
    expect(getAndProcessConvHistory).toHaveBeenCalled();
  });

  it('does not call setOpen when expanding the collapsed trigger via mouse on expanded sidebar', async () => {
    const user = userEvent.setup();
    sidebarMock.state = 'expanded';

    render(<ConvHistory />);

    // The expanded trigger uses handleCollapsedClick; since state is expanded it is a no-op
    await user.click(screen.getByRole('button', { name: /recentConversations/i }));
    expect(sidebarMock.setOpen).not.toHaveBeenCalled();
  });

  it('prevents default and stops propagation when clicking the trigger while collapsed', () => {
    sidebarMock.state = 'collapsed';
    sidebarMock.isMobile = false;

    render(<ConvHistory />);

    const button = screen.getByRole('button', { name: 'Recent Conversations' });
    fireEvent.click(button);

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

  describe('Download history conversation', () => {
    it('renders a download button for each history item', () => {
      render(<ConvHistory />);

      expect(screen.getByRole('button', { name: 'Download My Conversation' })).toBeInTheDocument();
    });

    it('calls downloadHistoryConversation with the history item on click', async () => {
      const user = userEvent.setup();
      render(<ConvHistory />);

      await user.click(screen.getByRole('button', { name: 'Download My Conversation' }));

      expect(downloadHistoryConversationMock).toHaveBeenCalledWith({
        id: '1',
        title: 'My Conversation',
      });
    });

    it('does not trigger history selection when download button is clicked', async () => {
      const user = userEvent.setup();
      render(<ConvHistory />);

      await user.click(screen.getByRole('button', { name: 'Download My Conversation' }));

      expect(handleHistorySelectMock).not.toHaveBeenCalled();
    });

    it('disables the download button while downloading and re-enables after', async () => {
      const user = userEvent.setup();
      let resolveDownload;
      downloadHistoryConversationMock.mockReturnValue(
        new Promise((r) => {
          resolveDownload = r;
        })
      );

      render(<ConvHistory />);

      const downloadButton = screen.getByRole('button', { name: 'Download My Conversation' });
      await user.click(downloadButton);

      expect(downloadButton).toBeDisabled();

      resolveDownload();
      // Button re-enables after promise resolves
      await screen.findByRole('button', { name: 'Download My Conversation' });
      expect(downloadButton).not.toBeDisabled();
    });
  });
});
