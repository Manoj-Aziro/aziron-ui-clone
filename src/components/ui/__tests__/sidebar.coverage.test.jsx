import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

// Control the mobile branch via the use-mobile hook.
let mockIsMobile = false;
vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mockIsMobile,
}));

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';

beforeEach(() => {
  mockIsMobile = false;
  document.cookie = '';
});

describe('SidebarProvider + useSidebar', () => {
  function Probe() {
    const ctx = useSidebar();
    return (
      <div>
        <span data-testid="state">{ctx?.state}</span>
        <span data-testid="open">{String(ctx?.open)}</span>
        <span data-testid="mobile">{String(ctx?.isMobile)}</span>
        <button onClick={ctx?.toggleSidebar}>toggle</button>
        <button onClick={() => ctx?.setOpen(false)}>close</button>
        <button onClick={() => ctx?.setOpen((v) => !v)}>fnclose</button>
        <button onClick={() => ctx?.setOpenMobile(true)}>openmobile</button>
      </div>
    );
  }

  it('provides default expanded state and sets cookie on setOpen', () => {
    render(
      <SidebarProvider>
        <Probe />
      </SidebarProvider>
    );
    expect(screen.getByTestId('state')).toHaveTextContent('expanded');
    expect(screen.getByTestId('open')).toHaveTextContent('true');

    fireEvent.click(screen.getByText('close'));
    expect(screen.getByTestId('state')).toHaveTextContent('collapsed');
    expect(document.cookie).toContain('sidebar_state=false');
  });

  it('respects defaultOpen=false', () => {
    render(
      <SidebarProvider defaultOpen={false}>
        <Probe />
      </SidebarProvider>
    );
    expect(screen.getByTestId('state')).toHaveTextContent('collapsed');
  });

  it('toggleSidebar flips uncontrolled open state', () => {
    render(
      <SidebarProvider>
        <Probe />
      </SidebarProvider>
    );
    fireEvent.click(screen.getByText('toggle'));
    expect(screen.getByTestId('state')).toHaveTextContent('collapsed');
    fireEvent.click(screen.getByText('toggle'));
    expect(screen.getByTestId('state')).toHaveTextContent('expanded');
  });

  it('functional updater form of setOpen works', () => {
    render(
      <SidebarProvider>
        <Probe />
      </SidebarProvider>
    );
    fireEvent.click(screen.getByText('fnclose'));
    expect(screen.getByTestId('state')).toHaveTextContent('collapsed');
  });

  it('uses controlled open prop and calls onOpenChange instead of internal state', () => {
    const onOpenChange = vi.fn();
    render(
      <SidebarProvider open={true} onOpenChange={onOpenChange}>
        <Probe />
      </SidebarProvider>
    );
    expect(screen.getByTestId('open')).toHaveTextContent('true');
    fireEvent.click(screen.getByText('close'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    // stays open because controlled prop did not change
    expect(screen.getByTestId('open')).toHaveTextContent('true');
  });

  it('keyboard shortcut (ctrl/meta + b) toggles sidebar', () => {
    render(
      <SidebarProvider>
        <Probe />
      </SidebarProvider>
    );
    act(() => {
      fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
    });
    expect(screen.getByTestId('state')).toHaveTextContent('collapsed');
    act(() => {
      fireEvent.keyDown(window, { key: 'b', metaKey: true });
    });
    expect(screen.getByTestId('state')).toHaveTextContent('expanded');
    // unrelated key does nothing
    act(() => {
      fireEvent.keyDown(window, { key: 'b' });
    });
    expect(screen.getByTestId('state')).toHaveTextContent('expanded');
  });

  it('toggleSidebar in mobile mode toggles openMobile (line 73 branch)', () => {
    mockIsMobile = true;
    function MobileProbe() {
      const ctx = useSidebar();
      return (
        <div>
          <span data-testid="m-open">{String(ctx?.openMobile)}</span>
          <button onClick={ctx?.toggleSidebar}>m-toggle</button>
        </div>
      );
    }
    render(
      <SidebarProvider>
        <MobileProbe />
      </SidebarProvider>
    );
    expect(screen.getByTestId('m-open')).toHaveTextContent('false');
    fireEvent.click(screen.getByText('m-toggle'));
    expect(screen.getByTestId('m-open')).toHaveTextContent('true');
    fireEvent.click(screen.getByText('m-toggle'));
    expect(screen.getByTestId('m-open')).toHaveTextContent('false');
  });

  it('applies custom style and className on wrapper', () => {
    const { container } = render(
      <SidebarProvider className="custom-wrapper" style={{ color: 'red' }}>
        <span>child</span>
      </SidebarProvider>
    );
    const wrapper = container.querySelector('.custom-wrapper');
    expect(wrapper).toBeInTheDocument();
    expect(wrapper).toHaveStyle({ color: 'rgb(255, 0, 0)' });
  });

  it('useSidebar returns null when used outside provider', () => {
    let value = 'unset';
    function Outside() {
      value = useSidebar();
      return <div>outside</div>;
    }
    render(<Outside />);
    expect(value).toBeNull();
  });
});

describe('Sidebar component branches', () => {
  it('renders static sidebar when no provider (sidebar null)', () => {
    render(
      <Sidebar className="static-sb">
        <span>static-child</span>
      </Sidebar>
    );
    expect(screen.getByText('static-child')).toBeInTheDocument();
  });

  it('renders collapsible="none" branch', () => {
    render(
      <SidebarProvider>
        <Sidebar collapsible="none" className="none-sb">
          <span>none-child</span>
        </Sidebar>
      </SidebarProvider>
    );
    expect(screen.getByText('none-child')).toBeInTheDocument();
  });

  it('renders desktop variant with data attributes (collapsed offcanvas)', () => {
    const { container } = render(
      <SidebarProvider defaultOpen={false}>
        <Sidebar side="right" variant="floating" collapsible="icon">
          <span>desktop-child</span>
        </Sidebar>
      </SidebarProvider>
    );
    const peer = container.querySelector('[data-side="right"]');
    expect(peer).toBeInTheDocument();
    expect(peer).toHaveAttribute('data-variant', 'floating');
    expect(peer).toHaveAttribute('data-state', 'collapsed');
    expect(screen.getByText('desktop-child')).toBeInTheDocument();
  });

  it('renders desktop default variant (non-floating branch)', () => {
    const { container } = render(
      <SidebarProvider>
        <Sidebar side="left" variant="sidebar" collapsible="offcanvas">
          <span>def-desktop</span>
        </Sidebar>
      </SidebarProvider>
    );
    const peer = container.querySelector('[data-side="left"]');
    expect(peer).toHaveAttribute('data-state', 'expanded');
    // expanded => data-collapsible should be empty
    expect(peer).toHaveAttribute('data-collapsible', '');
    expect(screen.getByText('def-desktop')).toBeInTheDocument();
  });

  it('renders inset variant desktop branch', () => {
    const { container } = render(
      <SidebarProvider>
        <Sidebar variant="inset">
          <span>inset-child</span>
        </Sidebar>
      </SidebarProvider>
    );
    expect(container.querySelector('[data-variant="inset"]')).toBeInTheDocument();
  });

  it('renders mobile Sheet branch when isMobile is true', () => {
    mockIsMobile = true;
    render(
      <SidebarProvider>
        <Sidebar>
          <span>mobile-child</span>
        </Sidebar>
      </SidebarProvider>
    );
    // Sheet is closed by default (openMobile=false), so trigger via context.
    // Render is enough to execute the branch; assert toggling opens it.
    function Toggler() {
      const ctx = useSidebar();
      return <button onClick={() => ctx.setOpenMobile(true)}>open-m</button>;
    }
    render(
      <SidebarProvider>
        <Sidebar>
          <span>mobile-child-2</span>
        </Sidebar>
        <Toggler />
      </SidebarProvider>
    );
    fireEvent.click(screen.getByText('open-m'));
    expect(screen.getByText('Sidebar')).toBeInTheDocument();
    expect(screen.getByText('Displays the mobile sidebar.')).toBeInTheDocument();
    expect(screen.getByText('mobile-child-2')).toBeInTheDocument();
  });
});

describe('SidebarTrigger', () => {
  it('calls onClick and toggleSidebar on click', () => {
    const onClick = vi.fn();
    function State() {
      const ctx = useSidebar();
      return <span data-testid="trg-state">{ctx?.state}</span>;
    }
    render(
      <SidebarProvider>
        <SidebarTrigger onClick={onClick} />
        <State />
      </SidebarProvider>
    );
    expect(screen.getByTestId('trg-state')).toHaveTextContent('expanded');
    fireEvent.click(screen.getByText('Toggle Sidebar'));
    expect(onClick).toHaveBeenCalled();
    expect(screen.getByTestId('trg-state')).toHaveTextContent('collapsed');
  });

  it('renders without provider (toggleSidebar undefined) safely', () => {
    render(<SidebarTrigger />);
    expect(screen.getByText('Toggle Sidebar')).toBeInTheDocument();
    // clicking without provider: toggleSidebar is undefined -> calling it throws.
    // Verify presence only; do not click to avoid undefined invocation.
  });
});

describe('Layout and menu sub-components', () => {
  it('renders SidebarRail', () => {
    render(<SidebarRail className="rail" data-testid="rail" />);
    const rail = screen.getByTestId('rail');
    expect(rail).toHaveAttribute('data-sidebar', 'rail');
    expect(rail).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders SidebarInset (main)', () => {
    render(<SidebarInset data-testid="inset">inset</SidebarInset>);
    expect(screen.getByTestId('inset').tagName).toBe('MAIN');
  });

  it('renders SidebarInput', () => {
    render(<SidebarInput data-testid="input" placeholder="search" />);
    const input = screen.getByTestId('input');
    expect(input).toHaveAttribute('data-sidebar', 'input');
  });

  it('renders SidebarHeader/Footer/Separator/Content', () => {
    render(
      <div>
        <SidebarHeader data-testid="header">h</SidebarHeader>
        <SidebarFooter data-testid="footer">f</SidebarFooter>
        <SidebarSeparator data-testid="sep" />
        <SidebarContent data-testid="content">c</SidebarContent>
      </div>
    );
    expect(screen.getByTestId('header')).toHaveAttribute('data-sidebar', 'header');
    expect(screen.getByTestId('footer')).toHaveAttribute('data-sidebar', 'footer');
    expect(screen.getByTestId('sep')).toHaveAttribute('data-sidebar', 'separator');
    expect(screen.getByTestId('content')).toHaveAttribute('data-sidebar', 'content');
  });

  it('renders SidebarGroup and friends with default (non-asChild) elements', () => {
    render(
      <SidebarGroup data-testid="group">
        <SidebarGroupLabel data-testid="label">Label</SidebarGroupLabel>
        <SidebarGroupAction data-testid="action">A</SidebarGroupAction>
        <SidebarGroupContent data-testid="gcontent">content</SidebarGroupContent>
      </SidebarGroup>
    );
    expect(screen.getByTestId('group')).toHaveAttribute('data-sidebar', 'group');
    expect(screen.getByTestId('label').tagName).toBe('DIV');
    expect(screen.getByTestId('action').tagName).toBe('BUTTON');
    expect(screen.getByTestId('gcontent')).toHaveAttribute('data-sidebar', 'group-content');
  });

  it('renders SidebarGroupLabel/Action with asChild (Slot) branch', () => {
    render(
      <div>
        <SidebarGroupLabel asChild>
          <h2 data-testid="aslabel">AsLabel</h2>
        </SidebarGroupLabel>
        <SidebarGroupAction asChild>
          <a href="#x" data-testid="asaction">
            AsAction
          </a>
        </SidebarGroupAction>
      </div>
    );
    expect(screen.getByTestId('aslabel').tagName).toBe('H2');
    expect(screen.getByTestId('asaction').tagName).toBe('A');
  });

  it('renders SidebarMenu/Item/Badge/Action', () => {
    render(
      <SidebarMenu data-testid="menu">
        <SidebarMenuItem data-testid="item">
          <SidebarMenuBadge data-testid="badge">3</SidebarMenuBadge>
          <SidebarMenuAction data-testid="m-action">act</SidebarMenuAction>
          <SidebarMenuAction data-testid="m-action-hover" showOnHover>
            hover
          </SidebarMenuAction>
        </SidebarMenuItem>
      </SidebarMenu>
    );
    expect(screen.getByTestId('menu').tagName).toBe('UL');
    expect(screen.getByTestId('item').tagName).toBe('LI');
    expect(screen.getByTestId('badge')).toHaveAttribute('data-sidebar', 'menu-badge');
    expect(screen.getByTestId('m-action').tagName).toBe('BUTTON');
    expect(screen.getByTestId('m-action-hover')).toBeInTheDocument();
  });

  it('renders SidebarMenuAction with asChild (Slot)', () => {
    render(
      <SidebarMenuAction asChild>
        <a href="#a" data-testid="m-action-as">
          link
        </a>
      </SidebarMenuAction>
    );
    expect(screen.getByTestId('m-action-as').tagName).toBe('A');
  });

  it('renders SidebarMenuSkeleton with and without icon', () => {
    const { rerender } = render(<SidebarMenuSkeleton data-testid="sk" />);
    const sk = screen.getByTestId('sk');
    expect(sk).toHaveAttribute('data-sidebar', 'menu-skeleton');
    expect(sk.querySelector('[data-sidebar="menu-skeleton-icon"]')).toBeNull();

    rerender(<SidebarMenuSkeleton data-testid="sk2" showIcon />);
    const sk2 = screen.getByTestId('sk2');
    expect(sk2.querySelector('[data-sidebar="menu-skeleton-icon"]')).not.toBeNull();
  });

  it('renders SidebarMenuSub/SubItem/SubButton (default <a>)', () => {
    render(
      <SidebarMenuSub data-testid="sub">
        <SidebarMenuSubItem data-testid="subitem">
          <SidebarMenuSubButton data-testid="subbtn" size="sm" isActive>
            sub
          </SidebarMenuSubButton>
        </SidebarMenuSubItem>
      </SidebarMenuSub>
    );
    expect(screen.getByTestId('sub').tagName).toBe('UL');
    expect(screen.getByTestId('subitem').tagName).toBe('LI');
    const btn = screen.getByTestId('subbtn');
    expect(btn.tagName).toBe('A');
    expect(btn).toHaveAttribute('data-size', 'sm');
    expect(btn).toHaveAttribute('data-active', 'true');
  });

  it('renders SidebarMenuSubButton with md size and asChild', () => {
    render(
      <SidebarMenuSubButton asChild size="md" data-testid="subbtn-as">
        <button type="button">btn-sub</button>
      </SidebarMenuSubButton>
    );
    const el = screen.getByTestId('subbtn-as');
    expect(el.tagName).toBe('BUTTON');
    expect(el).toHaveAttribute('data-size', 'md');
  });
});

describe('SidebarMenuButton', () => {
  it('renders plain button without tooltip', () => {
    render(
      <SidebarProvider>
        <SidebarMenuButton data-testid="mb" isActive variant="outline" size="lg">
          Item
        </SidebarMenuButton>
      </SidebarProvider>
    );
    const mb = screen.getByTestId('mb');
    expect(mb).toHaveAttribute('data-sidebar', 'menu-button');
    expect(mb).toHaveAttribute('data-active', 'true');
    expect(mb).toHaveAttribute('data-size', 'lg');
  });

  it('renders asChild button branch', () => {
    render(
      <SidebarProvider>
        <SidebarMenuButton asChild data-testid="mb-as">
          <a href="#z">linkbtn</a>
        </SidebarMenuButton>
      </SidebarProvider>
    );
    expect(screen.getByTestId('mb-as').tagName).toBe('A');
  });

  it('renders with string tooltip wrapped in Tooltip', () => {
    render(
      <SidebarProvider>
        <SidebarMenuButton tooltip="Hello tip" data-testid="mb-tip">
          Tipped
        </SidebarMenuButton>
      </SidebarProvider>
    );
    expect(screen.getByTestId('mb-tip')).toBeInTheDocument();
  });

  it('renders with object tooltip', () => {
    render(
      <SidebarProvider defaultOpen={false}>
        <SidebarMenuButton
          tooltip={{ children: 'Obj tip' }}
          data-testid="mb-tip-obj"
        >
          Tipped Obj
        </SidebarMenuButton>
      </SidebarProvider>
    );
    expect(screen.getByTestId('mb-tip-obj')).toBeInTheDocument();
  });

  it('renders without provider (sidebar null) safely', () => {
    // No tooltip here: Tooltip requires TooltipProvider which only the
    // SidebarProvider supplies. This still exercises the null-sidebar path
    // (state/isMobile via optional chaining).
    render(
      <SidebarMenuButton data-testid="mb-np">NoProvider</SidebarMenuButton>
    );
    expect(screen.getByTestId('mb-np')).toBeInTheDocument();
  });
});
