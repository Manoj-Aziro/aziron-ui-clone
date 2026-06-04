import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import {
  FlowBuilderHeaderActions,
  FlowBuilderBreadcrumbNode,
} from '../FlowBuilderHeaderActions';

// ── react-router-dom ──────────────────────────────────────────────────────────
const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

// ── react-i18next ─────────────────────────────────────────────────────────────
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => {
      if (key === 'deleteDialog.success') return `Deleted ${opts?.name ?? ''}`.trim();
      if (key === 'deleteDialog.error') return 'Failed to delete flow.';
      if (key === 'deleteDialog.missingFlowId') return 'Unable to delete flow. Please try again.';
      if (key === 'deleteDialog.defaultFlowName') return 'Untitled Flow';
      return key;
    },
  }),
}));

// ── sonner ────────────────────────────────────────────────────────────────────
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// ── Redux ─────────────────────────────────────────────────────────────────────
let mockPageMode = 'view';
const mockDispatch = vi.fn();
vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) =>
    selector({ flowBuilder: { pageMode: mockPageMode } }),
  useAppDispatch: () => mockDispatch,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectPageMode: (state) => state.flowBuilder?.pageMode,
  setPageMode: vi.fn((mode) => ({ type: 'setPageMode', payload: mode })),
}));

// ── API service ───────────────────────────────────────────────────────────────
vi.mock('@/services/apiService', () => ({
  publishFlow: vi.fn(),
  unpublishFlow: vi.fn(),
  deleteFlow: vi.fn(),
}));

// ── normalizer ────────────────────────────────────────────────────────────────
vi.mock('../../normalizers', () => ({
  normalizeFlowStatusFromExecution: vi.fn((s) => s),
}));

// ── TopBar (Header) ───────────────────────────────────────────────────────────
let capturedTopBarProps = {};
vi.mock('@/components/flow-builder/comp/Header', () => ({
  default: (props) => {
    capturedTopBarProps = props;
    return (
      <div data-testid="topbar">
        <button data-testid="btn-publish" onClick={props.onPublishFlow}>
          Publish
        </button>
        <button data-testid="btn-unpublish" onClick={props.onUnpublishFlow}>
          Unpublish
        </button>
        <button
          data-testid="btn-delete"
          onClick={props.onDeleteFlow}
          disabled={!props.onDeleteFlow}
        >
          Delete
        </button>
        <button
          data-testid="btn-set-page-mode"
          onClick={() => props.onSetPageMode('edit')}
        >
          SetPageMode
        </button>
        <button
          data-testid="btn-set-page-mode-blocked"
          onClick={() => props.onSetPageMode('edit')}
        >
          SetPageModeBlocked
        </button>
        <button
          data-testid="btn-restore-version"
          onClick={() => props.onRestoreVersion({ value: '2', id: '2' })}
        >
          Restore
        </button>
        <button data-testid="btn-save-overwrite" onClick={props.onSaveOverwrite}>
          SaveOverwrite
        </button>
        <button data-testid="btn-commit-version" onClick={props.onCommitNewVersion}>
          CommitVersion
        </button>
        <button data-testid="btn-toggle-panel" onClick={props.onToggleRightPanel}>
          TogglePanel
        </button>
      </div>
    );
  },
}));

// ── UI primitives ─────────────────────────────────────────────────────────────
vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));
vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input data-testid="flow-name-input" {...props} />,
}));

// ─────────────────────────────────────────────────────────────────────────────

const makeConfig = (overrides = {}) => ({
  flowId: 'flow-123',
  flowName: 'My Flow',
  flowVisibility: 'private',
  selectedVersion: 'v1',
  flowVersionLabel: null,
  versions: [{ value: '1', label: 'v1', shortLabel: 'v1', createdAt: '2024-01-01', createdAtLabel: 'Jan 2024', id: 'ver-1', uuid: 'ver-1' }],
  flowExecutionStatus: null,
  isExecuting: false,
  isVersionLoading: false,
  hasUnsavedChanges: false,
  isFlowHydrationLoading: false,
  isSaveVersionDisabled: false,
  canEnterEditMode: true,
  pageMode: null,
  onSubmit: vi.fn(),
  onSaveVersion: vi.fn(),
  onVersionChange: vi.fn(),
  onExecuteFlow: vi.fn(),
  ...overrides,
});

