import { useLayoutEffect, useRef, useState } from 'react';
import { X, Maximize2, Minimize2 } from 'lucide-react';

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
  style,
  initialWidth = 416,
  maxWidthRatio = 0.5,
  showExpandToggle = true,
  showCloseButton = true,
  expandAriaLabel = 'Expand panel',
  collapseAriaLabel = 'Collapse panel',
  containerRef,
  ...props
}) {
  const internalRef = useRef(null);
  const sidebarRef = containerRef ?? internalRef;
  const INITIAL_SIDEBAR_WIDTH = initialWidth;
  const [sidebarWidth, setSidebarWidth] = useState(INITIAL_SIDEBAR_WIDTH);
  const [maxSidebarWidth, setMaxSidebarWidth] = useState(INITIAL_SIDEBAR_WIDTH);

  // compute max sidebar width as a ratio of available container space
  useLayoutEffect(() => {
    function updateSidebarMaxWidth() {
      const sidebarEl = sidebarRef.current;
      const containerWidth =
        sidebarEl?.parentElement?.clientWidth ?? document.documentElement.clientWidth;
      const max = Math.max(INITIAL_SIDEBAR_WIDTH, Math.floor(containerWidth * maxWidthRatio));
      setMaxSidebarWidth(max);
      setSidebarWidth((prev) => Math.max(INITIAL_SIDEBAR_WIDTH, Math.min(prev, max)));
    }

    updateSidebarMaxWidth();
    window.addEventListener('resize', updateSidebarMaxWidth);
    return () => window.removeEventListener('resize', updateSidebarMaxWidth);
  }, [INITIAL_SIDEBAR_WIDTH, maxWidthRatio]);

  // horizontal resize handlers for the sidebar width
  const startWidthResize = (clientX) => {
    const sidebarEl = sidebarRef.current;
    if (!sidebarEl) return;

    const onMove = (event) => {
      const x = event.clientX ?? (event.touches && event.touches[0]?.clientX);
      if (typeof x !== 'number') return;
      const rect = sidebarEl.getBoundingClientRect();
      const newWidth = Math.round(rect.right - x);
      const clamped = Math.max(INITIAL_SIDEBAR_WIDTH, Math.min(newWidth, maxSidebarWidth));
      setSidebarWidth(clamped);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
  };

  const handleWidthMouseDown = (event) => {
    event.preventDefault();
    startWidthResize(event.clientX);
  };

  const handleWidthTouchStart = (event) => {
    startWidthResize(event.touches?.[0]?.clientX);
  };

  const toggleLabel = isExpanded ? collapseAriaLabel : expandAriaLabel;
  const ToggleIcon = isExpanded ? Minimize2 : Maximize2;
  const resolvedHeaderContent =
    typeof headerContent === 'function' ? headerContent({ isExpanded }) : headerContent;
  const resolvedHeaderActions =
    typeof headerActions === 'function' ? headerActions({ isExpanded }) : headerActions;
  const renderedChildren =
    typeof children === 'function' ? children({ isExpanded, sidebarRef }) : children;

  const computedStyle = {
    '--sidebar-width': `${sidebarWidth}px`,
    width: isExpanded ? '100%' : undefined,
    ...style,
  };

  return (
    <Sidebar
      ref={sidebarRef}
      collapsible="none"
      className={cn(
        'fixed inset-0 z-40 flex h-full w-full flex-col overflow-hidden bg-background text-sidebar-foreground shadow-lg lg:relative lg:top-0 lg:z-auto lg:border-l lg:bg-sidebar lg:shadow-none',
        className
      )}
      style={computedStyle}
      {...props}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        className="hidden lg:block absolute left-0 top-0 h-full w-2 -ml-1 cursor-col-resize touch-none"
        onMouseDown={handleWidthMouseDown}
        onTouchStart={handleWidthTouchStart}
      />
      <SidebarHeader className="h-16 border-b border-border/60 px-4 lg:border-sidebar-border">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-3">{resolvedHeaderContent}</div>
          <div className="flex items-center gap-2">
            {resolvedHeaderActions}
            {showExpandToggle && typeof onToggleExpand === 'function' ? (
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
            ) : null}
            {showCloseButton && typeof onClose === 'function' ? (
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
            ) : null}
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
