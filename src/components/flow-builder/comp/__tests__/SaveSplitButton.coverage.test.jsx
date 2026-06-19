import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SaveSplitButton } from '../SaveSplitButton';

// Stub lucide icons to tiny markers so we can assert their presence/props.
vi.mock('lucide-react', () => ({
  ChevronDown: (props) => <span data-testid="icon-chevron" {...props} />,
  GitBranch: (props) => <span data-testid="icon-gitbranch" {...props} />,
  Save: ({ className, ...rest }) => (
    <span data-testid="icon-save" data-classname={className} {...rest} />
  ),
}));

// Pass-through cn so we can inspect class names.
vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

// Simple button stub that forwards props (disabled, onClick, aria-*, className).
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, className, ...rest }) => (
    <button className={className} {...rest}>
      {children}
    </button>
  ),
}));

// Tooltip stubs: render content inline so we can assert tooltip text.
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children, open }) => <div data-tooltip-open={String(open)}>{children}</div>,
  TooltipTrigger: ({ children }) => <>{children}</>,
  TooltipContent: ({ children }) => <div data-testid="tooltip-content">{children}</div>,
}));

// Popover stubs: render content inline (always visible) so menu buttons are testable.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open, onOpenChange }) => (
    <div data-popover-open={String(open)} data-has-onopenchange={String(!!onOpenChange)}>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

function setup(overrides = {}) {
  const props = {
    saveAllowed: true,
    saveStatus: 'idle',
    saveMenuOpen: false,
    setSaveMenuOpen: vi.fn(),
    onSave: vi.fn(),
    ...overrides,
  };
  const utils = render(<SaveSplitButton {...props} />);
  return { ...utils, props };
}

