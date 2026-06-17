import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';

// --- i18n ---
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => opts?.defaultValue || opts?.name || key,
  }),
}));

// --- auth ---
let mockAuthUser = { id: 'user-1' };
vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mockAuthUser,
}));

// --- lucide icons -> simple stubs (explicit named exports used by Header) ---
vi.mock('lucide-react', () => {
  const mk = (name) => (props) => <span data-icon={name} {...props} />;
  return {
    ChevronDown: mk('ChevronDown'),
    Globe: mk('Globe'),
    Loader2: mk('Loader2'),
    Maximize2: mk('Maximize2'),
    Minimize2: mk('Minimize2'),
    MoreHorizontal: mk('MoreHorizontal'),
    PanelRight: mk('PanelRight'),
    PanelRightClose: mk('PanelRightClose'),
    Pencil: mk('Pencil'),
  };
});

// --- UI primitives ---
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open, onOpenChange }) => (
    <div data-testid="popover" data-open={open ? 'true' : 'false'}>
      <button data-testid="popover-onopenchange" onClick={() => onOpenChange?.(true)}>
        open-popover
      </button>
      <button data-testid="popover-onclose" onClick={() => onOpenChange?.(false)}>
        close-popover
      </button>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <div>{children}</div>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

// --- ConfirmDialog ---
vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onClose, onConfirm, title, confirmText, loading }) =>
    open ? (
      <div data-testid="confirm-dialog">
        <span data-testid="confirm-title">{title}</span>
        <span data-testid="confirm-loading">{loading ? 'loading' : 'idle'}</span>
        <button data-testid="confirm-confirm" onClick={onConfirm}>
          {confirmText}
        </button>
        <button data-testid="confirm-close-true" onClick={() => onClose?.(true)}>
          close-true
        </button>
        <button data-testid="confirm-close-false" onClick={() => onClose?.(false)}>
          close-false
        </button>
      </div>
    ) : null,
}));

// --- Child components ---
let saveSplitProps = {};
vi.mock('../SaveSplitButton', () => ({
  SaveSplitButton: (props) => {
    saveSplitProps = props;
    return (
      <div data-testid="save-split">
        <span data-testid="save-status">{props.saveStatus}</span>
        <span data-testid="save-allowed">{props.saveAllowed ? 'yes' : 'no'}</span>
        <button data-testid="save-overwrite" onClick={() => props.onSave(false)}>
          save
        </button>
        <button data-testid="save-version" onClick={() => props.onSave(true)}>
          save-version
        </button>
      </div>
    );
  },
}));

let moreOptionsProps = {};
vi.mock('../MoreOptionsMenu', () => ({
  MoreOptionsMenu: (props) => {
    moreOptionsProps = props;
    return (
      <div data-testid="more-options">
        <span data-testid="can-fork">{props.canFork ? 'yes' : 'no'}</span>
        <span data-testid="can-delete">{props.canDelete ? 'yes' : 'no'}</span>
        <button data-testid="opt-fork" onClick={props.onFork}>
          fork
        </button>
        <button data-testid="opt-export" onClick={props.onExport}>
          export
        </button>
        <button data-testid="opt-share" onClick={props.onShare}>
          share
        </button>
        <button data-testid="opt-settings" onClick={props.onSettings}>
          settings
        </button>
        <button data-testid="opt-delete" onClick={props.onDelete}>
          delete
        </button>
      </div>
    );
  },
}));

let versionPanelProps = {};
vi.mock('../VersionHistoryPanel', () => ({
  VersionHistoryPanel: (props) => {
    versionPanelProps = props;
    return (
      <div data-testid="version-panel">
        <button
          data-testid="vp-restore"
          onClick={() => props.onRestoreVersion?.({ id: 'v2' })}
        >
          restore
        </button>
        <button data-testid="vp-close" onClick={props.onClose}>
          close-vp
        </button>
      </div>
    );
  },
}));

