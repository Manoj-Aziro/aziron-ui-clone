import { describe, expect, it, vi } from 'vitest';

describe('AppLayout window guards', () => {
  it('covers undefined window branches in state init and storage effect guards', async () => {
    vi.resetModules();
    vi.stubGlobal('window', undefined);

    vi.doMock('react', () => ({
      createContext: () => ({ Provider: ({ children }) => children }),
      Fragment: ({ children }) => children,
      forwardRef: (fn) => fn,
      useCallback: (fn) => fn,
      useContext: () => null,
      useEffect: (fn) => fn(),
      useMemo: (fn) => fn(),
      useRef: () => ({ current: null }),
      useState: (initialValue) => [
        typeof initialValue === 'function' ? initialValue() : initialValue,
        vi.fn(),
      ],
    }));

    vi.doMock('react-router-dom', () => ({
      Link: ({ children }) => children,
      Outlet: () => null,
      useLocation: () => ({ pathname: '/dashboard' }),
      useNavigate: () => vi.fn(),
    }));

    vi.doMock('@/components/SidebarCollapseToggle', () => ({
      default: () => null,
    }));

    vi.doMock('@/components/ui/sidebar', () => ({
      SidebarInset: ({ children }) => children,
      SidebarProvider: ({ children }) => children,
    }));

    vi.doMock('@/components/sidebar-left', () => ({
      SidebarLeft: () => null,
    }));

    vi.doMock('@/components/knowledge-hub/KnowledgeHub', () => ({
      default: () => null,
    }));

    vi.doMock('@/components/notification', () => ({
      AppNotifications: () => null,
    }));

    vi.doMock('@/lib/utils', () => ({
      cn: (...classes) => classes.filter(Boolean).join(' '),
    }));

    vi.doMock('prop-types', () => ({
      default: { node: 'node', oneOf: () => 'oneOf', string: 'string', bool: 'bool' },
    }));

    vi.doMock('@/hooks/useBreadcrumbs', () => ({
      useBreadcrumbs: () => [],
    }));

    vi.doMock('../LanguageSelect', () => ({
      default: () => null,
    }));

    vi.doMock('../useAgentSidebar', () => ({
      AgentSidebarContext: { Provider: ({ children }) => children },
    }));

    vi.doMock('../ui/breadcrumb', () => ({
      Breadcrumb: ({ children }) => children,
      BreadcrumbItem: ({ children }) => children,
      BreadcrumbList: ({ children }) => children,
      BreadcrumbPage: ({ children }) => children,
      BreadcrumbSeparator: () => null,
    }));

    vi.doMock('@/constants', () => ({
      ENV_VALUE: 'prod',
    }));

    vi.doMock('@/config/featureFlags', () => ({
      isNotificationSystemEnabled: false,
    }));

    vi.doMock('lucide-react', () => ({
      ArrowLeft: () => null,
    }));

    vi.doMock('../ui/button', () => ({
      Button: () => null,
    }));

    const { AppLayout } = await import('../index');

    expect(() => AppLayout({ children: null })).not.toThrow();

    vi.unstubAllGlobals();
  });
});
