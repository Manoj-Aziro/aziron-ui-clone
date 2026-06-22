import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseWorkspaceDrawer from '../PulseWorkspaceDrawer';

// Mock heavy children so the drawer's own logic is what's under test.
vi.mock('@/components/pulse/PulseIDE', () => ({
  PulseIDE: ({ pulseId, workspacePath, label }) => (
    <div data-testid="pulse-ide">
      IDE:{pulseId}:{workspacePath}:{label}
    </div>
  ),
}));

vi.mock('@/components/pulse/PulseChangesDiff', () => ({
  default: ({ sessionId }) => <div data-testid="pulse-changes">CHANGES:{sessionId}</div>,
}));

// Lucide icons -> tiny stubs keyed by name so we don't depend on real SVGs.
vi.mock('lucide-react', () => {
  const make = (name) => (props) => <svg data-icon={name} {...props} />;
  return {
    AlertTriangle: make('AlertTriangle'),
    Code2: make('Code2'),
    ExternalLink: make('ExternalLink'),
    GitBranch: make('GitBranch'),
    GitCompare: make('GitCompare'),
    Loader2: make('Loader2'),
    Maximize2: make('Maximize2'),
    Minimize2: make('Minimize2'),
    PlugZap: make('PlugZap'),
    RefreshCw: make('RefreshCw'),
    X: make('X'),
  };
});

const baseProps = {
  open: true,
  onClose: vi.fn(),
  sessionId: 's-123',
  branch: 'ai/fix-42',
  state: 'paused',
  initialTab: 'changes',
  pulseId: 'p-1',
  workspacePath: '/ws',
  label: 'Repo',
  newTabHref: 'https://example.com/ide',
  onRetry: vi.fn(),
};

const renderDrawer = (overrides = {}) =>
  render(<PulseWorkspaceDrawer {...baseProps} {...overrides} />);

const editorTab = () => screen.getByRole('button', { name: /Editor/i });
const changesTab = () => screen.getByRole('button', { name: /Changes/i });