let settingsDialogProps = {};
vi.mock('../FlowSettingsDialog', () => ({
  FlowSettingsDialog: (props) => {
    settingsDialogProps = props;
    return props.open ? (
      <div data-testid="settings-dialog">
        <span data-testid="settings-draft">{props.descriptionDraft}</span>
        <button data-testid="settings-save" onClick={props.onSave}>
          save-settings
        </button>
        <button data-testid="settings-close" onClick={props.onClose}>
          close-settings
        </button>
        <button
          data-testid="settings-set-draft"
          onClick={() => props.setDescriptionDraft('  new desc  ')}
        >
          set-draft
        </button>
      </div>
    ) : null;
  },
}));

let forkDialogProps = {};
vi.mock('../ForkFlowDialog', () => ({
  ForkFlowDialog: (props) => {
    forkDialogProps = props;
    return props.open ? (
      <div data-testid="fork-dialog">
        <button
          data-testid="fork-confirm"
          onClick={() => props.onConfirm?.({ name: 'Copy' })}
        >
          fork-confirm
        </button>
        <button data-testid="fork-close" onClick={() => props.onOpenChange?.(false)}>
          fork-close
        </button>
      </div>
    ) : null;
  },
}));

let publishDialogsProps = {};
vi.mock('../PublishDialogs', () => ({
  PublishDialogs: (props) => {
    publishDialogsProps = props;
    return (
      <div data-testid="publish-dialogs">
        <span data-testid="publish-open">{props.publishOpen ? 'yes' : 'no'}</span>
        <span data-testid="unpublish-open">{props.unpublishOpen ? 'yes' : 'no'}</span>
        <span data-testid="publish-version-label">{props.versionLabel}</span>
        <button data-testid="publish-trigger-fn" onClick={() => props.onPublishFlow?.()}>
          publish-fn
        </button>
        <button data-testid="unpublish-trigger-fn" onClick={() => props.onUnpublishFlow?.()}>
          unpublish-fn
        </button>
      </div>
    );
  },
}));

import TopBar from '../Header';

const makeFlow = (overrides = {}) => ({
  id: 'flow-1',
  name: 'My Flow',
  description: 'A description',
  status: 'idle',
  version: '1',
  visibility: 'private',
  user_id: 'user-1',
  read_only: false,
  ...overrides,
});

const renderTopBar = (props = {}) => {
  const flow = props.flow ?? makeFlow();
  return render(<TopBar flow={flow} {...props} />);
};

