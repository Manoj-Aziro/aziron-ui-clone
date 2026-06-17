import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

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

// A tiny icon stub used in place of real Lucide icons so we can assert it rendered.
function StubIcon(props) {
  return <svg data-testid="stub-icon" {...props} />;
}

describe('IconChip', () => {
  it('renders the provided icon inside a tinted square', () => {
    const { container } = render(
      <IconChip icon={StubIcon} className="bg-primary/10" iconClassName="h-5 w-5" size="h-10 w-10" />
    );
    expect(screen.getByTestId('stub-icon')).toBeInTheDocument();
    const span = container.querySelector('span');
    expect(span.className).toContain('bg-primary/10');
    expect(span.className).toContain('h-10 w-10');
  });

  it('uses default size/iconClassName when omitted', () => {
    const { container } = render(<IconChip icon={StubIcon} />);
    const span = container.querySelector('span');
    expect(span.className).toContain('h-8 w-8');
    expect(screen.getByTestId('stub-icon').getAttribute('class')).toContain('h-4 w-4');
  });
});

describe('StatusPill', () => {
  it('falls back to "new" when no value is given', () => {
    render(<StatusPill />);
    expect(screen.getByText('new')).toBeInTheDocument();
  });

  it('renders the spinner for running status', () => {
    const { container } = render(<StatusPill value="running" />);
    expect(screen.getByText('running')).toBeInTheDocument();
    // Loader2 from lucide renders an svg with the animate-spin class.
    expect(container.querySelector('.animate-spin')).toBeTruthy();
  });

  it('renders the spinner for in_progress status', () => {
    const { container } = render(<StatusPill value="in_progress" />);
    expect(screen.getByText('in_progress')).toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toBeTruthy();
  });

  it('renders no spinner for a non-running status and applies extra className', () => {
    const { container } = render(<StatusPill value="completed" className="extra-cls" />);
    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toBeFalsy();
    expect(container.querySelector('span').className).toContain('extra-cls');
  });

  it('uses the new tone when value is unknown', () => {
    const { container } = render(<StatusPill value="weird-status" />);
    expect(screen.getByText('weird-status')).toBeInTheDocument();
    // statusTone.new fallback brings in slate classes.
    expect(container.querySelector('span').className).toContain('slate');
  });
});

