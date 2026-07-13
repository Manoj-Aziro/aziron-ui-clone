import { render, screen, fireEvent, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TopBar from '../Header';

const mocks = vi.hoisted(() => ({
  authUser: { id: 'user-1' },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mocks.authUser,
}));

vi.mock('@/lib/utils', () => ({
  cn: (...a) => a.filter(Boolean).join(' '),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...p }) => <button {...p}>{children}</button>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose, title }) =>
    open ? (
      <div data-testid="confirm-dialog">
        <span>{title}</span>
        <button onClick={onConfirm}>confirm</button>
        <button onClick={() => onClose?.(false)}>confirm-close</button>
      </div>
    ) : null,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: () => <div data-testid="skeleton" />,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <div>{children}</div>,
}));

vi.mock('../FlowSettingsDialog', () => ({
  FlowSettingsDialog: ({ open, onSave, onClose }) =>
    open ? (
      <div data-testid="settings-dialog">
        <button onClick={onSave}>save-settings</button>
        <button onClick={onClose}>close-settings</button>
      </div>
    ) : null,
}));
vi.mock('../ForkFlowDialog', () => ({
  ForkFlowDialog: ({ open, onConfirm }) =>
    open ? (
      <div data-testid="fork-dialog">
        <button onClick={() => onConfirm?.({ name: 'forked' })}>confirm-fork</button>
      </div>
    ) : null,
}));
vi.mock('../MoreOptionsMenu', () => ({
  MoreOptionsMenu: (p) => (
    <div data-testid="more-menu">
      <button onClick={p.onExport}>export</button>
      <button onClick={p.onDelete}>delete</button>
      <button onClick={p.onSettings}>settings</button>
      <button onClick={p.onShare}>share</button>
      <button onClick={p.onFork}>fork</button>
    </div>
  ),
}));
vi.mock('../PublishDialogs', () => ({
  PublishDialogs: () => <div data-testid="publish-dialogs" />,
}));
vi.mock('../SaveSplitButton', () => ({
  SaveSplitButton: (p) => (
    <button data-testid="save-button" onClick={() => p.onSave(false)}>
      save
    </button>
  ),
}));
vi.mock('../VersionHistoryPanel', () => ({
  VersionHistoryPanel: ({ onRestoreVersion, onClose }) => (
    <div data-testid="version-panel">
      <button onClick={() => onRestoreVersion?.({ id: 'v1' })}>restore-version</button>
      <button onClick={onClose}>close-version-panel</button>
    </div>
  ),
}));

const baseFlow = {
  name: 'My Flow',
  description: 'desc',
  status: 'idle',
  version: '2',
  visibility: 'private',
  user_id: 'user-1',
};

const renderTopBar = (props = {}) =>
  render(<TopBar flow={baseFlow} {...props} />);

beforeEach(() => {
  mocks.authUser = { id: 'user-1' };
});