describe('TopBar (Header)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = { id: 'user-1' };
    saveSplitProps = {};
    moreOptionsProps = {};
    versionPanelProps = {};
    settingsDialogProps = {};
    forkDialogProps = {};
    publishDialogsProps = {};
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // --- Loading state ---

  it('renders skeletons when isLoading is true', () => {
    renderTopBar({ isLoading: true });
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('version-panel')).not.toBeInTheDocument();
  });

  // --- Default (view) render ---

  it('renders the status badge and version label in view mode', () => {
    renderTopBar({ pageMode: 'view' });
    expect(screen.getByTestId('version-panel')).toBeInTheDocument();
    expect(screen.getByText('Idle')).toBeInTheDocument();
    // version label normalized to v1
    expect(screen.getByText('· v1')).toBeInTheDocument();
  });

  it('shows draft badge when there are unsaved changes', () => {
    renderTopBar({ pageMode: 'view', hasUnsavedChanges: true });
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });

  it('uses idle badge when flow status is unknown', () => {
    renderTopBar({ flow: makeFlow({ status: 'mystery' }), pageMode: 'view' });
    expect(screen.getByText('Idle')).toBeInTheDocument();
  });

  it('shows version loading spinner instead of label when isVersionLoading is true', () => {
    renderTopBar({ pageMode: 'view', isVersionLoading: true });
    expect(screen.queryByText('· v1')).not.toBeInTheDocument();
  });

  it('uses default v0.1 label when version is missing', () => {
    renderTopBar({ flow: makeFlow({ version: undefined }), pageMode: 'view' });
    expect(screen.getByText('· v0.1')).toBeInTheDocument();
  });

  it('keeps version string as-is when it already starts with v', () => {
    renderTopBar({ flow: makeFlow({ version: 'v3.2' }), pageMode: 'view' });
    expect(screen.getByText('· v3.2')).toBeInTheDocument();
  });

  // --- SaveSplitButton (edit mode) ---

  it('renders SaveSplitButton only in edit mode', () => {
    const { rerender } = renderTopBar({ pageMode: 'view' });
    expect(screen.queryByTestId('save-split')).not.toBeInTheDocument();

    rerender(<TopBar flow={makeFlow()} pageMode="edit" hasUnsavedChanges onSaveOverwrite={vi.fn()} />);
    expect(screen.getByTestId('save-split')).toBeInTheDocument();
  });

  it('effectiveSaveAllowed is true with unsaved changes + save handler in edit mode', () => {
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite: vi.fn() });
    expect(screen.getByTestId('save-allowed')).toHaveTextContent('yes');
  });

  it('save is not allowed when there are no unsaved changes', () => {
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: false, onSaveOverwrite: vi.fn() });
    expect(screen.getByTestId('save-allowed')).toHaveTextContent('no');
  });

  // --- handleSave ---

  it('handleSave calls onSaveOverwrite and runs through saved -> idle states', async () => {
    vi.useFakeTimers();
    const onSaveOverwrite = vi.fn().mockResolvedValue(true);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite });

    await act(async () => {
      fireEvent.click(screen.getByTestId('save-overwrite'));
    });
    expect(onSaveOverwrite).toHaveBeenCalled();
    expect(screen.getByTestId('save-status')).toHaveTextContent('saved');

    await act(async () => {
      vi.advanceTimersByTime(1600);
    });
    expect(screen.getByTestId('save-status')).toHaveTextContent('idle');
  });

  it('handleSave with asNewVersion=true uses onCommitNewVersion', async () => {
    const onCommitNewVersion = vi.fn().mockResolvedValue(true);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onCommitNewVersion });

    await act(async () => {
      fireEvent.click(screen.getByTestId('save-version'));
    });
    expect(onCommitNewVersion).toHaveBeenCalled();
  });

  it('handleSave falls back to onCommitNewVersion when onSaveOverwrite is absent', async () => {
    const onCommitNewVersion = vi.fn().mockResolvedValue(true);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onCommitNewVersion });

    await act(async () => {
      fireEvent.click(screen.getByTestId('save-overwrite'));
    });
    expect(onCommitNewVersion).toHaveBeenCalled();
  });

  it('handleSave handles a false result as a failure and shows toast', async () => {
    vi.useFakeTimers();
    const onSaveOverwrite = vi.fn().mockResolvedValue(false);
    const showToast = vi.fn();
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite, showToast });

    await act(async () => {
      fireEvent.click(screen.getByTestId('save-overwrite'));
    });
    expect(showToast).toHaveBeenCalledWith('Save failed');
    expect(screen.getByTestId('save-status')).toHaveTextContent('error');

    await act(async () => {
      vi.advanceTimersByTime(2200);
    });
    expect(screen.getByTestId('save-status')).toHaveTextContent('idle');
  });

  it('handleSave shows fallback toast message when error has no message', async () => {
    const onSaveOverwrite = vi.fn().mockRejectedValue({});
    const showToast = vi.fn();
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite, showToast });

    await act(async () => {
      fireEvent.click(screen.getByTestId('save-overwrite'));
    });
    expect(showToast).toHaveBeenCalledWith('Failed to save flow. Please try again.');
  });

  it('handleSave is a no-op when save is not allowed', async () => {
    const onSaveOverwrite = vi.fn();
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: false, onSaveOverwrite });

    await act(async () => {
      fireEvent.click(screen.getByTestId('save-overwrite'));
    });
    expect(onSaveOverwrite).not.toHaveBeenCalled();
  });

  // --- Ctrl/Cmd+S keyboard shortcut ---

  it('Ctrl+S triggers save', async () => {
    const onSaveOverwrite = vi.fn().mockResolvedValue(true);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite });

    await act(async () => {
      fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    });
    expect(onSaveOverwrite).toHaveBeenCalled();
  });

  it('Cmd+Shift+S saves as new version', async () => {
    const onCommitNewVersion = vi.fn().mockResolvedValue(true);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onCommitNewVersion });

    await act(async () => {
      fireEvent.keyDown(window, { key: 's', metaKey: true, shiftKey: true });
    });
    expect(onCommitNewVersion).toHaveBeenCalled();
  });

  it('Ctrl+S does nothing when save is not allowed', async () => {
    const onSaveOverwrite = vi.fn();
    renderTopBar({ pageMode: 'view', hasUnsavedChanges: true, onSaveOverwrite });

    await act(async () => {
      fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    });
    expect(onSaveOverwrite).not.toHaveBeenCalled();
  });

  // --- Right panel toggle ---

  it('renders right panel toggle and fires onToggleRightPanel', () => {
    const onToggleRightPanel = vi.fn();
    renderTopBar({
      pageMode: 'view',
      showRightPanelToggle: true,
      rightPanelOpen: false,
      onToggleRightPanel,
    });
    const toggle = screen.getByTestId('flow-builder-panel-toggle');
    fireEvent.click(toggle);
    expect(onToggleRightPanel).toHaveBeenCalled();
    expect(toggle).toHaveAttribute('aria-label', 'Show panel');
  });

  it('right panel toggle shows hide label when open', () => {
    renderTopBar({
      pageMode: 'view',
      showRightPanelToggle: true,
      rightPanelOpen: true,
      onToggleRightPanel: vi.fn(),
    });
    expect(screen.getByTestId('flow-builder-panel-toggle')).toHaveAttribute(
      'aria-label',
      'Hide panel'
    );
  });

  it('does not render right panel toggle when showRightPanelToggle is false', () => {
    renderTopBar({ pageMode: 'view', showRightPanelToggle: false });
    expect(screen.queryByTestId('flow-builder-panel-toggle')).not.toBeInTheDocument();
  });

  // --- Fullscreen ---

  it('toggles CSS fullscreen fallback when requestFullscreen is unavailable', async () => {
    const target = document.createElement('div');
    const fullscreenTargetRef = { current: target };
    renderTopBar({ pageMode: 'view', fullscreenTargetRef });

    const fsButton = screen.getByRole('button', { name: 'Enter fullscreen workspace' });
    await act(async () => {
      fireEvent.click(fsButton);
    });
    expect(target.style.position).toBe('fixed');
    expect(
      screen.getByRole('button', { name: 'Exit fullscreen (same as Esc)' })
    ).toBeInTheDocument();

    // toggling back removes CSS fullscreen
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Exit fullscreen (same as Esc)' }));
    });
    expect(target.style.position).toBe('');
  });

  it('uses native exitFullscreen when document is already fullscreen', async () => {
    const target = document.createElement('div');
    const exitFullscreen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: target,
    });
    document.exitFullscreen = exitFullscreen;
    renderTopBar({ pageMode: 'view', fullscreenTargetRef: { current: target } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen workspace' }));
    });
    expect(exitFullscreen).toHaveBeenCalled();

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: null,
    });
    delete document.exitFullscreen;
  });

  it('uses native requestFullscreen when available', async () => {
    const target = document.createElement('div');
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    target.requestFullscreen = requestFullscreen;
    renderTopBar({ pageMode: 'view', fullscreenTargetRef: { current: target } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen workspace' }));
    });
    expect(requestFullscreen).toHaveBeenCalled();
  });

  it('Escape exits CSS fullscreen', async () => {
    const target = document.createElement('div');
    const fullscreenTargetRef = { current: target };
    renderTopBar({ pageMode: 'view', fullscreenTargetRef });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen workspace' }));
    });
    expect(target.style.position).toBe('fixed');

    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(target.style.position).toBe('');
  });

  it('fullscreenchange event syncs workspace fullscreen state', async () => {
    const target = document.createElement('div');
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: target,
    });
    renderTopBar({ pageMode: 'view', fullscreenTargetRef: { current: target } });

    await act(async () => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(
      screen.getByRole('button', { name: 'Exit fullscreen (same as Esc)' })
    ).toBeInTheDocument();

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: null,
    });
  });

  // --- More options menu ---

  it('export builds a JSON blob and closes the menu', () => {
    const createObjectURL = vi.fn(() => 'blob:url');
    const revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi.fn();
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = origCreate(tag);
      if (tag === 'a') el.click = clickSpy;
      return el;
    });

    renderTopBar({ pageMode: 'view' });
    fireEvent.click(screen.getByTestId('opt-export'));

    expect(createObjectURL).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:url');
    document.createElement.mockRestore();
  });

  it('share option shows the coming soon toast', () => {
    const showToast = vi.fn();
    renderTopBar({ pageMode: 'view', showToast });
    fireEvent.click(screen.getByTestId('opt-share'));
    expect(showToast).toHaveBeenCalledWith(
      'Share is coming soon — contact support for sharing options.'
    );
  });

  it('settings option opens settings dialog with the flow description draft', () => {
    renderTopBar({ flow: makeFlow({ description: 'Hello' }), pageMode: 'view' });
    fireEvent.click(screen.getByTestId('opt-settings'));
    expect(screen.getByTestId('settings-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('settings-draft')).toHaveTextContent('Hello');
  });

  it('settings dialog save trims the draft and forwards to onSaveFlowSettings', () => {
    const onSaveFlowSettings = vi.fn();
    const showToast = vi.fn();
    renderTopBar({ pageMode: 'view', onSaveFlowSettings, showToast });

    fireEvent.click(screen.getByTestId('opt-settings'));
    fireEvent.click(screen.getByTestId('settings-set-draft'));
    fireEvent.click(screen.getByTestId('settings-save'));

    expect(onSaveFlowSettings).toHaveBeenCalledWith({ description: 'new desc' });
    expect(showToast).toHaveBeenCalledWith('Settings saved');
    expect(screen.queryByTestId('settings-dialog')).not.toBeInTheDocument();
  });

  it('settings dialog close button closes the dialog', () => {
    renderTopBar({ pageMode: 'view' });
    fireEvent.click(screen.getByTestId('opt-settings'));
    fireEvent.click(screen.getByTestId('settings-close'));
    expect(screen.queryByTestId('settings-dialog')).not.toBeInTheDocument();
  });

  // --- canFork / fork dialog ---

  it('canFork is true for a flow owned by someone else with onForkFlow', () => {
    mockAuthUser = { id: 'user-1' };
    renderTopBar({
      flow: makeFlow({ user_id: 'other-user' }),
      pageMode: 'view',
      onForkFlow: vi.fn(),
    });
    expect(screen.getByTestId('can-fork')).toHaveTextContent('yes');
  });

  it('canFork is false when current user owns the flow', () => {
    renderTopBar({ flow: makeFlow({ user_id: 'user-1' }), pageMode: 'view', onForkFlow: vi.fn() });
    expect(screen.getByTestId('can-fork')).toHaveTextContent('no');
  });

  it('fork option opens fork dialog and confirm forwards to onForkFlow', () => {
    const onForkFlow = vi.fn();
    renderTopBar({
      flow: makeFlow({ user_id: 'other-user' }),
      pageMode: 'view',
      onForkFlow,
    });
    fireEvent.click(screen.getByTestId('opt-fork'));
    expect(screen.getByTestId('fork-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('fork-confirm'));
    expect(onForkFlow).toHaveBeenCalledWith({ name: 'Copy' });
  });

  // --- canDelete / delete flow ---

  it('canDelete is true when not read-only and onDeleteFlow provided', () => {
    renderTopBar({ pageMode: 'view', onDeleteFlow: vi.fn() });
    expect(screen.getByTestId('can-delete')).toHaveTextContent('yes');
  });

  it('canDelete is false for read-only flow', () => {
    renderTopBar({ flow: makeFlow({ read_only: true }), pageMode: 'view', onDeleteFlow: vi.fn() });
    expect(screen.getByTestId('can-delete')).toHaveTextContent('no');
  });

  it('delete opens confirm dialog and confirm deletes the flow then calls onBack', async () => {
    const onDeleteFlow = vi.fn().mockResolvedValue(undefined);
    const onBack = vi.fn();
    renderTopBar({ pageMode: 'view', onDeleteFlow, onBack });

    fireEvent.click(screen.getByTestId('opt-delete'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-confirm'));
    });
    expect(onDeleteFlow).toHaveBeenCalled();
    expect(onBack).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument()
    );
  });

  it('delete failure keeps dialog open and shows toast', async () => {
    const onDeleteFlow = vi.fn().mockRejectedValue({ message: 'boom' });
    const showToast = vi.fn();
    renderTopBar({ pageMode: 'view', onDeleteFlow, showToast });

    fireEvent.click(screen.getByTestId('opt-delete'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-confirm'));
    });
    expect(showToast).toHaveBeenCalledWith('boom');
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
  });

  it('delete confirm is a no-op when onDeleteFlow is missing', () => {
    // onDeleteFlow absent => canDelete false, but trigger delete via menu still sets confirm
    renderTopBar({ pageMode: 'view' });
    fireEvent.click(screen.getByTestId('opt-delete'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    // confirming without handler does nothing and dialog stays
    fireEvent.click(screen.getByTestId('confirm-confirm'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
  });

  it('delete dialog close handler closes when not pending', () => {
    const onDeleteFlow = vi.fn();
    renderTopBar({ pageMode: 'view', onDeleteFlow });
    fireEvent.click(screen.getByTestId('opt-delete'));
    fireEvent.click(screen.getByTestId('confirm-close-false'));
    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
  });

  // --- Edit / Cancel buttons ---

  it('shows Edit button in view mode for owner and enters edit mode on click', () => {
    const onSetPageMode = vi.fn();
    renderTopBar({ pageMode: 'view', allowEditMode: true, onSetPageMode });
    const editBtn = screen.getByRole('button', { name: /Edit/ });
    fireEvent.click(editBtn);
    expect(onSetPageMode).toHaveBeenCalledWith('edit');
  });

  it('Edit button is disabled when flow is owned by another user', () => {
    mockAuthUser = { id: 'user-1' };
    const onSetPageMode = vi.fn();
    renderTopBar({
      flow: makeFlow({ user_id: 'other-user' }),
      pageMode: 'view',
      allowEditMode: true,
      onSetPageMode,
    });
    const editBtn = screen.getByRole('button', { name: /Edit/ });
    expect(editBtn).toBeDisabled();
    fireEvent.click(editBtn);
    expect(onSetPageMode).not.toHaveBeenCalled();
  });

  it('does not show Edit button when allowEditMode is false', () => {
    renderTopBar({ pageMode: 'view', allowEditMode: false });
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument();
  });

  it('shows Cancel button in edit mode and switches to view when no unsaved changes', () => {
    const onSetPageMode = vi.fn();
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: false, onSetPageMode });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSetPageMode).toHaveBeenCalledWith('view');
  });

  it('Cancel with unsaved changes opens the discard confirm dialog', () => {
    const onSetPageMode = vi.fn();
    const onDiscardChanges = vi.fn();
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSetPageMode, onDiscardChanges });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('confirm-confirm'));
    expect(onDiscardChanges).toHaveBeenCalled();
    expect(onSetPageMode).toHaveBeenCalledWith('view');
  });

  it('discard dialog closes without discarding when close-false is clicked', () => {
    const onDiscardChanges = vi.fn();
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onDiscardChanges });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByTestId('confirm-close-false'));
    expect(onDiscardChanges).not.toHaveBeenCalled();
  });

  // --- Publish / Unpublish buttons ---

  it('shows Publish button for a private flow and opens publish dialog', () => {
    renderTopBar({ flow: makeFlow({ visibility: 'private' }), pageMode: 'view' });
    const publishBtn = screen.getByRole('button', { name: /Publish/ });
    fireEvent.click(publishBtn);
    expect(screen.getByTestId('publish-open')).toHaveTextContent('yes');
  });

  it('shows Published button for a public flow and opens unpublish dialog', () => {
    renderTopBar({ flow: makeFlow({ visibility: 'public' }), pageMode: 'view' });
    const publishedBtn = screen.getByRole('button', { name: /Published/ });
    fireEvent.click(publishedBtn);
    expect(screen.getByTestId('unpublish-open')).toHaveTextContent('yes');
  });

  it('publish/unpublish buttons are hidden for read-only flow', () => {
    renderTopBar({ flow: makeFlow({ read_only: true }), pageMode: 'view' });
    expect(screen.queryByRole('button', { name: /Publish/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Published/ })).not.toBeInTheDocument();
  });

  it('Publish button disabled for non-owner', () => {
    mockAuthUser = { id: 'user-1' };
    renderTopBar({ flow: makeFlow({ user_id: 'other-user' }), pageMode: 'view' });
    expect(screen.getByRole('button', { name: /Publish/ })).toBeDisabled();
  });

  it('hides edit/publish actions while running', () => {
    renderTopBar({ pageMode: 'view', isRunning: true });
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Publish/ })).not.toBeInTheDocument();
  });

  it('forwards publish/unpublish handlers and version label to PublishDialogs', () => {
    const onPublishFlow = vi.fn();
    const onUnpublishFlow = vi.fn();
    renderTopBar({ pageMode: 'view', onPublishFlow, onUnpublishFlow });
    expect(screen.getByTestId('publish-version-label')).toHaveTextContent('v1');
    fireEvent.click(screen.getByTestId('publish-trigger-fn'));
    fireEvent.click(screen.getByTestId('unpublish-trigger-fn'));
    expect(onPublishFlow).toHaveBeenCalled();
    expect(onUnpublishFlow).toHaveBeenCalled();
  });

  // --- Version history panel ---

  it('version history restore forwards version to onRestoreVersion and closes panel', () => {
    const onRestoreVersion = vi.fn();
    renderTopBar({ pageMode: 'view', onRestoreVersion, versionHistory: [{ id: 'v2' }] });
    fireEvent.click(screen.getByTestId('vp-restore'));
    expect(onRestoreVersion).toHaveBeenCalledWith({ id: 'v2' });
    fireEvent.click(screen.getByTestId('vp-close'));
  });

  // --- Owner resolution edge cases ---

  it('treats a flow with no owner as editable by anyone', () => {
    renderTopBar({ flow: makeFlow({ user_id: null }), pageMode: 'view', allowEditMode: true });
    expect(screen.getByRole('button', { name: /Edit/ })).not.toBeDisabled();
  });

  it('resolves user id from user_id field on auth user', () => {
    mockAuthUser = { user_id: 'user-1' };
    renderTopBar({ flow: makeFlow({ user_id: 'user-1' }), pageMode: 'view', allowEditMode: true });
    expect(screen.getByRole('button', { name: /Edit/ })).not.toBeDisabled();
  });

  // --- closeAllPopovers via mouseEnter ---

  it('closeAllPopovers runs on mouseEnter of the fullscreen button', () => {
    renderTopBar({ pageMode: 'view' });
    const fsButton = screen.getByRole('button', { name: 'Enter fullscreen workspace' });
    // Should not throw; exercises setMenuOpen/setSaveMenuOpen/setVersionPanelOpen
    fireEvent.mouseEnter(fsButton);
    expect(fsButton).toBeInTheDocument();
  });

  // --- toggleFullscreen catch branch (native API throws) ---

  it('falls back to CSS fullscreen when native requestFullscreen rejects', async () => {
    const target = document.createElement('div');
    target.requestFullscreen = vi.fn().mockRejectedValue(new Error('denied'));
    renderTopBar({ pageMode: 'view', fullscreenTargetRef: { current: target } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen workspace' }));
    });
    // Native rejected -> CSS fallback applied
    expect(target.style.position).toBe('fixed');
  });
});
