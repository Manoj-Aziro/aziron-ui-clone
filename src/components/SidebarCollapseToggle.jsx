import { PanelLeftOpen, PanelLeftClose } from 'lucide-react';
import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';

export function SidebarCollapseToggle({ customState, onCustomToggle }) {
  // Always call the hook unconditionally at the top level
  // The hook will return null if not within a SidebarProvider context
  const sidebarContext = useSidebar();

  // Use custom props if provided, otherwise fallback to sidebar context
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

SidebarCollapseToggle.propTypes = {
  customState: PropTypes.oneOf(['collapsed', 'expanded']),
  onCustomToggle: PropTypes.func,
};

export default SidebarCollapseToggle;
