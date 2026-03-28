import { Maximize2, Minimize2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sidebar, SidebarHeader } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FlowNodeDetailsSidebar } from './flow-builder/FlowBuilderPanels';
import { useResolvedPath } from 'react-router-dom';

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
  selectedNode = null,
  currentExecutingNode = null,
  handleUpdateNode,
  ...props
}) {
  const toggleLabel = isExpanded ? collapseAriaLabel : expandAriaLabel;
  const ToggleIcon = isExpanded ? Minimize2 : Maximize2;
const {pathname} = useResolvedPath();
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
      {showHeader && !floatingCloseIcon && (
        <SidebarHeader className="h-16 flex-shrink-0 border-b border-border/60 px-4 lg:border-sidebar-border">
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

      {!showHeader && (selectedNode || pathname ==="/create-flow")? (
        <Tabs
          key={selectedNode?.id || 'no-node'}
          defaultValue={selectedNode ? 'node' : 'chat'}
          className="flex h-full flex-col overflow-hidden"
        >
          <div className="pt-2 flex-shrink-0">
            <TabsList variant="line" className="w-full">
              <TabsTrigger
                value="chat"
                className="flex-1 justify-center rounded-none border-b-2 border-transparent bg-transparent px-0 py-2 text-sm font-medium data-[state=inactive]:text-muted-foreground data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Chat
              </TabsTrigger>
              <TabsTrigger
                value="node"
                className="flex-1 justify-center rounded-none border-b-2 border-transparent bg-transparent px-0 py-2 text-sm font-medium data-[state=inactive]:text-muted-foreground data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Node details
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="chat" className="flex-1 overflow-auto">
            {children}
          </TabsContent>
          <TabsContent value="node" className="flex-1 overflow-auto">
            <FlowNodeDetailsSidebar
              selectedNode={selectedNode}
              currentExecutingNode={currentExecutingNode}
              onClose={onClose}
              onUpdateNode={handleUpdateNode}
            />
          </TabsContent>
        </Tabs>
      ) : (
        <div className="flex-1 overflow-auto">{children}</div>
      )}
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
  selectedNode: PropTypes.object,
  currentExecutingNode: PropTypes.object,
  handleUpdateNode: PropTypes.func,
};
