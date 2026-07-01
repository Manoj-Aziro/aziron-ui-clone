import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Activity, Hammer, ListChecks, Maximize2, Minimize2, Sparkles, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Sidebar, SidebarHeader } from '@/components/ui/sidebar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import {
  setSelectedNode as setSelectedNodeAction,
  selectPanelDock,
} from '@/redux/slices/flowBuilderSlice';
import FlowOverview from './flow-builder/comp/FlowOverview';
import PanelDockSelector from './flow-builder/comp/PanelDockSelector';
import { FlowNodeDetailsSidebar } from './flow-builder/comp/FlowBuilderPanels';
import { FlowVariablesPanel } from './flow-builder/comp/FlowVariablesPanel';

const noop = () => {};

const getPanelDockBorderClass = (panelDock) => {
  if (panelDock === 'left') return 'lg:border-r';
  if (panelDock === 'top') return 'lg:border-b';
  if (panelDock === 'bottom') return 'lg:border-t';
  return 'lg:border-l';
};

const renderSlotContent = (content) => (typeof content === 'function' ? content() : content);

function HeaderActionButton({ children, className, label, onClick, show, size = 'icon' }) {
  if (!show || typeof onClick !== 'function') {
    return null;
  }

  return (
    <Button
      variant="outline"
      size={size}
      type="button"
      onClick={onClick}
      aria-label={label}
      className={className}
    >
      {children}
    </Button>
  );
}

function SidebarRightHeader({
  headerContent,
  headerActions,
  showExpandToggle,
  onToggleExpand,
  toggleLabel,
  ToggleIcon,
  showCloseButton,
  onClose,
}) {
  return (
    <SidebarHeader className="h-16 flex-shrink-0 border-b border-border/60 px-4 lg:border-sidebar-border">
      <div className="flex h-full items-center justify-between">
        <div className="flex items-center gap-3">{renderSlotContent(headerContent)}</div>

        <div className="flex items-center gap-2 border-l pl-2">
          {renderSlotContent(headerActions)}

          <HeaderActionButton
            show={showExpandToggle}
            onClick={onToggleExpand}
            label={toggleLabel}
            className="hidden h-8 w-8 border-0 bg-transparent shadow-none hover:bg-background lg:inline-flex"
          >
            <ToggleIcon className="h-4 w-4" />
          </HeaderActionButton>

          <HeaderActionButton
            show={showCloseButton}
            onClick={onClose}
            label="Close panel"
            size="sm"
            className="h-8 w-8 border-0 bg-transparent shadow-none hover:bg-background"
          >
            <X className="h-4 w-4" />
          </HeaderActionButton>
        </div>
      </div>
    </SidebarHeader>
  );
}

function FloatingCloseButton({ showCloseButton, onClose }) {
  if (!showCloseButton || typeof onClose !== 'function') {
    return null;
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      onClick={onClose}
      aria-label="Close panel"
      className="absolute top-4 right-4 z-50 h-8 w-8 rounded-full border border-border/60 bg-background/80 shadow-sm backdrop-blur-sm hover:bg-background lg:hidden"
    >
      <X className="h-4 w-4" />
    </Button>
  );
}

function NodeTabLabel({ selectedNode }) {
  if (selectedNode) {
    return (
      <>
        <Hammer size={16} />
        <span className="ml-2">Configuration</span>
      </>
    );
  }

  return (
    <>
      <Activity size={16} />
      <span className="ml-2">Overview</span>
    </>
  );
}

function NodeTabPanel({
  currentExecutingNode,
  handleUpdateNode,
  isNodeTabActive,
  onSelectedNodeChange,
  selectedNode,
}) {
  const dispatch = useAppDispatch();

  if (!isNodeTabActive) {
    return null;
  }

  if (!selectedNode) {
    return <FlowOverview />;
  }

  return (
    <div className="min-h-full">
      <FlowNodeDetailsSidebar
        selectedNode={selectedNode}
        currentExecutingNode={currentExecutingNode}
        onClose={() => {
          dispatch(setSelectedNodeAction(null));
          onSelectedNodeChange?.(null);
        }}
        onUpdateNode={handleUpdateNode}
      />
    </div>
  );
}

function ValuesTabPanel({ flowContext, flowVariables, isValuesTabActive }) {
  if (!isValuesTabActive) {
    return null;
  }

  return (
    <FlowVariablesPanel
      variables={flowVariables}
      onVariablesChange={flowContext?.onUpdateFlowVariables || noop}
      onSubmitVariables={flowContext?.onSubmitFlowVariables || null}
    />
  );
}

