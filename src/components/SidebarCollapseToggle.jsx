import { PanelLeftOpen, PanelLeftClose } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';

export function SidebarCollapseToggle({ customState, onCustomToggle }) {
  // Always call the hook, but we might not use it if custom props are provided
  let sidebarContext;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    sidebarContext = useSidebar();
  } catch {
    // If not in sidebar context, that's okay when using custom props
    sidebarContext = null;
  }

  // Use custom props if provided, otherwise use sidebar context
  const state = customState || sidebarContext?.state || 'expanded';
  const toggleSidebar = onCustomToggle || sidebarContext?.toggleSidebar;

  const Icon = state === 'collapsed' ? PanelLeftOpen : PanelLeftClose;
  const label = state === 'collapsed' ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-9 w-9 rounded-lg border border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
      onClick={toggleSidebar}
      aria-label={label}
    >
      <Icon className="h-4 w-4" />
      <span className="sr-only">{label}</span>
    </Button>
  );
}

export default SidebarCollapseToggle;
