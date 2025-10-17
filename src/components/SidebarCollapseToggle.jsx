import { PanelLeftOpen, PanelLeftClose } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';

export function SidebarCollapseToggle() {
    const { state, toggleSidebar } = useSidebar();
    const Icon = state === 'collapsed' ? PanelLeftOpen : PanelLeftClose;
    const label = state === 'collapsed' ? 'Expand sidebar' : 'Collapse sidebar';

    return (
        <Button
            variant="ghost"
            size="icon"
            className="hidden h-9 w-9 rounded-lg border border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground md:inline-flex"
            onClick={toggleSidebar}
            aria-label={label}
        >
            <Icon className="h-4 w-4" />
            <span className="sr-only">{label}</span>
        </Button>
    );
}

export default SidebarCollapseToggle;
