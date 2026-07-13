# Flow Feature — Code Structure

> **Branch:** `feat/flow-overview-redux`  
> **Last updated:** May 2026

---

## Overview

The Flow feature lets users create, view, edit, and execute automation flows — directed graphs of nodes (agents, triggers, tools) connected by edges. It covers a full-page builder canvas, a list/overview page, and an execution history dock.

---

## Directory Layout

```
src/
├── pages/
│   ├── Flows.jsx                  # List page — browse all flows
│   ├── FlowCreate.jsx             # Create-new-flow page
│   └── FlowEdit.jsx               # Edit-existing-flow page
│
├── components/flow-builder/
│   ├── comp/                      # UI components
│   ├── hooks/                     # Custom hooks
│   ├── constants.js               # Shared constants (zoom, snap, defaults)
│   ├── utils.js                   # Pure helpers (build, convert, validate)
│   ├── normalizers.js             # API response normalisation
│   ├── node-library.js            # Node type registry
│   └── flow-builder.css           # Canvas-specific styles
│
└── redux/
    └── slices/
        └── flowBuilderSlice.js    # Redux slice for cross-component state
```

---

## Pages

| File                   | Route             | Purpose                                                          |
| ---------------------- | ----------------- | ---------------------------------------------------------------- |
| `pages/Flows.jsx`      | `/flows`          | Lists all flows. Handles open / edit / fork / delete navigation. |
| `pages/FlowCreate.jsx` | `/flows/create`   | Hosts the builder in **create** mode (no `flowId`).              |
| `pages/FlowEdit.jsx`   | `/flows/:id/edit` | Hosts the builder in **view / edit** mode.                       |

### Page ↔ Builder wiring

Each page uses a page-level hook to supply props to `FlowsBuilderView`:

```
FlowCreate.jsx → useFlowCreatePage.js
FlowEdit.jsx   → useFlowEditPage.js
```

Both hooks return: `flowId`, `flowContext`, `pageMode`, `onPageModeChange`, `onSubmit`, `onExecute`, `onHeaderConfigChange`, `builderSidebarTab`, etc.

---

## Components (`comp/`)

### Layout

| Component              | Role                                                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `FlowsBuilderView.jsx` | Top-level layout — `ResizableLayout` with canvas left, `AgentChatSidebar` right. Renders `PanelDockSelector` at bottom of right panel. |
| `FlowsListView.jsx`    | Grid of `FlowCard` components with search + filter bar.                                                                                |
| `FlowOverview.jsx`     | Stats / overview panel shown above the list.                                                                                           |

### Canvas

| Component                | Role                                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `FlowBuilder.jsx`        | **Entry point.** Wraps canvas in `ReactFlowProvider`, composes all hooks (see below). ~300 lines after Step 5 refactor. |
| `FlowNodes.jsx`          | Registers all custom node types and edge types for ReactFlow.                                                           |
| `CustomFlowControls.jsx` | Custom zoom/fit controls positioned on the canvas.                                                                      |
| `AddNodePicker.jsx`      | Modal/popover to select a node type when inserting into an edge or branch.                                              |
| `AddNodeDialog.jsx`      | Full dialog variant of the node picker.                                                                                 |
| `NodePalette.jsx`        | Draggable node type palette in the sidebar.                                                                             |

### Panels & Sidebars

| Component               | Role                                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `FlowBuilderPanels.jsx` | `FlowExecutionSidebar` — slide-in panel showing live node output during execution.                                     |
| `FlowExecutionDock.jsx` | Bottom dock with execution history tabs and log viewer.                                                                |
| `NodeConfigPanel.jsx`   | Right-panel config form for the currently selected node. Wrapped in `React.memo`.                                      |
| `PanelDockSelector.jsx` | Button row (left/right/top/bottom/float) that writes `panelDock` to Redux. **No props — reads/writes Redux directly.** |
| `PanelEmptyState.jsx`   | Placeholder shown in the right panel when no node is selected.                                                         |

### Header

| Component                 | Role                                                                                                                        |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `Header.jsx` (`TopBar`)   | Main toolbar above the canvas. Reads `executionStartTime` from Redux to drive the live timer pill. Wrapped in `React.memo`. |
| `SaveSplitButton.jsx`     | Save / Save as new version split button.                                                                                    |
| `MoreOptionsMenu.jsx`     | Click-triggered context menu (export, settings, delete…).                                                                   |
| `VersionHistoryPanel.jsx` | Floating panel showing all saved versions.                                                                                  |
| `FlowSettingsDialog.jsx`  | Dialog to rename / describe the flow.                                                                                       |
| `ForkFlowDialog.jsx`      | Dialog to fork (copy) a flow.                                                                                               |
| `PublishDialogs.jsx`      | Publish / unpublish confirmation dialogs.                                                                                   |

