import { useState } from 'react';

import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';

import { SidebarLeft } from '@/components/sidebar-left';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

export default function Layout({ children }) {
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);

  return (
    <SidebarProvider
      className="h-svh overflow-hidden"
      open={leftSidebarOpen}
      onOpenChange={setLeftSidebarOpen}
    >
      <SidebarLeft />

      <SidebarInset className={cn('overflow-hidden')}>
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
          <header className="flex justify-between h-16 items-center border-b px-4">
            <SidebarCollapseToggle />

            <ThemeToggle />
          </header>

          <div className="flex-1 overflow-y-auto">{children}</div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

Layout.propTypes = {
  children: PropTypes.node,
};