function SidebarRightTabs({
  resolvedActiveTab,
  handleTabChange,
  selectedNode,
  currentExecutingNode,
  handleUpdateNode,
  hasFlowVariables,
  flowVariables,
  flowContext,
  showExecuteTab,
  executeTabLabel,
  children,
  onSelectedNodeChange,
}) {
  const isNodeTabActive = resolvedActiveTab === 'node';
  const isValuesTabActive = resolvedActiveTab === 'values' && hasFlowVariables;

  return (
    <div className="flex h-full flex-col">
      <Tabs
        value={resolvedActiveTab}
        onValueChange={handleTabChange}
        className="flex-1 flex flex-col overflow-hidden"
      >
        <div className="flex-shrink-0 pt-1 z-[1]">
          <TabsList variant="line" className="w-full">
            <TabsTrigger
              value="node"
              className="flex-1 justify-center rounded-none border-b-2 border-transparent bg-transparent px-0 py-2 text-sm font-medium data-[state=inactive]:text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
            >
              <NodeTabLabel selectedNode={selectedNode} />
            </TabsTrigger>

            {hasFlowVariables && (
              <TabsTrigger
                value="values"
                className="flex-1 justify-center rounded-none border-b-2 border-transparent bg-transparent px-0 py-2 text-sm font-medium data-[state=inactive]:text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
              >
                <ListChecks size={16} />
                <span className="ml-2">Values</span>
              </TabsTrigger>
            )}

            <TabsTrigger
              value="chat"
              className="flex-1 justify-center rounded-none border-b-2 border-transparent bg-transparent px-0 py-2 text-sm font-medium data-[state=inactive]:text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
            >
              <Sparkles size={16} />
              <span className="ml-2">Chat</span>
            </TabsTrigger>

            {showExecuteTab && (
              <TabsTrigger
                value="execute"
                className="flex-1 justify-center rounded-none border-b-4 border-transparent bg-transparent px-0 py-2 text-sm font-medium data-[state=inactive]:text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
              >
                <Activity size={16} />
                <span className="ml-2">{executeTabLabel}</span>
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <div className="flex-1 overflow-auto relative">
          <NodeTabPanel
            currentExecutingNode={currentExecutingNode}
            handleUpdateNode={handleUpdateNode}
            isNodeTabActive={isNodeTabActive}
            onSelectedNodeChange={onSelectedNodeChange}
            selectedNode={selectedNode}
          />
          <ValuesTabPanel
            flowContext={flowContext}
            flowVariables={flowVariables}
            isValuesTabActive={isValuesTabActive}
          />

          <div
            className="h-full"
            style={{
              display: !isNodeTabActive && !isValuesTabActive ? 'block' : 'none',
            }}
          >
            {children}
          </div>
        </div>
      </Tabs>
      <div className="flex-shrink-0">
        <PanelDockSelector />
      </div>
    </div>
  );
}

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

  activeTab,
  onActiveTabChange,

  showExecuteTab = false,
  executeTabLabel = 'Execute',

  // Consumed here so they are not forwarded to the DOM via ...props
  // eslint-disable-next-line no-unused-vars
  chatTabLabel,
  flowContext,
  onSelectedNodeChange,

  ...props
}) {
  const toggleLabel = isExpanded ? collapseAriaLabel : expandAriaLabel;

  const ToggleIcon = isExpanded ? Minimize2 : Maximize2;

  const [internalTab, setInternalTab] = useState(activeTab ?? 'node');
  const panelDock = useAppSelector(selectPanelDock);

  // Sync tab to 'node' when a node is selected
  useEffect(() => {
    if (selectedNode && activeTab === undefined) {
      // Only auto-switch to 'node' tab when a node is selected
      setInternalTab('node');
      onActiveTabChange?.('node');
    }
    // Note: setState in effect is intentional here to sync with external node selection
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNode]);

  const resolvedActiveTab = activeTab ?? internalTab;
  const flowVariables = Array.isArray(flowContext?.flowVariables) ? flowContext.flowVariables : [];
  const hasFlowVariables = flowVariables.length > 0;
  const lgBorderClass = getPanelDockBorderClass(panelDock);
  const shouldRenderTabs = !showHeader || showExecuteTab;
  const handleTabChange = (val) => {
    setInternalTab(val);
    onActiveTabChange?.(val);
  };

  return (
    <Sidebar
      collapsible="none"
      className={cn(
        'fixed inset-0 z-40 flex h-full w-full flex-col overflow-hidden bg-background text-sidebar-foreground shadow-lg transition-colors duration-200 ease-out motion-reduce:transition-none lg:top-0 lg:z-auto lg:shadow-none',
        lgBorderClass,
        isExpanded ? 'bg-background' : 'lg:bg-card',
        panelDock === 'top' ? 'lg:static' : 'lg:relative',
        className
      )}
      {...props}
    >
      {/* Header */}
      {showHeader && !floatingCloseIcon && (
        <SidebarRightHeader
          headerContent={headerContent}
          headerActions={headerActions}
          showExpandToggle={showExpandToggle}
          onToggleExpand={onToggleExpand}
          toggleLabel={toggleLabel}
          ToggleIcon={ToggleIcon}
          showCloseButton={showCloseButton}
          onClose={onClose}
        />
      )}

      {/* Floating mobile close button */}
      {floatingCloseIcon && (
        <FloatingCloseButton showCloseButton={showCloseButton} onClose={onClose} />
      )}

      {/* Content with tabs */}
      {shouldRenderTabs ? (
        <SidebarRightTabs
          resolvedActiveTab={resolvedActiveTab}
          handleTabChange={handleTabChange}
          selectedNode={selectedNode}
          currentExecutingNode={currentExecutingNode}
          handleUpdateNode={handleUpdateNode}
          hasFlowVariables={hasFlowVariables}
          flowVariables={flowVariables}
          flowContext={flowContext}
          showExecuteTab={showExecuteTab}
          executeTabLabel={executeTabLabel}
          onSelectedNodeChange={onSelectedNodeChange}
        >
          {children}
        </SidebarRightTabs>
      ) : (
        <div className="flex-1 overflow-auto">
          {children}
        </div>
      )}
    </Sidebar>
  );
}