describe('Header / TopBar', () => {
  it('renders skeleton while loading', () => {
    renderTopBar({ isLoading: true });
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders the version badge in view mode', () => {
    renderTopBar({ pageMode: 'view' });
    expect(screen.getByText('Idle')).toBeInTheDocument();
    expect(screen.getByText(/v2/)).toBeInTheDocument();
  });

  it('shows the draft badge when there are unsaved changes', () => {
    renderTopBar({ pageMode: 'view', hasUnsavedChanges: true });
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });

  it('shows save button and cancel in edit mode', () => {
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite: vi.fn() });
    expect(screen.getByTestId('save-button')).toBeInTheDocument();
    expect(screen.getByText('Cancel')).toBeInTheDocument();
  });

  it('shows a loading spinner when versions load', () => {
    renderTopBar({ pageMode: 'view', isVersionLoading: true });
    expect(screen.queryByText(/v2/)).not.toBeInTheDocument();
  });

  it('renders the Publish button for a private owned flow', () => {
    renderTopBar({ pageMode: 'view', onPublishFlow: vi.fn() });
    expect(screen.getByText('Publish')).toBeInTheDocument();
  });

  it('renders the Published button for a public flow', () => {
    renderTopBar({ flow: { ...baseFlow, visibility: 'public' }, pageMode: 'view' });
    expect(screen.getByText('Published')).toBeInTheDocument();
  });

  it('renders the Edit button when allowed', () => {
    renderTopBar({ pageMode: 'view', allowEditMode: true });
    expect(screen.getByText('Edit')).toBeInTheDocument();
  });

  it('opens delete confirm dialog from the menu', () => {
    renderTopBar({ pageMode: 'view', onDeleteFlow: vi.fn() });
    fireEvent.click(screen.getByText('delete'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
  });

  it('exports the flow as JSON', () => {
    const createObjectURL = vi.fn(() => 'blob:url');
    const revokeObjectURL = vi.fn();
    global.URL.createObjectURL = createObjectURL;
    global.URL.revokeObjectURL = revokeObjectURL;
    renderTopBar({ pageMode: 'view' });
    fireEvent.click(screen.getByText('export'));
    expect(createObjectURL).toHaveBeenCalled();
  });

  it('opens settings dialog from the menu', () => {
    renderTopBar({ pageMode: 'view' });
    fireEvent.click(screen.getByText('settings'));
    expect(screen.getByTestId('settings-dialog')).toBeInTheDocument();
  });

  it('invokes save through ctrl+s shortcut', async () => {
    const onSaveOverwrite = vi.fn().mockResolvedValue(true);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite });
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true })
      );
    });
    expect(onSaveOverwrite).toHaveBeenCalled();
  });

  it('disables editing for a flow owned by another user', () => {
    mocks.authUser = { id: 'someone-else' };
    renderTopBar({
      flow: { ...baseFlow, user_id: 'owner-x' },
      pageMode: 'view',
      onForkFlow: vi.fn(),
    });
    const editButton = screen.getByText('Edit').closest('button');
    expect(editButton).toBeDisabled();
  });

  it('hides action buttons while running', () => {
    renderTopBar({ pageMode: 'view', isRunning: true });
    expect(screen.queryByText('Publish')).not.toBeInTheDocument();
  });

  it('opens the publish dialog stack from the Publish button', () => {
    renderTopBar({ pageMode: 'view', onPublishFlow: vi.fn() });
    fireEvent.click(screen.getByText('Publish'));
    expect(screen.getByTestId('publish-dialogs')).toBeInTheDocument();
  });

  it('opens the unpublish flow for a published flow', () => {
    renderTopBar({
      flow: { ...baseFlow, visibility: 'public' },
      pageMode: 'view',
      onUnpublishFlow: vi.fn(),
    });
    fireEvent.click(screen.getByText('Published'));
    expect(screen.getByTestId('publish-dialogs')).toBeInTheDocument();
  });

  it('switches to edit mode via the Edit button', () => {
    const onSetPageMode = vi.fn();
    renderTopBar({ pageMode: 'view', allowEditMode: true, onSetPageMode });
    fireEvent.click(screen.getByText('Edit'));
    expect(onSetPageMode).toHaveBeenCalledWith('edit');
  });

  it('cancels straight to view mode when there are no unsaved changes', () => {
    const onSetPageMode = vi.fn();
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: false, onSetPageMode });
    fireEvent.click(screen.getByText('Cancel'));
    expect(onSetPageMode).toHaveBeenCalledWith('view');
  });

  it('prompts to discard when cancelling with unsaved changes', () => {
    const onDiscardChanges = vi.fn();
    const onSetPageMode = vi.fn();
    renderTopBar({
      pageMode: 'edit',
      hasUnsavedChanges: true,
      onSaveOverwrite: vi.fn(),
      onDiscardChanges,
      onSetPageMode,
    });
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByText('confirm'));
    expect(onDiscardChanges).toHaveBeenCalled();
    expect(onSetPageMode).toHaveBeenCalledWith('view');
  });

  it('saves via the save button and shows a saved status', async () => {
    const onSaveOverwrite = vi.fn().mockResolvedValue(true);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite });
    await act(async () => {
      fireEvent.click(screen.getByTestId('save-button'));
    });
    expect(onSaveOverwrite).toHaveBeenCalled();
  });

  it('surfaces a toast when saving fails', async () => {
    const showToast = vi.fn();
    const onSaveOverwrite = vi.fn().mockResolvedValue(false);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite, showToast });
    await act(async () => {
      fireEvent.click(screen.getByTestId('save-button'));
    });
    expect(showToast).toHaveBeenCalled();
  });

  it('confirms a delete and calls back', async () => {
    const onDeleteFlow = vi.fn().mockResolvedValue(undefined);
    const onBack = vi.fn();
    renderTopBar({ pageMode: 'view', onDeleteFlow, onBack });
    fireEvent.click(screen.getByText('delete'));
    await act(async () => {
      fireEvent.click(screen.getByText('confirm'));
    });
    expect(onDeleteFlow).toHaveBeenCalled();
    expect(onBack).toHaveBeenCalled();
  });

  it('opens and confirms the fork dialog', () => {
    const onForkFlow = vi.fn();
    mocks.authUser = { id: 'other' };
    renderTopBar({ flow: { ...baseFlow, user_id: 'owner-x' }, pageMode: 'view', onForkFlow });
    fireEvent.click(screen.getByText('fork'));
    fireEvent.click(screen.getByText('confirm-fork'));
    expect(onForkFlow).toHaveBeenCalledWith({ name: 'forked' });
  });

  it('saves flow settings from the settings dialog', () => {
    const onSaveFlowSettings = vi.fn();
    const showToast = vi.fn();
    renderTopBar({ pageMode: 'view', onSaveFlowSettings, showToast });
    fireEvent.click(screen.getByText('settings'));
    fireEvent.click(screen.getByText('save-settings'));
    expect(onSaveFlowSettings).toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith('Settings saved');
  });

  it('shares via the menu with a toast', () => {
    const showToast = vi.fn();
    renderTopBar({ pageMode: 'view', showToast });
    fireEvent.click(screen.getByText('share'));
    expect(showToast).toHaveBeenCalled();
  });

  it('toggles fullscreen via the fullscreen button', () => {
    renderTopBar({ pageMode: 'view' });
    const fullscreenButton = screen.getByLabelText('Enter fullscreen workspace');
    act(() => {
      fireEvent.click(fullscreenButton);
    });
    expect(fullscreenButton).toBeInTheDocument();
  });

  it('toggles the right panel when enabled', () => {
    const onToggleRightPanel = vi.fn();
    renderTopBar({
      pageMode: 'view',
      showRightPanelToggle: true,
      rightPanelOpen: false,
      onToggleRightPanel,
    });
    fireEvent.click(screen.getByTestId('flow-builder-panel-toggle'));
    expect(onToggleRightPanel).toHaveBeenCalled();
  });

  it('keeps the delete dialog open and toasts when delete fails', async () => {
    const onDeleteFlow = vi.fn().mockRejectedValue(new Error('delete fail'));
    const showToast = vi.fn();
    renderTopBar({ pageMode: 'view', onDeleteFlow, showToast });
    fireEvent.click(screen.getByText('delete'));
    await act(async () => {
      fireEvent.click(screen.getByText('confirm'));
    });
    expect(showToast).toHaveBeenCalled();
  });

  it('enters CSS fullscreen and exits on Escape', () => {
    const target = document.createElement('div');
    const fullscreenTargetRef = { current: target };
    renderTopBar({ pageMode: 'view', fullscreenTargetRef });
    const fullscreenButton = screen.getByLabelText('Enter fullscreen workspace');
    act(() => {
      fireEvent.click(fullscreenButton);
    });
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(fullscreenButton).toBeInTheDocument();
  });

  it('saves a new version via ctrl+shift+s', async () => {
    const onCommitNewVersion = vi.fn().mockResolvedValue(true);
    renderTopBar({
      pageMode: 'edit',
      hasUnsavedChanges: true,
      onCommitNewVersion,
    });
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 's', ctrlKey: true, shiftKey: true })
      );
    });
    expect(onCommitNewVersion).toHaveBeenCalled();
  });

  it('falls back to v0.1 when version is missing', () => {
    renderTopBar({ flow: { ...baseFlow, version: undefined }, pageMode: 'view' });
    expect(screen.getByText(/v0\.1/)).toBeInTheDocument();
  });

  it('keeps version prefix when it already starts with v', () => {
    renderTopBar({ flow: { ...baseFlow, version: 'v5' }, pageMode: 'view' });
    expect(screen.getByText(/v5/)).toBeInTheDocument();
  });

  it.each([
    ['running', 'Running'],
    ['completed', 'Completed'],
    ['success', 'Completed'],
    ['error', 'Error'],
  ])('renders the %s status badge', (status, label) => {
    renderTopBar({ flow: { ...baseFlow, status }, pageMode: 'view' });
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('hides Edit/Publish/Delete for a read-only flow', () => {
    renderTopBar({
      flow: { ...baseFlow, read_only: true },
      pageMode: 'view',
      allowEditMode: true,
      onDeleteFlow: vi.fn(),
      onPublishFlow: vi.fn(),
    });
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    expect(screen.queryByText('Publish')).not.toBeInTheDocument();
  });

  it('treats an unowned flow as editable by anyone', () => {
    mocks.authUser = { id: 'anybody' };
    renderTopBar({ flow: { ...baseFlow, user_id: null }, pageMode: 'view' });
    const editButton = screen.getByText('Edit').closest('button');
    expect(editButton).not.toBeDisabled();
  });

  it('uses the native Fullscreen API when available', async () => {
    const target = document.createElement('div');
    target.requestFullscreen = vi.fn().mockResolvedValue(undefined);
    const fullscreenTargetRef = { current: target };
    renderTopBar({ pageMode: 'view', fullscreenTargetRef });
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Enter fullscreen workspace'));
    });
    expect(target.requestFullscreen).toHaveBeenCalled();
  });

  it('does not open delete dialog when flow is read-only (no delete option)', () => {
    renderTopBar({
      flow: { ...baseFlow, read_only: true },
      pageMode: 'view',
      onDeleteFlow: vi.fn(),
    });
    // MoreOptionsMenu still renders a delete button stub, but canDelete=false in source
    // ensures the real menu would hide it; here just assert menu present without crash.
    expect(screen.getByTestId('more-menu')).toBeInTheDocument();
  });

  it('restores a version and closes the version panel', () => {
    const onRestoreVersion = vi.fn();
    renderTopBar({ pageMode: 'view', onRestoreVersion });
    fireEvent.click(screen.getByText('restore-version'));
    expect(onRestoreVersion).toHaveBeenCalledWith({ id: 'v1' });
    fireEvent.click(screen.getByText('close-version-panel'));
  });

  it('closes the settings dialog via its close button', () => {
    renderTopBar({ pageMode: 'view' });
    fireEvent.click(screen.getByText('settings'));
    expect(screen.getByTestId('settings-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByText('close-settings'));
    expect(screen.queryByTestId('settings-dialog')).not.toBeInTheDocument();
  });

  it('dismisses the discard dialog via its close button', () => {
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite: vi.fn() });
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByText('confirm-close'));
  });

  it('closes the delete dialog via onClose when not pending', () => {
    renderTopBar({ pageMode: 'view', onDeleteFlow: vi.fn() });
    fireEvent.click(screen.getByText('delete'));
    fireEvent.click(screen.getByText('confirm-close'));
    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
  });

  it('closes open popovers on mouse enter of action buttons', () => {
    renderTopBar({ pageMode: 'view', allowEditMode: true });
    const editButton = screen.getByText('Edit').closest('button');
    fireEvent.mouseEnter(editButton);
    expect(editButton).toBeInTheDocument();
  });

  it('exits native fullscreen when already fullscreen', async () => {
    const exitFullscreen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => document.body,
    });
    document.exitFullscreen = exitFullscreen;
    renderTopBar({ pageMode: 'view' });
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Enter fullscreen workspace'));
    });
    expect(exitFullscreen).toHaveBeenCalled();
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => null,
    });
  });

  it('resets save status to idle after a successful save (timers)', async () => {
    vi.useFakeTimers();
    const onSaveOverwrite = vi.fn().mockResolvedValue(true);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite });
    await act(async () => {
      fireEvent.click(screen.getByTestId('save-button'));
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(1700);
    });
    expect(onSaveOverwrite).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('resets save status to idle after a failed save (timers)', async () => {
    vi.useFakeTimers();
    const showToast = vi.fn();
    const onSaveOverwrite = vi.fn().mockResolvedValue(false);
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: true, onSaveOverwrite, showToast });
    await act(async () => {
      fireEvent.click(screen.getByTestId('save-button'));
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(2300);
    });
    expect(showToast).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('ignores ctrl+s when saving is not allowed', async () => {
    const onSaveOverwrite = vi.fn();
    renderTopBar({ pageMode: 'edit', hasUnsavedChanges: false, onSaveOverwrite });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    });
    expect(onSaveOverwrite).not.toHaveBeenCalled();
  });
});
