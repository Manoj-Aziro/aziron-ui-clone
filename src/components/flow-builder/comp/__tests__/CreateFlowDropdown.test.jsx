import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CreateFlowDropdown } from '../CreateFlowDropdown';

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  ChevronDown: () => <span data-testid="chevron-down-icon" />,
  LayoutTemplate: () => <span data-testid="layout-template-icon" />,
  PenLine: () => <span data-testid="pen-line-icon" />,
  Plus: () => <span data-testid="plus-icon" />,
}));

describe('CreateFlowDropdown', () => {
  const defaultProps = {
    onCreateFlow: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders the button with default label', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      expect(screen.getByRole('button', { name: /create flow/i })).toBeInTheDocument();
      expect(screen.getByTestId('plus-icon')).toBeInTheDocument();
      expect(screen.getByTestId('chevron-down-icon')).toBeInTheDocument();
    });

    it('renders with custom buttonLabel', () => {
      render(<CreateFlowDropdown {...defaultProps} buttonLabel="New Flow" />);

      expect(screen.getByRole('button', { name: /new flow/i })).toBeInTheDocument();
    });

    it('dropdown is closed by default', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('button has correct aria attributes when closed', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      const button = screen.getByRole('button');
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button).toHaveAttribute('aria-haspopup', 'menu');
    });
  });

  describe('Dropdown Toggle', () => {
    it('opens dropdown when button is clicked', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      fireEvent.click(screen.getByRole('button'));

      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    it('closes dropdown when button is clicked again', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      const button = screen.getByRole('button');
      fireEvent.click(button);
      expect(screen.getByRole('menu')).toBeInTheDocument();

      fireEvent.click(button);
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('updates aria-expanded when dropdown is open', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      const button = screen.getByRole('button');
      fireEvent.click(button);

      expect(button).toHaveAttribute('aria-expanded', 'true');
    });
  });

  describe('Menu Options', () => {
    it('shows two menu items when open', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      fireEvent.click(screen.getByRole('button'));

      const menuItems = screen.getAllByRole('menuitem');
      expect(menuItems).toHaveLength(2);
    });

    it('displays "Start from scratch" option', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      fireEvent.click(screen.getByRole('button'));

      expect(screen.getByText('Start from scratch')).toBeInTheDocument();
      expect(screen.getByText(/empty canvas/i)).toBeInTheDocument();
    });

    it('displays "Choose from template" option', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      fireEvent.click(screen.getByRole('button'));

      expect(screen.getByText('Choose from template')).toBeInTheDocument();
      expect(screen.getByText(/starter layouts/i)).toBeInTheDocument();
    });

    it('template option is disabled', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      fireEvent.click(screen.getByRole('button'));

      const templateButton = screen.getByText('Choose from template').closest('button');
      expect(templateButton).toBeDisabled();
    });
  });

  describe('Selection', () => {
    it('calls onCreateFlow with "scratch" when clicking scratch option', () => {
      const onCreateFlow = vi.fn();
      render(<CreateFlowDropdown onCreateFlow={onCreateFlow} />);

      fireEvent.click(screen.getByRole('button'));
      fireEvent.click(screen.getByText('Start from scratch'));

      expect(onCreateFlow).toHaveBeenCalledWith('scratch');
      expect(onCreateFlow).toHaveBeenCalledTimes(1);
    });

    it('closes dropdown after selection', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      fireEvent.click(screen.getByRole('button'));
      fireEvent.click(screen.getByText('Start from scratch'));

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('handles missing onCreateFlow callback gracefully', () => {
      render(<CreateFlowDropdown />);

      fireEvent.click(screen.getByRole('button'));

      // Should not throw when clicking without callback
      expect(() => {
        fireEvent.click(screen.getByText('Start from scratch'));
      }).not.toThrow();
    });
  });

  describe('Click Outside', () => {
    it('closes dropdown when clicking outside', () => {
      render(
        <div>
          <div data-testid="outside">Outside</div>
          <CreateFlowDropdown {...defaultProps} />
        </div>
      );

      fireEvent.click(screen.getByRole('button'));
      expect(screen.getByRole('menu')).toBeInTheDocument();

      fireEvent.mouseDown(screen.getByTestId('outside'));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('does not close dropdown when clicking inside', () => {
      render(<CreateFlowDropdown {...defaultProps} />);

      fireEvent.click(screen.getByRole('button'));
      fireEvent.mouseDown(screen.getByRole('menu'));

      expect(screen.getByRole('menu')).toBeInTheDocument();
    });
  });

  describe('Variants', () => {
    it('applies toolbar variant styles by default', () => {
      const { container } = render(<CreateFlowDropdown {...defaultProps} />);

      const wrapper = container.firstChild;
      expect(wrapper).toHaveClass('flex-shrink-0');
    });

    it('applies prominent variant styles', () => {
      const { container } = render(<CreateFlowDropdown {...defaultProps} variant="prominent" />);

      const wrapper = container.firstChild;
      expect(wrapper).toHaveClass('w-full', 'max-w-sm');
    });

    it('applies full width to button in prominent variant', () => {
      render(<CreateFlowDropdown {...defaultProps} variant="prominent" />);

      const button = screen.getByRole('button');
      expect(button).toHaveClass('w-full');
    });
  });
});