describe('PulseWorkspaceDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the changes pane by default when open with initialTab=changes', () => {
    renderDrawer();
    expect(screen.getByLabelText('Workspace')).toBeInTheDocument();
    expect(screen.getByTestId('pulse-changes')).toHaveTextContent('CHANGES:s-123');
    expect(screen.queryByTestId('pulse-ide')).not.toBeInTheDocument();
    // Branch badge shown when branch provided.
    expect(screen.getByText('ai/fix-42')).toBeInTheDocument();
  });

  it('does not render any pane when closed', () => {
    renderDrawer({ open: false });
    expect(screen.queryByTestId('pulse-changes')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pulse-ide')).not.toBeInTheDocument();
  });

  it('omits the branch badge when no branch is provided', () => {
    renderDrawer({ branch: undefined });
    expect(screen.queryByText('ai/fix-42')).not.toBeInTheDocument();
  });

  it('switches to the editor tab and opens full-screen, rendering PulseIDE in ready state', () => {
    renderDrawer({ state: 'ready' });
    fireEvent.click(editorTab());
    const ide = screen.getByTestId('pulse-ide');
    expect(ide).toHaveTextContent('IDE:p-1:/ws:Repo');
    expect(screen.queryByTestId('pulse-changes')).not.toBeInTheDocument();
  });

  it('renders the preparing EditorPane state with the branch name', () => {
    renderDrawer({ state: 'preparing' });
    fireEvent.click(editorTab());
    expect(screen.getByText(/Preparing workspace/i)).toBeInTheDocument();
    // The branch name appears both in the header badge and inside the preparing copy.
    expect(screen.getAllByText('ai/fix-42').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Provisioning a code-server pod/i)).toBeInTheDocument();
  });

  it('renders the preparing EditorPane fallback "fix" label when no branch', () => {
    renderDrawer({ state: 'preparing', branch: undefined });
    fireEvent.click(editorTab());
    expect(screen.getByText(/Preparing workspace/i)).toBeInTheDocument();
    expect(screen.getByText(/attaching the/i)).toBeInTheDocument();
    expect(screen.getByText(/fix/)).toBeInTheDocument();
  });

  it('renders the error EditorPane state with Retry and View changes actions', () => {
    const onRetry = vi.fn();
    renderDrawer({ state: 'error', onRetry });
    fireEvent.click(editorTab());
    expect(screen.getByText(/Couldn.t load the editor/i)).toBeInTheDocument();

    const pane = screen.getByText(/Couldn.t load the editor/i).closest('div');
    const retry = within(pane).getByRole('button', { name: /Retry/i });
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);

    // View changes switches the tab back to the changes pane.
    fireEvent.click(within(pane).getByRole('button', { name: /View changes/i }));
    expect(screen.getByTestId('pulse-changes')).toBeInTheDocument();
  });

  it('renders the paused EditorPane (default) state with Reopen editor and View changes', () => {
    const onRetry = vi.fn();
    renderDrawer({ state: 'paused', onRetry });
    fireEvent.click(editorTab());
    expect(screen.getByText(/Workspace paused/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reopen editor/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /View changes/i }));
    expect(screen.getByTestId('pulse-changes')).toBeInTheDocument();
  });

  it('renders the paused state for an unknown/other state value', () => {
    renderDrawer({ state: 'something-else' });
    fireEvent.click(editorTab());
    expect(screen.getByText(/Workspace paused/i)).toBeInTheDocument();
  });

  it('toggles maximize and restore', () => {
    renderDrawer();
    const aside = screen.getByLabelText('Workspace');
    expect(aside.className).toContain('w-[min(64vw,900px)]');

    const maximize = screen.getByTitle('Maximize');
    fireEvent.click(maximize);
    expect(screen.getByLabelText('Workspace').className).toContain('w-screen');

    fireEvent.click(screen.getByTitle('Restore to panel'));
    expect(screen.getByLabelText('Workspace').className).toContain('w-[min(64vw,900px)]');
  });

  it('closes via the close button, the overlay, and the Escape key', () => {
    const onClose = vi.fn();
    const { container } = renderDrawer({ onClose });

    fireEvent.click(screen.getByTitle('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Overlay is the first fixed inset-0 div.
    const overlay = container.querySelector('div.fixed.inset-0');
    fireEvent.click(overlay);
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('ignores non-Escape keys and Escape when closed', () => {
    const onClose = vi.fn();
    const { rerender } = renderDrawer({ onClose });

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();

    rerender(<PulseWorkspaceDrawer {...baseProps} onClose={onClose} open={false} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renders the New tab link with the provided href', () => {
    renderDrawer({ newTabHref: 'https://example.com/ide' });
    const link = screen.getByRole('link', { name: /New tab/i });
    expect(link).toHaveAttribute('href', 'https://example.com/ide');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('omits the New tab link when no href is provided', () => {
    renderDrawer({ newTabHref: undefined });
    expect(screen.queryByRole('link', { name: /New tab/i })).not.toBeInTheDocument();
  });

  it('resets to initialTab when reopened after being closed', () => {
    const { rerender } = render(
      <PulseWorkspaceDrawer {...baseProps} initialTab="editor" state="ready" open />
    );
    // Opened on editor tab.
    expect(screen.getByTestId('pulse-ide')).toBeInTheDocument();

    // Manually switch to changes.
    fireEvent.click(changesTab());
    expect(screen.getByTestId('pulse-changes')).toBeInTheDocument();

    // Close then reopen -> should reset back to the initialTab (editor).
    rerender(
      <PulseWorkspaceDrawer {...baseProps} initialTab="editor" state="ready" open={false} />
    );
    rerender(<PulseWorkspaceDrawer {...baseProps} initialTab="editor" state="ready" open />);
    expect(screen.getByTestId('pulse-ide')).toBeInTheDocument();
  });

  it('defaults state to "paused" when state prop is omitted', () => {
    const { state, ...rest } = baseProps; // eslint-disable-line no-unused-vars
    render(<PulseWorkspaceDrawer {...rest} initialTab="editor" />);
    expect(screen.getByText(/Workspace paused/i)).toBeInTheDocument();
  });
});