### Cards & Lists

| Component                                     | Role                                                                                                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FlowCard.jsx`                                | Individual flow card in the list. Ownership-based menu (edit/delete = owner only, fork = non-owner only). Exported as both `FlowCard` and `MemoFlowCard`. |
| `FlowBadges.jsx`                              | `FlowAccessBadge` — public/private visibility chip.                                                                                                       |
| `FlowBuilderHeaderActions.jsx`                | Action buttons rendered by the page header (back, run, etc.).                                                                                             |
| `FlowsSkeleton.jsx` / `FlowStatsSkeleton.jsx` | Skeleton loaders for list and stats sections.                                                                                                             |
| `CreateFlowDropdown.jsx`                      | Dropdown to create a blank or template-based flow.                                                                                                        |
| `AnimCount.jsx`                               | Animated counter for stats.                                                                                                                               |

---

## Hooks (`hooks/`)

### Step 5 — hooks extracted from `FlowBuilder.jsx`

| Hook                    | Responsibility                                                                                                                                                                                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useFlowGraphState`     | Owns **all core graph state**: `nodes`, `edges`, `flowMetadata`, `selectedNode`, `hasUnsavedChanges`, `isFlowHydrationLoading`, `selectedVersion`. Calls `useFlowHydration` and runs the change-detection effect. Returns stable refs (`loadedFlowRawRef`, `baselineFlowStateRef`, etc.). |
| `useFlowCanvasHandlers` | All user-interaction handlers: `handleInit`, `onConnect`, `handleDrop`, `handleDragOver`, `handleDeleteNode`, `handleCopyNode`, `handlePlayNode`, `handleUpdateNode`. Also calls `useFlowNodeInsertion` and forwards its outputs.                                                         |
| `useFlowExecutionStrip` | Derives `runningNodeId`, `runningNodeName`, `nodeDurationLabel`, `totalDurationLabel`. Runs a 1-second interval while a node is executing to keep labels fresh.                                                                                                                           |
| `useFlowReduxSync`      | Pure side-effects. Dual-writes local state into the Redux `flowBuilder` slice so `Header`, `PanelDockSelector`, and future components can use `useSelector` without prop-drilling. Resets the slice on unmount.                                                                           |
| `useFlowSubmit`         | `submitFlow(saveAsNewVersion)` — builds the backend payload, calls `onSubmit` or `createFlow`. Updates baseline snapshot after save, resets unsaved flag, switches back to view mode.                                                                                                     |

### Pre-existing hooks

| Hook                          | Responsibility                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| `useFlowHydration`            | Fetches flow data from the API (or preloaded data) and calls `hydrateFlowData`.            |
| `useFlowVersions`             | Loads available versions, handles version switch.                                          |
| `useFlowExecutionHistory`     | Fetches run history; manages selected execution and conversation.                          |
| `useFlowNodeSync`             | Syncs `flowExecution.currentNode` status onto ReactFlow node data.                         |
| `useFlowExecutionController`  | Triggers / stops flow execution; manages `isExecuting` state.                              |
| `useExecutionAutoCenter`      | Auto-pans the canvas to keep the currently running node in view.                           |
| `useFlowViewportLayout`       | Applies initial `fitView` and wide-flow wrap after hydration.                              |
| `useDecoratedGraph`           | Merges UI decoration data (action buttons, status badges) into nodes and edges for render. |
| `useFlowNodeInsertion`        | Manages the add-node / add-branch modal state and node insertion logic.                    |
| `useFlowHeaderConfig`         | Calls `onHeaderConfigChange` to populate the parent layout's header bar.                   |
| `useFlowCreatePage`           | Page-level hook for `FlowCreate.jsx` — initialises create-mode state.                      |
| `useFlowEditPage`             | Page-level hook for `FlowEdit.jsx` — loads flow, manages page mode from `location.state`.  |
| `useFlowListFilters`          | Search, sort, and filter state for the flow list page.                                     |
| `useFlowBuilderHeaderActions` | Populates `FlowBuilderHeaderActions` (back button, page title).                            |