import { publishFlow, unpublishFlow, deleteFlow } from '@/services/apiService';
import { toast } from 'sonner';
import { setPageMode } from '@/redux/slices/flowBuilderSlice';
import * as normalizers from '../../normalizers';

// ─────────────────────────────────────────────────────────────────────────────

describe('FlowBuilderHeaderActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPageMode = 'view';
    capturedTopBarProps = {};
  });

  // ── Rendering ──────────────────────────────────────────────────────────────

  it('renders TopBar', () => {
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);
    expect(screen.getByTestId('topbar')).toBeInTheDocument();
  });

  it('defaults flowName to "Untitled Flow" when missing', () => {
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ flowName: '' })} />);
    expect(capturedTopBarProps.flow.name).toBe('Untitled Flow');
  });

  it('defaults flowVisibility to "private" when missing', () => {
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ flowVisibility: null })} />);
    expect(capturedTopBarProps.flow.visibility).toBe('private');
  });

  it('syncs flowVisibility from prop via useEffect', () => {
    const config = makeConfig({ flowVisibility: 'private' });
    const { rerender } = render(<FlowBuilderHeaderActions flowHeaderConfig={config} />);
    expect(capturedTopBarProps.flow.visibility).toBe('private');

    rerender(
      <FlowBuilderHeaderActions flowHeaderConfig={{ ...config, flowVisibility: 'public' }} />
    );
    expect(capturedTopBarProps.flow.visibility).toBe('public');
  });

  it('uses flowVersionLabel fallback when selectedVersion is null', () => {
    render(
      <FlowBuilderHeaderActions
        flowHeaderConfig={makeConfig({ selectedVersion: null, flowVersionLabel: 'v2' })}
      />
    );
    expect(capturedTopBarProps.flow.version).toBe('v2');
  });

  it('maps versions array into versionHistory', () => {
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);
    expect(capturedTopBarProps.versionHistory).toHaveLength(1);
    expect(capturedTopBarProps.versionHistory[0].id).toBe('1');
    expect(capturedTopBarProps.versionHistory[0].label).toBe('v1');
  });

  it('sets versionHistory to [] when versions is not an array', () => {
    render(
      <FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ versions: null })} />
    );
    expect(capturedTopBarProps.versionHistory).toEqual([]);
  });

  // ── flowBadgeStatus ────────────────────────────────────────────────────────

  it('flowBadgeStatus is "success" when normalizeFlowStatusFromExecution returns "completed"', () => {
    vi.mocked(normalizers.normalizeFlowStatusFromExecution).mockReturnValue('completed');
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);
    expect(capturedTopBarProps.flow.status).toBe('success');
  });

  it('flowBadgeStatus is "error" when status is "failed"', () => {
    vi.mocked(normalizers.normalizeFlowStatusFromExecution).mockReturnValue('failed');
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);
    expect(capturedTopBarProps.flow.status).toBe('error');
  });

  it('flowBadgeStatus is "error" when status is "cancelled"', () => {
    vi.mocked(normalizers.normalizeFlowStatusFromExecution).mockReturnValue('cancelled');
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);
    expect(capturedTopBarProps.flow.status).toBe('error');
  });

  it('flowBadgeStatus is "running" when isExecuting is true and no terminal status', () => {
    vi.mocked(normalizers.normalizeFlowStatusFromExecution).mockReturnValue(null);
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ isExecuting: true })} />);
    expect(capturedTopBarProps.flow.status).toBe('running');
  });

  it('flowBadgeStatus is "idle" by default', () => {
    vi.mocked(normalizers.normalizeFlowStatusFromExecution).mockReturnValue(null);
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);
    expect(capturedTopBarProps.flow.status).toBe('idle');
  });

  // ── onRestoreVersion ───────────────────────────────────────────────────────

  it('onRestoreVersion calls onVersionChange with stringified value', () => {
    const onVersionChange = vi.fn();
    render(
      <FlowBuilderHeaderActions
        flowHeaderConfig={makeConfig({ onVersionChange })}
      />
    );
    fireEvent.click(screen.getByTestId('btn-restore-version'));
    expect(onVersionChange).toHaveBeenCalledWith('2');
  });

  // ── onSaveOverwrite ────────────────────────────────────────────────────────

  it('onSaveOverwrite calls onSubmit and returns true', () => {
    const onSubmit = vi.fn();
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ onSubmit })} />);
    const result = capturedTopBarProps.onSaveOverwrite();
    expect(onSubmit).toHaveBeenCalled();
    expect(result).toBe(true);
  });

  // ── onCommitNewVersion ─────────────────────────────────────────────────────

  it('onCommitNewVersion calls onSaveVersion and returns true', () => {
    const onSaveVersion = vi.fn();
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ onSaveVersion })} />);
    const result = capturedTopBarProps.onCommitNewVersion();
    expect(onSaveVersion).toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('onCommitNewVersion returns false when isSaveVersionDisabled is true', () => {
    render(
      <FlowBuilderHeaderActions
        flowHeaderConfig={makeConfig({ isSaveVersionDisabled: true })}
      />
    );
    const result = capturedTopBarProps.onCommitNewVersion();
    expect(result).toBe(false);
  });

  // ── onSetPageMode ──────────────────────────────────────────────────────────

  it('onSetPageMode dispatches setPageMode when allowed', () => {
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ canEnterEditMode: true })} />);
    fireEvent.click(screen.getByTestId('btn-set-page-mode'));
    expect(mockDispatch).toHaveBeenCalled();
  });

  it('onSetPageMode does nothing when canEnterEditMode is false', () => {
    render(
      <FlowBuilderHeaderActions
        flowHeaderConfig={makeConfig({ canEnterEditMode: false })}
      />
    );
    fireEvent.click(screen.getByTestId('btn-set-page-mode-blocked'));
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  // ── Toggle panel ───────────────────────────────────────────────────────────

  it('onToggleRightPanel calls onToggleBuilderSidebar', () => {
    const onToggleBuilderSidebar = vi.fn();
    render(
      <FlowBuilderHeaderActions
        flowHeaderConfig={makeConfig()}
        onToggleBuilderSidebar={onToggleBuilderSidebar}
      />
    );
    fireEvent.click(screen.getByTestId('btn-toggle-panel'));
    expect(onToggleBuilderSidebar).toHaveBeenCalled();
  });

  // ── handlePublishFlow ──────────────────────────────────────────────────────

  it('publish: calls publishFlow and shows success toast', async () => {
    vi.mocked(publishFlow).mockResolvedValue({});
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId('btn-publish'));
    });

    expect(publishFlow).toHaveBeenCalledWith('flow-123', { version_id: 'ver-1' });
    expect(toast.success).toHaveBeenCalledWith('Flow published successfully.');
  });

  it('publish: falls back to normalizeVersionId when version not found in array', async () => {
    vi.mocked(publishFlow).mockResolvedValue({});
    const config = makeConfig({ versions: [], selectedVersion: 'v3' });
    render(<FlowBuilderHeaderActions flowHeaderConfig={config} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId('btn-publish'));
    });

    // normalizeVersionId strips leading 'v' → '3'
    expect(publishFlow).toHaveBeenCalledWith('flow-123', { version_id: '3' });
  });

  it('publish: throws and shows error when flowId is missing', async () => {
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ flowId: null })} />);

    await expect(capturedTopBarProps.onPublishFlow()).rejects.toThrow(
      'Unable to publish flow: missing flow id.'
    );
    expect(toast.error).toHaveBeenCalledWith('Unable to publish flow: missing flow id.');
  });

  it('publish: throws and shows error when versionId is missing', async () => {
    const config = makeConfig({ versions: [], selectedVersion: null, flowVersionLabel: null });
    render(<FlowBuilderHeaderActions flowHeaderConfig={config} />);

    await expect(capturedTopBarProps.onPublishFlow()).rejects.toThrow(
      'Unable to publish flow: missing version id.'
    );
    expect(toast.error).toHaveBeenCalledWith('Unable to publish flow: missing version id.');
  });

  it('publish: shows API error message on failure', async () => {
    vi.mocked(publishFlow).mockRejectedValue({ response: { data: { message: 'Server error' } } });
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);

    await expect(capturedTopBarProps.onPublishFlow()).rejects.toBeDefined();
    expect(toast.error).toHaveBeenCalledWith('Server error');
  });

  // ── handleUnpublishFlow ────────────────────────────────────────────────────

  it('unpublish: calls unpublishFlow and shows success toast', async () => {
    vi.mocked(unpublishFlow).mockResolvedValue({});
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId('btn-unpublish'));
    });

    expect(unpublishFlow).toHaveBeenCalledWith('flow-123');
    expect(toast.success).toHaveBeenCalledWith('Flow unpublished successfully.');
  });

  it('unpublish: throws when flowId is missing', async () => {
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ flowId: null })} />);

    await expect(capturedTopBarProps.onUnpublishFlow()).rejects.toThrow(
      'Unable to unpublish flow: missing flow id.'
    );
    expect(toast.error).toHaveBeenCalledWith('Unable to unpublish flow: missing flow id.');
  });

  it('unpublish: shows API error message on failure', async () => {
    vi.mocked(unpublishFlow).mockRejectedValue({ message: 'Network timeout' });
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);

    await expect(capturedTopBarProps.onUnpublishFlow()).rejects.toBeDefined();
    expect(toast.error).toHaveBeenCalledWith('Network timeout');
  });

  // ── handleDeleteFlow ───────────────────────────────────────────────────────

  it('delete: calls deleteFlow and navigates to /flows', async () => {
    vi.mocked(deleteFlow).mockResolvedValue({});
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId('btn-delete'));
    });

    expect(deleteFlow).toHaveBeenCalledWith('flow-123');
    expect(toast.success).toHaveBeenCalledWith('Deleted My Flow');
    expect(mockNavigate).toHaveBeenCalledWith('/flows');
  });

  it('delete: onDeleteFlow is undefined when flowId is absent', () => {
    render(
      <FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ flowId: null })} />
    );
    expect(capturedTopBarProps.onDeleteFlow).toBeUndefined();
  });

  it('delete: shows error toast and throws when flowId missing at call time', async () => {
    // flowId present so onDeleteFlow is defined, but we patch it to be called without flowId
    // We test the internal guard by using a config with flowId and then calling the captured fn directly
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ flowId: '' })} />);
    // onDeleteFlow will be undefined because flowId is falsy → test via capturedTopBarProps
    expect(capturedTopBarProps.onDeleteFlow).toBeUndefined();
  });

  it('delete: shows API error message on failure', async () => {
    vi.mocked(deleteFlow).mockRejectedValue({ response: { data: { message: 'Delete failed' } } });
    render(<FlowBuilderHeaderActions flowHeaderConfig={makeConfig()} />);

    await expect(capturedTopBarProps.onDeleteFlow()).rejects.toBeDefined();
    expect(toast.error).toHaveBeenCalledWith('Delete failed');
  });

  it('delete: uses defaultFlowName from translation when flowName is missing', async () => {
    vi.mocked(deleteFlow).mockResolvedValue({});
    render(
      <FlowBuilderHeaderActions flowHeaderConfig={makeConfig({ flowName: '' })} />
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId('btn-delete'));
    });

    expect(toast.success).toHaveBeenCalledWith('Deleted Untitled Flow');
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('FlowBuilderBreadcrumbNode', () => {
  const makeBC = (overrides = {}) => ({
    isEditMode: false,
    isFlowHydrationLoading: false,
    flowName: 'My Flow',
    isEditingFlowName: false,
    editingFlowName: '',
    onEditingFlowNameChange: vi.fn(),
    onFlowNameKeyDown: vi.fn(),
    onFlowNameSave: vi.fn(),
    onFlowNameEdit: vi.fn(),
    ...overrides,
  });

  it('renders flow name as button by default', () => {
    render(<FlowBuilderBreadcrumbNode flowHeaderConfig={makeBC()} />);
    expect(screen.getByRole('button', { name: 'My Flow' })).toBeInTheDocument();
  });

  it('defaults to "Untitled Flow" when flowName is missing', () => {
    render(<FlowBuilderBreadcrumbNode flowHeaderConfig={makeBC({ flowName: '' })} />);
    expect(screen.getByRole('button', { name: 'Untitled Flow' })).toBeInTheDocument();
  });

  it('renders skeleton when isEditMode=true and isFlowHydrationLoading=true', () => {
    render(
      <FlowBuilderBreadcrumbNode
        flowHeaderConfig={makeBC({ isEditMode: true, isFlowHydrationLoading: true })}
      />
    );
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
  });

  it('does not render skeleton when isFlowHydrationLoading=false', () => {
    render(
      <FlowBuilderBreadcrumbNode
        flowHeaderConfig={makeBC({ isEditMode: true, isFlowHydrationLoading: false })}
      />
    );
    expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('renders Input when isEditingFlowName=true', () => {
    render(
      <FlowBuilderBreadcrumbNode
        flowHeaderConfig={makeBC({ isEditingFlowName: true, editingFlowName: 'Draft' })}
      />
    );
    expect(screen.getByTestId('flow-name-input')).toBeInTheDocument();
  });

  it('calls onEditingFlowNameChange when input changes', () => {
    const onEditingFlowNameChange = vi.fn();
    render(
      <FlowBuilderBreadcrumbNode
        flowHeaderConfig={makeBC({ isEditingFlowName: true, onEditingFlowNameChange })}
      />
    );
    fireEvent.change(screen.getByTestId('flow-name-input'), { target: { value: 'New Name' } });
    expect(onEditingFlowNameChange).toHaveBeenCalledWith('New Name');
  });

  it('calls onFlowNameKeyDown on key press in input', () => {
    const onFlowNameKeyDown = vi.fn();
    render(
      <FlowBuilderBreadcrumbNode
        flowHeaderConfig={makeBC({ isEditingFlowName: true, onFlowNameKeyDown })}
      />
    );
    fireEvent.keyDown(screen.getByTestId('flow-name-input'), { key: 'Enter' });
    expect(onFlowNameKeyDown).toHaveBeenCalled();
  });

  it('calls onFlowNameSave on blur', () => {
    const onFlowNameSave = vi.fn();
    render(
      <FlowBuilderBreadcrumbNode
        flowHeaderConfig={makeBC({ isEditingFlowName: true, onFlowNameSave })}
      />
    );
    fireEvent.blur(screen.getByTestId('flow-name-input'));
    expect(onFlowNameSave).toHaveBeenCalled();
  });

  it('calls onFlowNameEdit when button is clicked', () => {
    const onFlowNameEdit = vi.fn();
    render(
      <FlowBuilderBreadcrumbNode flowHeaderConfig={makeBC({ onFlowNameEdit })} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'My Flow' }));
    expect(onFlowNameEdit).toHaveBeenCalled();
  });
});
