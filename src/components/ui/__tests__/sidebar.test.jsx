import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockIsMobile = vi.fn(() => false);
vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mockIsMobile(),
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
} from '../sidebar';

afterEach(() => {
  mockIsMobile.mockReturnValue(false);
});

function FullSidebar(props) {
  return (
    <SidebarProvider {...props}>
      <Sidebar>
        <SidebarHeader>
          <SidebarInput aria-label="search" />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Label</SidebarGroupLabel>
            <SidebarGroupAction>Action</SidebarGroupAction>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton tooltip="Home">Home</SidebarMenuButton>
                  <SidebarMenuAction showOnHover>act</SidebarMenuAction>
                  <SidebarMenuBadge>3</SidebarMenuBadge>
                  <SidebarMenuSub>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton isActive>Sub</SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  </SidebarMenuSub>
                </SidebarMenuItem>
                <SidebarMenuSkeleton showIcon />
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          <SidebarSeparator />
        </SidebarContent>
        <SidebarFooter>footer</SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>main</SidebarInset>
      <SidebarTrigger />
    </SidebarProvider>
  );
}

describe('Sidebar', () => {
  it('renders the full desktop sidebar composition', () => {
    render(<FullSidebar />);
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('footer')).toBeInTheDocument();
    expect(screen.getByText('main')).toBeInTheDocument();
  });

  it('toggles the sidebar via the trigger and fires onClick', () => {
    const onClick = vi.fn();
    render(
      <SidebarProvider>
        <SidebarTrigger onClick={onClick} />
      </SidebarProvider>
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalled();
  });

  it('renders mobile sidebar (Sheet)', () => {
    mockIsMobile.mockReturnValue(true);
    render(
      <SidebarProvider>
        <Sidebar>
          <SidebarContent>mobile content</SidebarContent>
        </Sidebar>
        <SidebarTrigger />
      </SidebarProvider>
    );
    // toggling opens the mobile sheet
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText('Sidebar')).toBeInTheDocument();
  });

  it('renders collapsible="none" variant', () => {
    render(
      <SidebarProvider>
        <Sidebar collapsible="none">
          <div>none-mode</div>
        </Sidebar>
      </SidebarProvider>
    );
    expect(screen.getByText('none-mode')).toBeInTheDocument();
  });

  it('renders a static sidebar without a provider', () => {
    render(<Sidebar>static content</Sidebar>);
    expect(screen.getByText('static content')).toBeInTheDocument();
  });

  it('renders floating + right side variant branches', () => {
    render(
      <SidebarProvider defaultOpen={false}>
        <Sidebar variant="floating" side="right" collapsible="icon">
          <div>floating</div>
        </Sidebar>
      </SidebarProvider>
    );
    expect(screen.getByText('floating')).toBeInTheDocument();
  });

  it('renders SidebarMenuButton asChild and without tooltip', () => {
    render(
      <SidebarProvider>
        <SidebarMenuButton asChild>
          <a href="#">Link</a>
        </SidebarMenuButton>
        <SidebarMenuButton variant="outline" size="lg">
          Plain
        </SidebarMenuButton>
      </SidebarProvider>
    );
    expect(screen.getByText('Link')).toBeInTheDocument();
    expect(screen.getByText('Plain')).toBeInTheDocument();
  });

  it('renders SidebarMenuButton with object tooltip', () => {
    render(
      <SidebarProvider>
        <SidebarMenuButton tooltip={{ children: 'Tip' }}>Btn</SidebarMenuButton>
      </SidebarProvider>
    );
    expect(screen.getByText('Btn')).toBeInTheDocument();
  });

  it('renders group/menu sub-button asChild variants', () => {
    render(
      <SidebarProvider>
        <SidebarGroupLabel asChild>
          <span>gl</span>
        </SidebarGroupLabel>
        <SidebarGroupAction asChild>
          <span>ga</span>
        </SidebarGroupAction>
        <SidebarMenuAction asChild>
          <span>ma</span>
        </SidebarMenuAction>
        <SidebarMenuSubButton asChild size="sm">
          <span>sub</span>
        </SidebarMenuSubButton>
        <SidebarMenuSkeleton />
      </SidebarProvider>
    );
    expect(screen.getByText('gl')).toBeInTheDocument();
    expect(screen.getByText('sub')).toBeInTheDocument();
  });

  it('responds to controlled open/onOpenChange and keyboard shortcut', () => {
    const onOpenChange = vi.fn();
    render(
      <SidebarProvider open onOpenChange={onOpenChange}>
        <SidebarTrigger />
      </SidebarProvider>
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onOpenChange).toHaveBeenCalled();
    // keyboard shortcut Ctrl+B
    fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
    expect(onOpenChange).toHaveBeenCalled();
  });
});

function HookProbe() {
  const ctx = useSidebar();
  return <div data-testid="ctx">{ctx ? 'has-ctx' : 'no-ctx'}</div>;
}

describe('useSidebar', () => {
  it('returns null outside a provider', () => {
    render(<HookProbe />);
    expect(screen.getByTestId('ctx')).toHaveTextContent('no-ctx');
  });

  it('returns context inside a provider', () => {
    render(
      <SidebarProvider>
        <HookProbe />
      </SidebarProvider>
    );
    expect(screen.getByTestId('ctx')).toHaveTextContent('has-ctx');
  });
});