describe('SaveSplitButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the save button and save options button', () => {
    setup();
    expect(screen.getByLabelText('Save')).toBeInTheDocument();
    expect(screen.getByLabelText('Save options')).toBeInTheDocument();
    expect(screen.getByTestId('icon-chevron')).toBeInTheDocument();
  });

  it('enables the save button when saveAllowed and not saving', () => {
    setup({ saveAllowed: true, saveStatus: 'idle' });
    const saveBtn = screen.getByLabelText('Save');
    expect(saveBtn).not.toBeDisabled();
    expect(saveBtn).toHaveAttribute('aria-disabled', 'false');
  });

  it('calls onSave(false) when the main save button is clicked', () => {
    const { props } = setup({ saveAllowed: true, saveStatus: 'idle' });
    fireEvent.click(screen.getByLabelText('Save'));
    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(props.onSave).toHaveBeenCalledWith(false);
  });

  it('disables the main save button when saveAllowed is false', () => {
    const { props } = setup({ saveAllowed: false, saveStatus: 'idle' });
    const saveBtn = screen.getByLabelText('Save');
    expect(saveBtn).toBeDisabled();
    expect(saveBtn).toHaveAttribute('aria-disabled', 'true');
    // onClick guard: saveAllowed false short-circuits -> onSave not invoked.
    fireEvent.click(saveBtn);
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('disables the main save button when saveStatus is saving and guards onClick', () => {
    const { props } = setup({ saveAllowed: true, saveStatus: 'saving' });
    const saveBtn = screen.getByLabelText('Save');
    expect(saveBtn).toBeDisabled();
    fireEvent.click(saveBtn);
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('applies the disabled class string when not allowed', () => {
    setup({ saveAllowed: false, saveStatus: 'idle' });
    const saveBtn = screen.getByLabelText('Save');
    expect(saveBtn.className).toContain('!cursor-not-allowed');
  });

  it('applies the enabled class string when allowed', () => {
    setup({ saveAllowed: true, saveStatus: 'idle' });
    const saveBtn = screen.getByLabelText('Save');
    expect(saveBtn.className).toContain('hover:bg-muted');
    expect(saveBtn.className).not.toContain('!cursor-not-allowed');
  });

  it('applies the disabled class to the options button when not allowed', () => {
    setup({ saveAllowed: false, saveStatus: 'idle' });
    const optBtn = screen.getByLabelText('Save options');
    expect(optBtn.className).toContain('cursor-not-allowed');
  });

  it('shows the success color on the save icon when saved', () => {
    setup({ saveStatus: 'saved' });
    const icons = screen.getAllByTestId('icon-save');
    // The first save icon is the one inside the main button.
    expect(icons[0]).toHaveAttribute('data-classname', 'text-success');
  });

  it('does not apply success color on the save icon when idle', () => {
    setup({ saveStatus: 'idle' });
    const icons = screen.getAllByTestId('icon-save');
    expect(icons[0]).toHaveAttribute('data-classname', '');
  });

  // Tooltip text branches ---------------------------------------------------

  it('shows "No changes to save" tooltip when not allowed and idle', () => {
    setup({ saveAllowed: false, saveStatus: 'idle' });
    const tooltips = screen.getAllByTestId('tooltip-content');
    expect(tooltips[0]).toHaveTextContent('No changes to save');
  });

  it('shows "Saving…" tooltip when saving', () => {
    setup({ saveAllowed: true, saveStatus: 'saving' });
    const tooltips = screen.getAllByTestId('tooltip-content');
    expect(tooltips[0]).toHaveTextContent('Saving…');
  });

  it('shows "Saved!" tooltip when saved', () => {
    setup({ saveAllowed: true, saveStatus: 'saved' });
    const tooltips = screen.getAllByTestId('tooltip-content');
    expect(tooltips[0]).toHaveTextContent('Saved!');
  });

  it('shows "Save (⌘S)" tooltip when allowed and idle', () => {
    setup({ saveAllowed: true, saveStatus: 'idle' });
    const tooltips = screen.getAllByTestId('tooltip-content');
    expect(tooltips[0]).toHaveTextContent('Save (⌘S)');
  });

  it('renders the "Save options" tooltip text', () => {
    setup();
    const tooltips = screen.getAllByTestId('tooltip-content');
    expect(tooltips.some((t) => t.textContent === 'Save options')).toBe(true);
  });

  // Popover open state ------------------------------------------------------

  it('passes saveMenuOpen to the Popover open prop', () => {
    const { container } = setup({ saveMenuOpen: true });
    expect(container.querySelector('[data-popover-open="true"]')).toBeInTheDocument();
  });

  it('wires setSaveMenuOpen as onOpenChange handler', () => {
    const { container } = setup();
    expect(container.querySelector('[data-has-onopenchange="true"]')).toBeInTheDocument();
  });

  it('disables tooltips (open=false) when the menu is open', () => {
    const { container } = setup({ saveMenuOpen: true });
    const closedTooltips = container.querySelectorAll('[data-tooltip-open="false"]');
    expect(closedTooltips.length).toBeGreaterThan(0);
  });

  // Popover menu actions ----------------------------------------------------

  it('"Save" menu item closes the menu and calls onSave(false)', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Save', { selector: 'span' }));
    expect(props.setSaveMenuOpen).toHaveBeenCalledWith(false);
    expect(props.onSave).toHaveBeenCalledWith(false);
  });

  it('"Save as new version" menu item closes the menu and calls onSave(true)', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Save as new version'));
    expect(props.setSaveMenuOpen).toHaveBeenCalledWith(false);
    expect(props.onSave).toHaveBeenCalledWith(true);
  });

  it('renders the menu descriptions and keyboard shortcuts', () => {
    setup();
    expect(screen.getByText('Overwrite current version')).toBeInTheDocument();
    expect(screen.getByText('Creates a history checkpoint')).toBeInTheDocument();
    expect(screen.getByText('⌘S')).toBeInTheDocument();
    expect(screen.getByText('⌘⇧S')).toBeInTheDocument();
    expect(screen.getByTestId('icon-gitbranch')).toBeInTheDocument();
  });
});
