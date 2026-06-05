import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CustomFlowControls } from '../CustomFlowControls';
import { FLOW_INITIAL_FIT_MIN_ZOOM } from '../../constants';

// Mock useReactFlow hook
const mockZoomIn = vi.fn();
const mockZoomOut = vi.fn();
const mockFitView = vi.fn();
const mockSetViewport = vi.fn();

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({
    zoomIn: mockZoomIn,
    zoomOut: mockZoomOut,
    fitView: mockFitView,
    setViewport: mockSetViewport,
  }),
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  ZoomIn: ({ size }) => <span data-testid="zoom-in-icon" data-size={size} />,
  ZoomOut: ({ size }) => <span data-testid="zoom-out-icon" data-size={size} />,
  Crosshair: ({ size }) => <span data-testid="crosshair-icon" data-size={size} />,
}));

describe('CustomFlowControls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders all three control buttons', () => {
      render(<CustomFlowControls />);

      expect(screen.getByLabelText('Zoom in')).toBeInTheDocument();
      expect(screen.getByLabelText('Zoom out')).toBeInTheDocument();
      expect(screen.getByLabelText('Reset viewport')).toBeInTheDocument();
    });

    it('renders icons with correct size', () => {
      render(<CustomFlowControls />);

      expect(screen.getByTestId('zoom-in-icon')).toHaveAttribute('data-size', '14');
      expect(screen.getByTestId('zoom-out-icon')).toHaveAttribute('data-size', '14');
      expect(screen.getByTestId('crosshair-icon')).toHaveAttribute('data-size', '14');
    });

    it('has correct button titles', () => {
      render(<CustomFlowControls />);

      expect(screen.getByTitle('Zoom in')).toBeInTheDocument();
      expect(screen.getByTitle('Zoom out')).toBeInTheDocument();
      expect(screen.getByTitle('Reset viewport')).toBeInTheDocument();
    });

    it('renders dividers between buttons', () => {
      const { container } = render(<CustomFlowControls />);

      const dividers = container.querySelectorAll('.h-px.bg-border');
      expect(dividers).toHaveLength(2);
    });
  });

  describe('Zoom In', () => {
    it('calls zoomIn with duration when clicked', () => {
      render(<CustomFlowControls />);

      fireEvent.click(screen.getByLabelText('Zoom in'));

      expect(mockZoomIn).toHaveBeenCalledWith({ duration: 180 });
      expect(mockZoomIn).toHaveBeenCalledTimes(1);
    });
  });

  describe('Zoom Out', () => {
    it('calls zoomOut with duration when clicked', () => {
      render(<CustomFlowControls />);

      fireEvent.click(screen.getByLabelText('Zoom out'));

      expect(mockZoomOut).toHaveBeenCalledWith({ duration: 180 });
      expect(mockZoomOut).toHaveBeenCalledTimes(1);
    });
  });

  describe('Reset Viewport', () => {
    it('calls fitView with correct options when clicked', () => {
      render(<CustomFlowControls />);

      fireEvent.click(screen.getByLabelText('Reset viewport'));

      expect(mockFitView).toHaveBeenCalledWith({
        padding: 0.24,
        includeHiddenNodes: true,
        minZoom: FLOW_INITIAL_FIT_MIN_ZOOM,
        maxZoom: 1,
        duration: 300,
      });
      expect(mockFitView).toHaveBeenCalledTimes(1);
    });

    it('does not call setViewport (commented out hard reset)', () => {
      render(<CustomFlowControls />);

      fireEvent.click(screen.getByLabelText('Reset viewport'));

      expect(mockSetViewport).not.toHaveBeenCalled();
    });
  });

  describe('Styling', () => {
    it('has correct container positioning classes', () => {
      const { container } = render(<CustomFlowControls />);

      const wrapper = container.firstChild;
      expect(wrapper).toHaveClass('absolute', 'bottom-4', 'left-4', 'z-10');
    });

    it('has correct container layout classes', () => {
      const { container } = render(<CustomFlowControls />);

      const wrapper = container.firstChild;
      expect(wrapper).toHaveClass('flex', 'flex-col', 'gap-1');
    });

    it('buttons have correct styling classes', () => {
      render(<CustomFlowControls />);

      const buttons = screen.getAllByRole('button');
      buttons.forEach((button) => {
        expect(button).toHaveClass('flex', 'items-center', 'justify-center');
      });
    });
  });

  describe('Accessibility', () => {
    it('all buttons have type="button"', () => {
      render(<CustomFlowControls />);

      const buttons = screen.getAllByRole('button');
      buttons.forEach((button) => {
        expect(button).toHaveAttribute('type', 'button');
      });
    });

    it('all buttons have aria-label', () => {
      render(<CustomFlowControls />);

      expect(screen.getByLabelText('Zoom in')).toBeInTheDocument();
      expect(screen.getByLabelText('Zoom out')).toBeInTheDocument();
      expect(screen.getByLabelText('Reset viewport')).toBeInTheDocument();
    });
  });
});