export default SidebarRight;

SidebarRightHeader.propTypes = {
  headerContent: PropTypes.oneOfType([PropTypes.node, PropTypes.func]),
  headerActions: PropTypes.oneOfType([PropTypes.node, PropTypes.func]),
  showExpandToggle: PropTypes.bool,
  onToggleExpand: PropTypes.func,
  toggleLabel: PropTypes.string,
  ToggleIcon: PropTypes.elementType,
  showCloseButton: PropTypes.bool,
  onClose: PropTypes.func,
};

HeaderActionButton.propTypes = {
  children: PropTypes.node,
  className: PropTypes.string,
  label: PropTypes.string,
  onClick: PropTypes.func,
  show: PropTypes.bool,
  size: PropTypes.string,
};

FloatingCloseButton.propTypes = {
  showCloseButton: PropTypes.bool,
  onClose: PropTypes.func,
};

NodeTabLabel.propTypes = {
  selectedNode: PropTypes.object,
};

NodeTabPanel.propTypes = {
  currentExecutingNode: PropTypes.object,
  handleUpdateNode: PropTypes.func,
  isNodeTabActive: PropTypes.bool,
  onSelectedNodeChange: PropTypes.func,
  selectedNode: PropTypes.object,
};

ValuesTabPanel.propTypes = {
  flowContext: PropTypes.object,
  flowVariables: PropTypes.array,
  isValuesTabActive: PropTypes.bool,
};

SidebarRightTabs.propTypes = {
  resolvedActiveTab: PropTypes.string,
  handleTabChange: PropTypes.func,
  selectedNode: PropTypes.object,
  currentExecutingNode: PropTypes.object,
  handleUpdateNode: PropTypes.func,
  hasFlowVariables: PropTypes.bool,
  flowVariables: PropTypes.array,
  flowContext: PropTypes.object,
  showExecuteTab: PropTypes.bool,
  executeTabLabel: PropTypes.string,
  children: PropTypes.node,
  onSelectedNodeChange: PropTypes.func,
};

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
  onSelectedNodeChange: PropTypes.func,
  currentExecutingNode: PropTypes.object,

  handleUpdateNode: PropTypes.func,

  activeTab: PropTypes.string,
  onActiveTabChange: PropTypes.func,

  chatTabLabel: PropTypes.string,

  showExecuteTab: PropTypes.bool,
  executeTabLabel: PropTypes.string,

  flowContext: PropTypes.object,

  floatingCloseIcon: PropTypes.bool,
};
