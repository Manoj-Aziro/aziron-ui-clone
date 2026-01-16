import { Maximize2, Minimize2, X } from 'lucide-react';
import { useRef } from 'react';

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
  showExpandToggle = true,
  showCloseButton = true,
  expandAriaLabel = 'Expand panel',
  collapseAriaLabel = 'Collapse panel',
  containerRef,
  ...props
}) {
  const internalRef = useRef(null);
  const sidebarRef = containerRef ?? internalRef;

  const toggleLabel = isExpanded ? collapseAriaLabel : expandAriaLabel;
  const ToggleIcon = isExpanded ? Minimize2 : Maximize2;
  const resolvedHeaderContent =
    typeof headerContent === 'function' ? headerContent({ isExpanded }) : headerContent;
  const resolvedHeaderActions =
    typeof headerActions === 'function' ? headerActions({ isExpanded }) : headerActions;
  const renderedChildren =
    typeof children === 'function' ? children({ isExpanded, sidebarRef }) : children;

  return (
    <Sidebar
      ref={sidebarRef}
      collapsible="none"
      className={cn(
        'fixed inset-0 z-40 flex h-full w-full flex-col overflow-hidden bg-background text-sidebar-foreground shadow-lg lg:relative lg:top-0 lg:z-auto lg:border-l lg:bg-sidebar lg:shadow-none',
        className
      )}
      {...props}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        className="hidden lg:block absolute left-0 top-0 h-full w-2 -ml-1 cursor-col-resize touch-none"
      />
      <SidebarHeader className="h-16 border-b border-border/60 px-4 lg:border-sidebar-border">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-3">{resolvedHeaderContent}</div>

          <div className="flex items-center gap-2">
            {resolvedHeaderActions}

            {showExpandToggle && typeof onToggleExpand === 'function' && (
              <Button
                variant="outline"
                size="icon"
                type="button"
                onClick={onToggleExpand}
                aria-label={toggleLabel}
                className="h-8 w-8 hidden lg:inline-flex"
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
                className="gap-2"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </SidebarHeader>

      {renderedChildren}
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
  style: PropTypes.object,
  initialWidth: PropTypes.number,
  maxWidthRatio: PropTypes.number,
  showExpandToggle: PropTypes.bool,
  showCloseButton: PropTypes.bool,
  expandAriaLabel: PropTypes.string,
  collapseAriaLabel: PropTypes.string,
  containerRef: PropTypes.oneOfType([PropTypes.func, PropTypes.shape({ current: PropTypes.any })]),
};
