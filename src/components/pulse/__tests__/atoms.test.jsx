import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Activity } from 'lucide-react';

import {
  IconChip,
  StatusPill,
  SeverityChip,
  VerdictBadge,
  AuthorAvatar,
  ItemOwnerAvatar,
  LiveDot,
  Chip,
  PriorityBadge,
  Segmented,
  EmptyState,
  ToolCallCard,
} from '../atoms';

describe('pulse atoms', () => {
  it('IconChip renders the supplied icon', () => {
    const { container } = render(<IconChip icon={Activity} className="bg-primary/10" />);
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('StatusPill renders running spinner and plain statuses', () => {
    const { rerender } = render(<StatusPill value="running" />);
    expect(screen.getByText('running')).toBeInTheDocument();
    expect(document.querySelector('.animate-spin')).toBeTruthy();

    rerender(<StatusPill value="completed" />);
    expect(screen.getByText('completed')).toBeInTheDocument();

    // falsy value falls back to 'new'
    rerender(<StatusPill value="" />);
    expect(screen.getByText('new')).toBeInTheDocument();
  });

  it('SeverityChip renders a label for prioritized items and nothing for unprioritized', () => {
    const { container, rerender } = render(<SeverityChip item={{ labels: ['p0'] }} />);
    expect(screen.getByText('P0')).toBeInTheDocument();

    rerender(<SeverityChip item={{ labels: [] }} />);
    expect(container.textContent).toBe('');
  });

  it('VerdictBadge renders a known verdict, a raw verdict, and nothing when absent', () => {
    const { container, rerender } = render(<VerdictBadge verdict="approve" />);
    expect(screen.getByText('APPROVE')).toBeInTheDocument();

    rerender(<VerdictBadge verdict="needs_work" />);
    expect(screen.getByText('needs work')).toBeInTheDocument();

    rerender(<VerdictBadge verdict={null} />);
    expect(container.textContent).toBe('');
  });

  it('AuthorAvatar renders avatar with handle and shows name when requested', () => {
    const { container, rerender } = render(<AuthorAvatar login="octocat" showName />);
    expect(screen.getByText('octocat')).toBeInTheDocument();

    // free-text name (no avatar url) still renders initials fallback, no name
    rerender(<AuthorAvatar login="Jane, Doe" />);
    expect(container.textContent).not.toBe('');

    // no login renders nothing
    rerender(<AuthorAvatar login="" />);
    expect(container.textContent).toBe('');
  });

  it('ItemOwnerAvatar derives the owner from the item', () => {
    const { container } = render(<ItemOwnerAvatar item={{ assignee: 'alice' }} showName />);
    expect(container.textContent).toContain('alice');
  });

  it('LiveDot renders a live indicator', () => {
    const { container } = render(<LiveDot />);
    expect(container.querySelector('[title="Live"]')).toBeTruthy();
  });

  it('Chip renders with and without an icon', () => {
    const { rerender } = render(<Chip icon={Activity}>runner</Chip>);
    expect(screen.getByText('runner')).toBeInTheDocument();
    expect(document.querySelector('svg')).toBeTruthy();

    rerender(<Chip>branch</Chip>);
    expect(screen.getByText('branch')).toBeInTheDocument();
  });

  it('PriorityBadge renders levels and skips empty/unprioritized', () => {
    const { container, rerender } = render(<PriorityBadge level="P1" />);
    expect(screen.getByText('P1')).toBeInTheDocument();

    rerender(<PriorityBadge level="Px" />);
    expect(screen.getByText('Px')).toBeInTheDocument();

    rerender(<PriorityBadge level="Unprioritized" />);
    expect(container.textContent).toBe('');

    rerender(<PriorityBadge level="" />);
    expect(container.textContent).toBe('');
  });

  it('Segmented renders options, marks the active one, and fires onChange', () => {
    const onChange = vi.fn();
    render(
      <Segmented
        value="a"
        onChange={onChange}
        options={[
          { value: 'a', label: 'Alpha', icon: Activity, count: 3 },
          { value: 'b', label: 'Beta' },
        ]}
      />
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Beta'));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('Segmented tolerates a missing onChange', () => {
    render(<Segmented value="a" options={[{ value: 'a', label: 'Alpha' }]} />);
    fireEvent.click(screen.getByText('Alpha'));
  });

  it('EmptyState renders icon, title, and body or just the bare shell', () => {
    const { container, rerender } = render(
      <EmptyState icon={Activity} title="Nothing here">
        Try adding one.
      </EmptyState>
    );
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Try adding one.')).toBeInTheDocument();

    rerender(<EmptyState />);
    expect(container.querySelector('svg')).toBeFalsy();
  });

  it('ToolCallCard toggles open/closed and renders args + badge + timestamp', () => {
    render(
      <ToolCallCard
        server="mcp"
        tool="readFile"
        badge="ok"
        timestamp="11:30"
        args={{ path: 'a.go' }}
      >
        <div>result body</div>
      </ToolCallCard>
    );
    expect(screen.getByText('ok')).toBeInTheDocument();
    expect(screen.getByText('11:30')).toBeInTheDocument();
    // closed by default → body hidden
    expect(screen.queryByText('result body')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText('result body')).toBeInTheDocument();
    expect(screen.getByText('Arguments')).toBeInTheDocument();
  });

  it('ToolCallCard renders string args and respects defaultOpen', () => {
    render(<ToolCallCard tool="grep" args={'--ignore-case'} defaultOpen />);
    expect(screen.getByText('--ignore-case')).toBeInTheDocument();
  });

  it('ToolCallCard with no args/timestamp still renders when opened', () => {
    render(<ToolCallCard tool="noop" defaultOpen />);
    expect(screen.queryByText('Arguments')).not.toBeInTheDocument();
  });
});
