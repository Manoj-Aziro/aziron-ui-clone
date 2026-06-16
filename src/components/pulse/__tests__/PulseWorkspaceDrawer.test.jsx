import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PulseWorkspaceDrawer from '../PulseWorkspaceDrawer';

// Mock the heavy child panes — we only smoke-test the drawer shell and its branch logic.
vi.mock('@/components/pulse/PulseIDE', () => ({
  PulseIDE: (props) => (
    <div data-testid="pulse-ide" data-pulse={props.pulseId} data-path={props.workspacePath}>
      IDE
    </div>
  ),
}));

vi.mock('@/components/pulse/PulseChangesDiff', () => ({
  default: (props) => <div data-testid="pulse-changes" data-session={props.sessionId} />,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, asChild, ...props }) =>
    asChild ? <span {...props}>{children}</span> : <button {...props}>{children}</button>,
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

describe('PulseWorkspaceDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the changes pane by default when open', () => {
    render(<PulseWorkspaceDrawer open sessionId="s1" branch="ai/fix-1" />);
    expect(screen.getByText('Workspace')).toBeInTheDocument();
    // Branch chip is shown.
    expect(screen.getByText('ai/fix-1')).toBeInTheDocument();
    // Default tab is changes (or forced to changes when editor disabled).
    expect(screen.getByTestId('pulse-changes')).toHaveAttribute('data-session', 's1');
  });

  it('renders nothing in the pane body when closed', () => {
    render(<PulseWorkspaceDrawer open={false} sessionId="s1" />);
    expect(screen.queryByTestId('pulse-changes')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pulse-ide')).not.toBeInTheDocument();
  });

  it('omits the branch chip when no branch is supplied', () => {
    render(<PulseWorkspaceDrawer open sessionId="s1" />);
    // No GitBranch chip text — only the Workspace title is present.
    expect(screen.queryByText('ai/fix-1')).not.toBeInTheDocument();
  });

  it('switches to the editor tab and renders the ready EditorPane (PulseIDE)', () => {
    render(
      <PulseWorkspaceDrawer
        open
        sessionId="s1"
        state="ready"
        pulseId="p1"
        workspacePath="/ws/path/"
        label="my-label"
        initialTab="changes"
      />
    );
    fireEvent.click(screen.getByText('Editor'));
    const ide = screen.getByTestId('pulse-ide');
    expect(ide).toHaveAttribute('data-pulse', 'p1');
    expect(ide).toHaveAttribute('data-path', '/ws/path/');
  });

  it('renders the preparing EditorPane state', () => {
    render(<PulseWorkspaceDrawer open sessionId="s1" state="preparing" branch="feat/x" />);
    fireEvent.click(screen.getByText('Editor'));
    expect(screen.getByText(/Preparing workspace/i)).toBeInTheDocument();
    // Branch name appears in the preparing copy.
    expect(screen.getAllByText('feat/x').length).toBeGreaterThan(0);
  });

  it('renders the preparing EditorPane with the fix fallback when no branch', () => {
    render(<PulseWorkspaceDrawer open sessionId="s1" state="preparing" />);
    fireEvent.click(screen.getByText('Editor'));
    expect(screen.getByText(/Preparing workspace/i)).toBeInTheDocument();
  });

  it('renders the error EditorPane and wires Retry / View changes handlers', () => {
    const onRetry = vi.fn();
    render(
      <PulseWorkspaceDrawer open sessionId="s1" state="error" pulseId="p1" onRetry={onRetry} />
    );
    fireEvent.click(screen.getByText('Editor'));
    expect(screen.getByText(/Couldn't load the editor/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);

    // View changes flips back to the changes pane.
    fireEvent.click(screen.getByText('View changes'));
    expect(screen.getByTestId('pulse-changes')).toBeInTheDocument();
  });

  it('renders the paused (default) EditorPane and wires Reopen / View changes', () => {
    const onRetry = vi.fn();
    render(
      <PulseWorkspaceDrawer open sessionId="s1" state="paused" pulseId="p1" onRetry={onRetry} />
    );
    fireEvent.click(screen.getByText('Editor'));
    expect(screen.getByText(/Workspace paused/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Reopen editor'));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('View changes'));
    expect(screen.getByTestId('pulse-changes')).toBeInTheDocument();
  });

  it('toggles full-screen via the maximize button', () => {
    const { container } = render(<PulseWorkspaceDrawer open sessionId="s1" />);
    const aside = container.querySelector('aside');
    expect(aside.className).toContain('w-[min(64vw,900px)]');
    // The maximize button is the second-to-last icon button in the header.
    const buttons = screen.getAllByRole('button');
    const maxBtn = buttons.find((b) => b.getAttribute('title') === 'Maximize');
    fireEvent.click(maxBtn);
    expect(aside.className).toContain('w-screen');
    // Now it shows the Restore title.
    const restoreBtn = screen
      .getAllByRole('button')
      .find((b) => b.getAttribute('title') === 'Restore to panel');
    expect(restoreBtn).toBeTruthy();
    fireEvent.click(restoreBtn);
    expect(aside.className).toContain('w-[min(64vw,900px)]');
  });

  it('renders the New tab link when newTabHref is provided', () => {
    render(<PulseWorkspaceDrawer open sessionId="s1" newTabHref="https://example.com/ide" />);
    const link = screen.getByText('New tab').closest('a');
    expect(link).toHaveAttribute('href', 'https://example.com/ide');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('invokes onClose when the close button is clicked', () => {
    const onClose = vi.fn();
    render(<PulseWorkspaceDrawer open sessionId="s1" onClose={onClose} />);
    fireEvent.click(screen.getByTitle('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('invokes onClose when the backdrop overlay is clicked', () => {
    const onClose = vi.fn();
    const { container } = render(
      <PulseWorkspaceDrawer open sessionId="s1" onClose={onClose} />
    );
    // The overlay is the first fixed inset-0 div.
    const overlay = container.querySelector('div.fixed.inset-0');
    fireEvent.click(overlay);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape key when open', () => {
    const onClose = vi.fn();
    render(<PulseWorkspaceDrawer open sessionId="s1" onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores Escape when closed', () => {
    const onClose = vi.fn();
    render(<PulseWorkspaceDrawer open={false} sessionId="s1" onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('resets the tab to initialTab when re-opened', () => {
    const { rerender } = render(
      <PulseWorkspaceDrawer open sessionId="s1" state="ready" pulseId="p1" initialTab="editor" />
    );
    // initialTab editor -> IDE shown right away.
    expect(screen.getByTestId('pulse-ide')).toBeInTheDocument();

    // Switch to changes, then close and reopen — should snap back to editor.
    fireEvent.click(screen.getByText('Changes'));
    expect(screen.getByTestId('pulse-changes')).toBeInTheDocument();

    rerender(
      <PulseWorkspaceDrawer
        open={false}
        sessionId="s1"
        state="ready"
        pulseId="p1"
        initialTab="editor"
      />
    );
    rerender(
      <PulseWorkspaceDrawer open sessionId="s1" state="ready" pulseId="p1" initialTab="editor" />
    );
    expect(screen.getByTestId('pulse-ide')).toBeInTheDocument();
  });
});
