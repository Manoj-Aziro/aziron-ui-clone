import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SaveSplitButton } from '../SaveSplitButton';

vi.mock('lucide-react', () => ({
  ChevronDown: () => <span data-testid="chevron" />,
  GitBranch: () => <span data-testid="branch" />,
  Save: (props) => <span data-testid="save-icon" className={props.className} />,
}));
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div data-testid="tooltip-content">{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, 'aria-label': label }) => (
    <button onClick={onClick} disabled={disabled} aria-label={label}>
      {children}
    </button>
  ),
}));
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
  PopoverTrigger: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/lib/utils', () => ({ cn: (...a) => a.filter(Boolean).join(' ') }));

const baseProps = {
  saveAllowed: true,
  saveStatus: 'idle',
  saveMenuOpen: false,
  setSaveMenuOpen: vi.fn(),
  onSave: vi.fn(),
};

describe('SaveSplitButton', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders and calls onSave(false) on primary save click', () => {
    const onSave = vi.fn();
    render(<SaveSplitButton {...baseProps} onSave={onSave} />);
    fireEvent.click(screen.getByLabelText('Save'));
    expect(onSave).toHaveBeenCalledWith(false);
  });

  it('does not call onSave when save not allowed', () => {
    const onSave = vi.fn();
    render(<SaveSplitButton {...baseProps} saveAllowed={false} onSave={onSave} />);
    fireEvent.click(screen.getByLabelText('Save'));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('does not call onSave when saving', () => {
    const onSave = vi.fn();
    render(<SaveSplitButton {...baseProps} saveStatus="saving" onSave={onSave} />);
    fireEvent.click(screen.getByLabelText('Save'));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Saving…')).toBeInTheDocument();
  });

  it('shows "No changes to save" when idle and not allowed', () => {
    render(<SaveSplitButton {...baseProps} saveAllowed={false} saveStatus="idle" />);
    expect(screen.getByText('No changes to save')).toBeInTheDocument();
  });

  it('shows "Saved!" tooltip when saved', () => {
    render(<SaveSplitButton {...baseProps} saveStatus="saved" />);
    expect(screen.getByText('Saved!')).toBeInTheDocument();
  });

  it('shows default Save tooltip when allowed and idle', () => {
    render(<SaveSplitButton {...baseProps} />);
    expect(screen.getByText('Save (⌘S)')).toBeInTheDocument();
  });

  it('menu items: Save overwrites and Save as new version forks', () => {
    const onSave = vi.fn();
    const setSaveMenuOpen = vi.fn();
    render(
      <SaveSplitButton
        {...baseProps}
        saveMenuOpen
        setSaveMenuOpen={setSaveMenuOpen}
        onSave={onSave}
      />
    );
    fireEvent.click(screen.getByText('Save', { selector: 'span' }));
    expect(setSaveMenuOpen).toHaveBeenCalledWith(false);
    expect(onSave).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByText('Save as new version'));
    expect(onSave).toHaveBeenCalledWith(true);
  });
});