---

## Redux — `flowBuilderSlice`

**File:** `src/redux/slices/flowBuilderSlice.js`  
**Key:** `state.flowBuilder`

### State shape

```ts
{
  activeFlowId: string | null,      // ID of the open flow (null = create page)
  pageMode: 'view' | 'edit',        // Canvas interaction mode
  selectedNode: object | null,      // Currently selected ReactFlow node
  isFlowHydrationLoading: boolean,  // True while fetching flow from API
  hasUnsavedChanges: boolean,       // True when canvas differs from last save
  flowMetadata: {                   // name / description / version
    name: string,
    description: string,
    version: string,
  },
  executionStartTime: number | null, // Date.now() when execution started
  panelDock: 'right' | 'left' | 'top' | 'bottom' | 'float',
}
```

### Who writes / reads

| Field                    | Written by          | Read by                     |
| ------------------------ | ------------------- | --------------------------- |
| `activeFlowId`           | `useFlowReduxSync`  | —                           |
| `pageMode`               | `useFlowReduxSync`  | —                           |
| `selectedNode`           | `useFlowReduxSync`  | `NodeConfigPanel` (planned) |
| `isFlowHydrationLoading` | `useFlowReduxSync`  | —                           |
| `hasUnsavedChanges`      | `useFlowReduxSync`  | —                           |
| `flowMetadata`           | `useFlowReduxSync`  | —                           |
| `executionStartTime`     | `useFlowReduxSync`  | `Header.jsx` (live timer)   |
| `panelDock`              | `PanelDockSelector` | `FlowsBuilderView` (Step 6) |

---

## Data Flow

```
API
 └─► useFlowHydration
       └─► hydrateFlowData (in useFlowGraphState)
             ├─► setNodes / setEdges / setFlowMetadata
             └─► baselineFlowStateRef (for change detection)

User edits canvas
 └─► onNodesChange / onEdgesChange / setFlowMetadata
       └─► change detection useEffect → setHasUnsavedChanges(true)

User clicks Save
 └─► useFlowSubmit.handleUpdate
       └─► buildBackendFlowPayload → API (onSubmit)
             └─► baselineFlowStateRef updated → setHasUnsavedChanges(false)

Execution starts
 └─► useFlowExecutionController.handleExecuteFlow
       └─► isExecuting = true
             ├─► useFlowReduxSync → dispatch(setExecutionStartTime(Date.now()))
             │     └─► Header.jsx useSelector → starts 1s interval → liveExecutionLabel
             └─► useFlowNodeSync → updates node statuses from flowExecution events
                   └─► useFlowExecutionStrip → runningNodeId + duration labels
```

---

## Code Standards

- **No prop drilling** for cross-cutting state — use Redux (`flowBuilderSlice`) and `useSelector`.
- **Local state** stays in the component/hook that owns it (nodes, edges, execution sidebar open/close).
- **ReactFlow state** (`nodes`, `edges`) stays local — never in Redux (performance).
- `useCallback` / `useMemo` on all functions/values passed to child components.
- `React.memo` on stable leaf components: `TopBar` (Header), `NodeConfigPanel`, `FlowCard`.
- Remove `console.log` before merging to main.
- Hooks follow the naming pattern `useFlow<Domain>` or `useFlow<Action>`.

---

## Testing Checklist (Manual)

After the Redux migration (Steps 1–5):

| Scenario                  | Expected                                              |
| ------------------------- | ----------------------------------------------------- |
| Open existing flow        | Hydration spinner shows → disappears, canvas renders  |
| Click a node              | Node highlighted, right sidebar shows config panel    |
| Switch to Edit mode       | Header shows Save button enabled                      |
| Edit a node field         | Save button becomes active (unsaved badge)            |
| Save                      | Badge resets, auto-switches to View mode              |
| Open Create flow          | Starts in edit mode, Save enabled immediately         |
| Run execution             | Timer pill in header starts counting (`3s`, `1m 4s`…) |
| Stop / complete execution | Timer pill disappears                                 |
| Navigate away and back    | Redux state resets (no stale selectedNode)            |
| Non-owner views a flow    | Only "Fork" shown in flow card menu                   |
| Owner views their flow    | "Edit" and "Delete" shown, no "Fork"                  |
| PanelDockSelector click   | Redux `panelDock` updates (layout change = Step 6)    |
