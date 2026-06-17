import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

// Passthrough the Radix tooltip wrappers so TooltipContent renders inline
// without needing a portal/provider context under jsdom.
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div data-testid="tooltip">{children}</div>,
  TooltipTrigger: ({ children }) => <div data-testid="tooltip-trigger">{children}</div>,
  TooltipContent: ({ children }) => <div data-testid="tooltip-content">{children}</div>,
}));

vi.mock('lucide-react', () => ({
  Globe2: (props) => <svg data-testid="globe-icon" {...props} />,
}));

import WebSearchToggle from '../web-search-toggle';

describe('WebSearchToggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the off label and unpressed state by default (enabled defaultProp)', () => {
    const onToggle = vi.fn();
    render(<WebSearchToggle onToggle={onToggle} />);

    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-label', 'Web search off');
    // label rendered in both sr-only span and tooltip content
    expect(screen.getAllByText('Web search off').length).toBeGreaterThan(0);
    expect(screen.getByTestId('globe-icon')).toBeInTheDocument();
  });

  it('renders the on label and pressed state when enabled', () => {
    const onToggle = vi.fn();
    render(<WebSearchToggle enabled onToggle={onToggle} />);

    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-label', 'Web search on');
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByText('Web search on').length).toBeGreaterThan(0);
  });

  it('invokes onToggle with the negation of enabled when clicked (off -> on)', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<WebSearchToggle enabled={false} onToggle={onToggle} />);

    await user.click(screen.getByRole('button'));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it('invokes onToggle with the negation of enabled when clicked (on -> off)', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<WebSearchToggle enabled onToggle={onToggle} />);

    await user.click(screen.getByRole('button'));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(false);
  });
});
