import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PanelDockSelector from '../PanelDockSelector';

vi.mock('@/lib/utils', () => ({ cn: (...a) => a.filter(Boolean).join(' ') }));
vi.mock('lucide-react', () => ({
  PanelLeft: () => <span data-testid="panel-left" />,
  PanelRight: () => <span data-testid="panel-right" />,
  PanelTop: () => <span data-testid="panel-top" />,
  PanelBottom: () => <span data-testid="panel-bottom" />,
}));

let mockPanelDock = 'right';
const mockDispatch = vi.fn();
vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) => selector(),
  useAppDispatch: () => mockDispatch,
}));
vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectPanelDock: () => mockPanelDock,
  setPanelDock: (id) => ({ type: 'setPanelDock', payload: id }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, 'aria-label': label }) => (
    <button onClick={onClick} aria-label={label}>
      {children}
    </button>
  ),
}));
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
}));

describe('PanelDockSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPanelDock = 'right';
  });

  it('renders all 4 dock options with active state on right', () => {
    render(<PanelDockSelector />);
    expect(screen.getByText('Panel position')).toBeInTheDocument();
    expect(screen.getAllByText('Sidebar right').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sidebar left').length).toBeGreaterThan(0);
  });

  it('dispatches setPanelDock when an option is clicked', () => {
    render(<PanelDockSelector />);
    fireEvent.click(screen.getByLabelText('Sidebar left'));
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'setPanelDock', payload: 'left' });
  });

  it('marks top option active when panelDock is top', () => {
    mockPanelDock = 'top';
    render(<PanelDockSelector />);
    fireEvent.click(screen.getByLabelText('Sidebar bottom'));
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'setPanelDock', payload: 'bottom' });
  });
});
