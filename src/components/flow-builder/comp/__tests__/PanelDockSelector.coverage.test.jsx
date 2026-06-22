import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import PanelDockSelector from '../PanelDockSelector';

/* -------------------------------------------------------------------------- */
/* Mocks                                                                      */
/* -------------------------------------------------------------------------- */

const mockDispatch = vi.fn();
let mockPanelDock = 'right';

vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) => selector({ flowBuilder: { panelDock: mockPanelDock } }),
  useAppDispatch: () => mockDispatch,
}));

// Keep the real selector/action so the selector reads the mocked state above and
// setPanelDock returns a recognizable action payload.
vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectPanelDock: (state) => state.flowBuilder.panelDock,
  setPanelDock: (id) => ({ type: 'flowBuilder/setPanelDock', payload: id }),
}));

// Stub the dock icons so we can assert which one rendered.
vi.mock('lucide-react', () => ({
  PanelLeft: (props) => <span data-testid="icon-left" {...props} />,
  PanelRight: (props) => <span data-testid="icon-right" {...props} />,
  PanelTop: (props) => <span data-testid="icon-top" {...props} />,
  PanelBottom: (props) => <span data-testid="icon-bottom" {...props} />,
}));

// Tooltip primitives: render children inline so triggers/buttons are visible.
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div data-testid="tooltip">{children}</div>,
  TooltipTrigger: ({ children }) => <div data-testid="tooltip-trigger">{children}</div>,
  TooltipContent: ({ children }) => <div data-testid="tooltip-content">{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, className, ...props }) => (
    <button className={className} {...props}>
      {children}
    </button>
  ),
}));

/* -------------------------------------------------------------------------- */
/* Tests                                                                      */
/* -------------------------------------------------------------------------- */

describe('PanelDockSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPanelDock = 'right';
  });

  it('renders the section label and all four dock options', () => {
    render(<PanelDockSelector />);

    expect(screen.getByText('Panel position')).toBeInTheDocument();

    // One button per dock option, each labeled by its aria-label.
    expect(screen.getByLabelText('Sidebar right')).toBeInTheDocument();
    expect(screen.getByLabelText('Sidebar left')).toBeInTheDocument();
    expect(screen.getByLabelText('Sidebar top')).toBeInTheDocument();
    expect(screen.getByLabelText('Sidebar bottom')).toBeInTheDocument();

    expect(screen.getAllByRole('button')).toHaveLength(4);
  });

  it('renders an icon and tooltip content for each option', () => {
    render(<PanelDockSelector />);

    expect(screen.getByTestId('icon-right')).toBeInTheDocument();
    expect(screen.getByTestId('icon-left')).toBeInTheDocument();
    expect(screen.getByTestId('icon-top')).toBeInTheDocument();
    expect(screen.getByTestId('icon-bottom')).toBeInTheDocument();

    // Tooltip content shows the label text (one per option).
    const contents = screen.getAllByTestId('tooltip-content');
    expect(contents).toHaveLength(4);
    expect(contents.map((c) => c.textContent)).toEqual(
      expect.arrayContaining(['Sidebar right', 'Sidebar left', 'Sidebar top', 'Sidebar bottom'])
    );
  });

  it('applies the active styling to the currently selected dock (right)', () => {
    mockPanelDock = 'right';
    render(<PanelDockSelector />);

    const activeBtn = screen.getByLabelText('Sidebar right');
    expect(activeBtn.className).toContain('bg-indigo-100');
    expect(activeBtn.className).toContain('text-indigo-600');

    // A non-active button uses the inactive class set.
    const inactiveBtn = screen.getByLabelText('Sidebar left');
    expect(inactiveBtn.className).toContain('text-slate-500');
    expect(inactiveBtn.className).not.toContain('bg-indigo-100');
  });

  it('applies the active styling when a different dock is selected (bottom)', () => {
    mockPanelDock = 'bottom';
    render(<PanelDockSelector />);

    const activeBtn = screen.getByLabelText('Sidebar bottom');
    expect(activeBtn.className).toContain('bg-indigo-100');

    const inactiveBtn = screen.getByLabelText('Sidebar right');
    expect(inactiveBtn.className).toContain('text-slate-500');
  });

  it('dispatches setPanelDock with the clicked dock id', () => {
    render(<PanelDockSelector />);

    fireEvent.click(screen.getByLabelText('Sidebar left'));
    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'flowBuilder/setPanelDock',
      payload: 'left',
    });
  });

  it('dispatches the correct id for each dock option', () => {
    render(<PanelDockSelector />);

    fireEvent.click(screen.getByLabelText('Sidebar right'));
    fireEvent.click(screen.getByLabelText('Sidebar top'));
    fireEvent.click(screen.getByLabelText('Sidebar bottom'));

    expect(mockDispatch).toHaveBeenNthCalledWith(1, {
      type: 'flowBuilder/setPanelDock',
      payload: 'right',
    });
    expect(mockDispatch).toHaveBeenNthCalledWith(2, {
      type: 'flowBuilder/setPanelDock',
      payload: 'top',
    });
    expect(mockDispatch).toHaveBeenNthCalledWith(3, {
      type: 'flowBuilder/setPanelDock',
      payload: 'bottom',
    });
  });
});
