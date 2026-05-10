import { createSlice } from '@reduxjs/toolkit';

/**
 * flowBuilderSlice
 *
 * Owns UI state shared across FlowBuilder, Header, SidebarRight, PanelDockSelector.
 * Replaces prop-drilling of: pageMode, selectedNode, hasUnsavedChanges,
 * isFlowHydrationLoading, executionStartTime, panelDock, flowMetadata.
 *
 * What stays LOCAL (in FlowBuilder component):
 *   - nodes / edges       → ReactFlow owns them
 *   - reactFlowInstance   → internal ReactFlow ref
 *   - selectedVersion     → complex version-management logic
 *   - executedNodes       → sidebar-specific transient list
 *   - all useRef values   → imperative handles, not renderable state
 */

const initialState = {
  // Which flow is open (null = create page)
  activeFlowId: null,

  // 'view' | 'edit'
  pageMode: 'view',

  // The canvas node the user last clicked
  selectedNode: null,

  // true while the flow JSON is being fetched from the API
  isFlowHydrationLoading: false,

  // true when nodes/edges differ from the last saved baseline
  hasUnsavedChanges: false,

  // Flow display metadata (name shown in Header, used for change detection label)
  flowMetadata: {
    name: '',
    description: '',
  },

  // Timestamp (ms) when the current execution started — drives the Header live timer
  // null = not executing
  executionStartTime: null,

  // 'left' | 'right' | 'top' | 'bottom' | 'float'
  panelDock: 'right',

  // Active tab in the right sidebar: 'node' | 'chat' | 'execute'
  builderSidebarTab: 'node',

  // Fetched execution history rows — set by useFlowExecutionHistory after each fetch
  // Shape: [{ id, label, status, createdAt }]
  executionHistory: [],

  // Serializable snapshot of the current flow for FlowOverview
  // Shape: { id, name, description, version, status, runs, steps, createdAt, lastRun, visibility, success }
  flowOverview: null,

  // Raw API response from getFlowExecutions — stored as-is for components that need unprocessed data
  flowExecutionsRaw: null,
};

const flowBuilderSlice = createSlice({
  name: 'flowBuilder',
  initialState,
  reducers: {
    /** Called when a flow page mounts — sets which flow is active */
    setActiveFlowId(state, action) {
      // Reset transient UI state when switching flows
      if (state.activeFlowId !== action.payload) {
        state.selectedNode = null;
        state.hasUnsavedChanges = false;
        state.executionStartTime = null;
        state.isFlowHydrationLoading = Boolean(action.payload);
      }
      state.activeFlowId = action.payload ?? null;
    },

    /** 'view' | 'edit' */
    setPageMode(state, action) {
      state.pageMode = action.payload;
    },

    /** The node the user clicked on the canvas */
    setSelectedNode(state, action) {
      state.selectedNode = action.payload ?? null;
    },

    /** Toggle hydration loading spinner */
    setIsFlowHydrationLoading(state, action) {
      state.isFlowHydrationLoading = Boolean(action.payload);
    },

    /** Mark flow dirty / clean after save */
    setHasUnsavedChanges(state, action) {
      state.hasUnsavedChanges = Boolean(action.payload);
    },

    /** Update display name / description shown in Header */
    setFlowMetadata(state, action) {
      state.flowMetadata = {
        ...state.flowMetadata,
        ...action.payload,
      };
    },

    /**
     * Call when execution starts — pass Date.now() as payload.
     * Call with null when execution finishes.
     */
    setExecutionStartTime(state, action) {
      state.executionStartTime = action.payload ?? null;
    },

    /** 'left' | 'right' | 'top' | 'bottom' | 'float' */
    setPanelDock(state, action) {
      state.panelDock = action.payload;
    },

    /** 'node' | 'chat' | 'execute' */
    setBuilderSidebarTab(state, action) {
      state.builderSidebarTab = action.payload ?? 'node';
    },

    /** Set execution history rows after a fetch — array of { id, label, status, createdAt } */
    setExecutionHistory(state, action) {
      state.executionHistory = Array.isArray(action.payload) ? action.payload : [];
    },

    /**
     * Serializable snapshot used by FlowOverview.
     * Shape: { id, name, description, version, status, runs, steps,
     *          createdAt, lastRun, visibility, success }
     */
    setFlowOverview(state, action) {
      state.flowOverview = action.payload ?? null;
    },

    /** Raw response payload from getFlowExecutions — for components needing unprocessed execution data */
    setFlowExecutionsRaw(state, action) {
      state.flowExecutionsRaw = action.payload ?? null;
    },

    /** Full reset — called on page unmount */
    resetFlowBuilder() {
      return initialState;
    },
  },
});

export const {
  setActiveFlowId,
  setPageMode,
  setSelectedNode,
  setIsFlowHydrationLoading,
  setHasUnsavedChanges,
  setFlowMetadata,
  setExecutionStartTime,
  setPanelDock,
  setBuilderSidebarTab,
  setExecutionHistory,
  setFlowOverview,
  setFlowExecutionsRaw,
  resetFlowBuilder,
} = flowBuilderSlice.actions;

// ─── Selectors ────────────────────────────────────────────────────────────────
// Always use granular selectors — never select the whole slice object,
// because that would cause a re-render whenever any field changes.

export const selectActiveFlowId = (state) => state.flowBuilder.activeFlowId;
export const selectPageMode = (state) => state.flowBuilder.pageMode;
export const selectSelectedNode = (state) => state.flowBuilder.selectedNode;
export const selectIsFlowHydrationLoading = (state) => state.flowBuilder.isFlowHydrationLoading;
export const selectHasUnsavedChanges = (state) => state.flowBuilder.hasUnsavedChanges;
export const selectFlowMetadata = (state) => state.flowBuilder.flowMetadata;
export const selectFlowMetadataName = (state) => state.flowBuilder.flowMetadata.name;
export const selectExecutionStartTime = (state) => state.flowBuilder.executionStartTime;
export const selectPanelDock = (state) => state.flowBuilder.panelDock;
export const selectBuilderSidebarTab = (state) => state.flowBuilder.builderSidebarTab;
export const selectExecutionHistory = (state) => state.flowBuilder.executionHistory;
export const selectFlowOverview = (state) => state.flowBuilder.flowOverview;
export const selectFlowExecutionsRaw = (state) => state.flowBuilder.flowExecutionsRaw;

export default flowBuilderSlice.reducer;
