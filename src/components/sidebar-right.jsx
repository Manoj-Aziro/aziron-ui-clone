import { Maximize2, Minimize2, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Sidebar, SidebarHeader } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

// Generic right sidebar wrapper that owns width + expand/collapse controls.
export function SidebarRight({
  isExpanded = false,
  onToggleExpand,
  onClose,
  headerContent,
  headerActions,
  children,
  className,
  showHeader = true,
  showExpandToggle = true,
  showCloseButton = true,
  expandAriaLabel = 'Expand panel',
  collapseAriaLabel = 'Collapse panel',
  floatingCloseIcon = false,
  ...props
}) {
  const toggleLabel = isExpanded ? collapseAriaLabel : expandAriaLabel;
  const ToggleIcon = isExpanded ? Minimize2 : Maximize2;

  return (
    <Sidebar
      collapsible="none"
      className={cn(
        'fixed inset-0 z-40 flex h-full w-full flex-col overflow-hidden bg-background text-sidebar-foreground shadow-lg transition-colors duration-200 ease-out motion-reduce:transition-none lg:relative lg:top-0 lg:z-auto lg:border-l lg:shadow-none',
        isExpanded ? 'bg-background' : 'lg:bg-sidebar',
        className
      )}
      {...props}
    >
      {floatingCloseIcon && (
        <>
          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="h-8 w-8 absolute top-2 right-4"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </>
      )}

      {showHeader && !floatingCloseIcon && (
        <SidebarHeader className="h-16 border-b border-border/60 px-4 lg:border-sidebar-border">
          <div className="flex h-full items-center justify-between">
            <div className="flex items-center gap-3">{headerContent}</div>

            <div className="flex items-center gap-2 border-l pl-2">
              {headerActions}

              {showExpandToggle && typeof onToggleExpand === 'function' && (
                <Button
                  variant="outline"
                  size="icon"
                  type="button"
                  onClick={onToggleExpand}
                  aria-label={toggleLabel}
                  className="h-8 w-8 hidden lg:inline-flex border-0 bg-transparent shadow-none hover:bg-background"
                >
                  <ToggleIcon className="h-4 w-4" />
                </Button>
              )}

              {showCloseButton && typeof onClose === 'function' && (
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={onClose}
                  aria-label="Close panel"
                  className="h-8 w-8 hidden lg:inline-flex border-0 bg-transparent shadow-none hover:bg-background"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </SidebarHeader>
      )}

      {!showHeader && !floatingCloseIcon && (
        <div className="flex h-11 items-center justify-end gap-2 border-b border-border/60 px-3 lg:border-sidebar-border">
          {showExpandToggle && typeof onToggleExpand === 'function' && (
            <Button
              variant="outline"
              size="icon"
              type="button"
              onClick={onToggleExpand}
              aria-label={toggleLabel}
              className="hidden h-8 w-8 lg:inline-flex"
            >
              <ToggleIcon className="h-4 w-4" />
            </Button>
          )}

          {showCloseButton && typeof onClose === 'function' && (
            <Button
              variant="outline"
              size="icon"
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      )}

      {children}
    </Sidebar>
  );
}

export default SidebarRight;

SidebarRight.propTypes = {
  isExpanded: PropTypes.bool,
  onToggleExpand: PropTypes.func,
  onClose: PropTypes.func,
  headerContent: PropTypes.oneOfType([PropTypes.node, PropTypes.func]),
  headerActions: PropTypes.oneOfType([PropTypes.node, PropTypes.func]),
  children: PropTypes.oneOfType([PropTypes.node, PropTypes.func]),
  className: PropTypes.string,
  showExpandToggle: PropTypes.bool,
  showCloseButton: PropTypes.bool,
  showHeader: PropTypes.bool,
  expandAriaLabel: PropTypes.string,
  collapseAriaLabel: PropTypes.string,
};