describe('SeverityChip', () => {
  it('renders the derived severity label for a labelled item', () => {
    render(<SeverityChip item={{ labels: ['p0', 'critical'] }} className="sev-cls" />);
    expect(screen.getByText('P0')).toBeInTheDocument();
  });

  it('renders null when severity is Unprioritized', () => {
    const { container } = render(<SeverityChip item={{ labels: [] }} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders null when item is undefined', () => {
    const { container } = render(<SeverityChip />);
    expect(container.firstChild).toBeNull();
  });
});

describe('VerdictBadge', () => {
  it('renders nothing without a verdict', () => {
    const { container } = render(<VerdictBadge />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the mapped label for a known verdict', () => {
    render(<VerdictBadge verdict="approve" />);
    expect(screen.getByText('APPROVE')).toBeInTheDocument();
  });

  it('falls back to verdict text with underscores replaced for unknown verdicts', () => {
    const { container } = render(<VerdictBadge verdict="needs_review" className="v-cls" />);
    expect(screen.getByText('needs review')).toBeInTheDocument();
    // unknown verdict uses default tone classes.
    expect(container.querySelector('span').className).toContain('border-border');
    expect(container.querySelector('span').className).toContain('v-cls');
  });
});

describe('AuthorAvatar', () => {
  it('renders nothing without a login', () => {
    const { container } = render(<AuthorAvatar login="" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the fallback initials and shows the name when requested', () => {
    render(<AuthorAvatar login="octocat" showName />);
    // initials('octocat') -> 'O'
    expect(screen.getByText('O')).toBeInTheDocument();
    // showName renders the login text.
    expect(screen.getByText('octocat')).toBeInTheDocument();
  });

  it('hides the name by default for a multi-word login (no avatar URL)', () => {
    // "Mruthula, Dominic" is not a plausible single handle -> githubAvatarUrl returns null.
    render(<AuthorAvatar login="Mruthula, Dominic" />);
    expect(screen.getByText('MD')).toBeInTheDocument();
    // name not shown by default
    expect(screen.queryByText('Mruthula, Dominic')).toBeNull();
  });

  it('accepts a custom size', () => {
    render(<AuthorAvatar login="dev" size="h-10 w-10" />);
    expect(screen.getByText('D')).toBeInTheDocument();
  });
});

describe('ItemOwnerAvatar', () => {
  it('derives the owner from the item assignee', () => {
    render(<ItemOwnerAvatar item={{ assignee: 'maintainer' }} showName />);
    expect(screen.getByText('maintainer')).toBeInTheDocument();
  });

  it('renders nothing when the item has no owner', () => {
    const { container } = render(<ItemOwnerAvatar item={{}} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('LiveDot', () => {
  it('renders the live indicator with a title and default size', () => {
    const { container } = render(<LiveDot />);
    const root = container.querySelector('span[title="Live"]');
    expect(root).toBeTruthy();
    expect(root.className).toContain('h-2 w-2');
    // ping halo present
    expect(container.querySelector('.animate-ping')).toBeTruthy();
  });

  it('accepts a custom size and className', () => {
    const { container } = render(<LiveDot size="h-3 w-3" className="dot-cls" />);
    const root = container.querySelector('span[title="Live"]');
    expect(root.className).toContain('h-3 w-3');
    expect(root.className).toContain('dot-cls');
  });
});

describe('Chip', () => {
  it('renders children and the leading icon when provided', () => {
    render(
      <Chip icon={StubIcon} className="chip-cls">
        runner-1
      </Chip>
    );
    expect(screen.getByText('runner-1')).toBeInTheDocument();
    expect(screen.getByTestId('stub-icon')).toBeInTheDocument();
  });

  it('renders without an icon', () => {
    render(<Chip>branch-main</Chip>);
    expect(screen.getByText('branch-main')).toBeInTheDocument();
    expect(screen.queryByTestId('stub-icon')).toBeNull();
  });
});

describe('PriorityBadge', () => {
  it('renders nothing when level is missing', () => {
    const { container } = render(<PriorityBadge />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing for Unprioritized', () => {
    const { container } = render(<PriorityBadge level="Unprioritized" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a known priority level with its tone', () => {
    const { container } = render(<PriorityBadge level="P0" className="pb-cls" />);
    expect(screen.getByText('P0')).toBeInTheDocument();
    expect(container.querySelector('span').className).toContain('red');
    expect(container.querySelector('span').className).toContain('pb-cls');
  });

  it('falls back to the P3 tone for an unknown level', () => {
    const { container } = render(<PriorityBadge level="P9" />);
    expect(screen.getByText('P9')).toBeInTheDocument();
    // severityTone.P3 fallback brings in slate classes.
    expect(container.querySelector('span').className).toContain('slate');
  });
});

describe('Segmented', () => {
  const options = [
    { value: 'a', label: 'Alpha', icon: StubIcon, count: 3 },
    { value: 'b', label: 'Beta' },
  ];

  it('renders all options, marks the active one, and shows counts/icons', () => {
    render(<Segmented options={options} value="a" onChange={vi.fn()} className="seg-cls" />);
    const active = screen.getByRole('button', { name: /Alpha/ });
    expect(active.className).toContain('bg-card');
    // count rendered
    expect(screen.getByText('3')).toBeInTheDocument();
    // icon rendered for option a
    expect(screen.getByTestId('stub-icon')).toBeInTheDocument();
    // inactive option uses muted styling
    const inactive = screen.getByRole('button', { name: 'Beta' });
    expect(inactive.className).toContain('text-muted-foreground');
  });

  it('fires onChange with the option value on click', () => {
    const onChange = vi.fn();
    render(<Segmented options={options} value="a" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('does not throw when onChange is omitted', () => {
    render(<Segmented options={options} value="b" />);
    expect(() => fireEvent.click(screen.getByRole('button', { name: /Alpha/ }))).not.toThrow();
  });

  it('omits count when it is null/undefined', () => {
    render(<Segmented options={[{ value: 'x', label: 'NoCount' }]} value="x" onChange={vi.fn()} />);
    expect(screen.getByText('NoCount')).toBeInTheDocument();
    expect(screen.queryByText('0')).toBeNull();
  });
});

describe('EmptyState', () => {
  it('renders icon, title, and children together', () => {
    render(
      <EmptyState icon={StubIcon} title="Nothing here" className="es-cls">
        Try again later
      </EmptyState>
    );
    expect(screen.getByTestId('stub-icon')).toBeInTheDocument();
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Try again later')).toBeInTheDocument();
  });

  it('renders nothing optional when icon/title/children are absent', () => {
    const { container } = render(<EmptyState />);
    expect(screen.queryByTestId('stub-icon')).toBeNull();
    // outer wrapper exists but has no text content
    expect(container.firstChild).toBeTruthy();
    expect(container.firstChild.textContent).toBe('');
  });
});

describe('ToolCallCard', () => {
  it('renders collapsed by default showing the tool but hiding arguments', () => {
    render(
      <ToolCallCard server="srv" tool="my_tool" args={{ a: 1 }}>
        <div>result-body</div>
      </ToolCallCard>
    );
    expect(screen.getByText('srv')).toBeInTheDocument();
    expect(screen.getByText('my_tool')).toBeInTheDocument();
    // collapsed -> arguments and children not visible
    expect(screen.queryByText('Arguments')).toBeNull();
    expect(screen.queryByText('result-body')).toBeNull();
  });

  it('toggles open on click and renders stringified object args plus children', () => {
    render(
      <ToolCallCard tool="t" args={{ key: 'value' }}>
        <div>result-body</div>
      </ToolCallCard>
    );
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText('Arguments')).toBeInTheDocument();
    expect(screen.getByText('result-body')).toBeInTheDocument();
    // object args are JSON.stringified
    expect(screen.getByText(/"key": "value"/)).toBeInTheDocument();
  });

  it('toggles back closed on a second click', () => {
    render(<ToolCallCard tool="t" args="raw-string-args" defaultOpen />);
    // defaultOpen -> arguments visible and shown as-is for string args
    expect(screen.getByText('raw-string-args')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button'));
    expect(screen.queryByText('raw-string-args')).toBeNull();
  });

  it('renders the badge and timestamp when provided', () => {
    render(<ToolCallCard tool="t" badge="200 OK" timestamp="12:00" defaultOpen />);
    expect(screen.getByText('200 OK')).toBeInTheDocument();
    expect(screen.getByText('12:00')).toBeInTheDocument();
  });

  it('renders open with no args section when args is null', () => {
    render(
      <ToolCallCard tool="t" defaultOpen className="tcc-cls">
        <div>only-children</div>
      </ToolCallCard>
    );
    // open but no Arguments label since args is null
    expect(screen.queryByText('Arguments')).toBeNull();
    expect(screen.getByText('only-children')).toBeInTheDocument();
  });

  it('renders without a server segment when server is omitted', () => {
    render(<ToolCallCard tool="solo_tool" />);
    expect(screen.getByText('solo_tool')).toBeInTheDocument();
  });
});
