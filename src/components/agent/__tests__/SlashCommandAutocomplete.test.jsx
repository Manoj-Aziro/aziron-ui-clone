import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { SlashCommandAutocomplete } from '../SlashCommandAutocomplete';

// Mock scrollIntoView
Element.prototype.scrollIntoView = vi.fn();

describe('SlashCommandAutocomplete', () => {
  const mockOnSelect = vi.fn();
  const mockOnClose = vi.fn();
  const mockTextareaRef = {
    current: document.createElement('textarea'),
  };

  const mockVaultVariables = [
    { key: 'API_KEY', value: 'secret123', description: 'API authentication key' },
    { key: 'DATABASE_URL', value: 'postgres://...', description: 'Database connection string' },
    { key: 'SECRET_TOKEN', value: 'token456', description: 'Secret authentication token' },
    { key: 'APP_URL', value: 'https://app.com' },
  ];

  const defaultProps = {
    isOpen: true,
    vaultVariables: mockVaultVariables,
    searchTerm: '',
    onSelect: mockOnSelect,
    onClose: mockOnClose,
    position: { bottom: 100, left: 50 },
    textareaRef: mockTextareaRef,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.appendChild(mockTextareaRef.current);
  });

  afterEach(() => {
    if (mockTextareaRef.current.parentNode) {
      document.body.removeChild(mockTextareaRef.current);
    }
  });

  describe('Rendering', () => {
    it('should not render when isOpen is false', () => {
      const { container } = render(<SlashCommandAutocomplete {...defaultProps} isOpen={false} />);
      expect(container.firstChild).toBeNull();
    });

    it('should not render when no filtered variables exist', () => {
      const { container } = render(
        <SlashCommandAutocomplete {...defaultProps} vaultVariables={[]} />
      );
      expect(container.firstChild).toBeNull();
    });

    it('should render when isOpen is true with variables', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      expect(screen.getByText('Vault Variables')).toBeInTheDocument();
    });

    it('should display correct number of results', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      expect(screen.getByText('4 results')).toBeInTheDocument();
    });

    it('should display "1 result" when only one variable matches', () => {
      render(<SlashCommandAutocomplete {...defaultProps} searchTerm="database" />);
      expect(screen.getByText('1 result')).toBeInTheDocument();
    });

    it('should render all vault variables', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      expect(screen.getByText('API_KEY')).toBeInTheDocument();
      expect(screen.getByText('DATABASE_URL')).toBeInTheDocument();
      expect(screen.getByText('SECRET_TOKEN')).toBeInTheDocument();
      expect(screen.getByText('APP_URL')).toBeInTheDocument();
    });

    it('should render variable descriptions when present', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      expect(screen.getByText('API authentication key')).toBeInTheDocument();
      expect(screen.getByText('Database connection string')).toBeInTheDocument();
    });

    it('should render keyboard hints in footer', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      expect(screen.getByText('Navigate')).toBeInTheDocument();
      expect(screen.getByText('Select')).toBeInTheDocument();
      expect(screen.getByText('Close')).toBeInTheDocument();
    });
  });

  describe('Filtering', () => {
    it('should filter variables by search term (case insensitive)', () => {
      render(<SlashCommandAutocomplete {...defaultProps} searchTerm="api" />);
      expect(screen.getByText('API_KEY')).toBeInTheDocument();
      expect(screen.queryByText('DATABASE_URL')).not.toBeInTheDocument();
    });

    it('should filter variables with partial match', () => {
      render(<SlashCommandAutocomplete {...defaultProps} searchTerm="sec" />);
      expect(screen.getByText('SECRET_TOKEN')).toBeInTheDocument();
      expect(screen.queryByText('API_KEY')).not.toBeInTheDocument();
    });

    it('should show all variables when search term is empty', () => {
      render(<SlashCommandAutocomplete {...defaultProps} searchTerm="" />);
      expect(screen.getByText('API_KEY')).toBeInTheDocument();
      expect(screen.getByText('DATABASE_URL')).toBeInTheDocument();
      expect(screen.getByText('SECRET_TOKEN')).toBeInTheDocument();
    });

    it('should filter case insensitively', () => {
      render(<SlashCommandAutocomplete {...defaultProps} searchTerm="APP" />);
      expect(screen.getByText('APP_URL')).toBeInTheDocument();
      expect(screen.queryByText('API_KEY')).not.toBeInTheDocument();
    });
  });

  describe('Mouse Interaction', () => {
    it('should call onSelect when a variable is clicked', async () => {
      const user = userEvent.setup();
      render(<SlashCommandAutocomplete {...defaultProps} />);

      const apiKeyButton = screen.getByText('API_KEY').closest('button');
      await user.click(apiKeyButton);

      expect(mockOnSelect).toHaveBeenCalledWith(mockVaultVariables[0]);
      expect(mockOnSelect).toHaveBeenCalledTimes(1);
    });

    it('should highlight item on hover', async () => {
      const user = userEvent.setup();
      render(<SlashCommandAutocomplete {...defaultProps} />);

      const firstItem = screen.getByText('API_KEY').closest('button');
      await user.hover(firstItem);

      expect(firstItem).toHaveClass('hover:bg-accent');
    });
  });

  describe('Keyboard Navigation', () => {
    it('should highlight first item by default', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      const firstItem = screen.getByText('API_KEY').closest('button');
      expect(firstItem).toHaveClass('bg-accent');
    });

    it('should move selection down with ArrowDown', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      mockTextareaRef.current.focus();

      fireEvent.keyDown(document, { key: 'ArrowDown' });

      const secondItem = screen.getByText('DATABASE_URL').closest('button');
      expect(secondItem).toHaveClass('bg-accent');
    });

    it('should move selection up with ArrowUp', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      mockTextareaRef.current.focus();

      // Move down first
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'ArrowDown' });

      // Then move up
      fireEvent.keyDown(document, { key: 'ArrowUp' });

      const secondItem = screen.getByText('DATABASE_URL').closest('button');
      expect(secondItem).toHaveClass('bg-accent');
    });

    it('should not move selection above first item', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      mockTextareaRef.current.focus();

      fireEvent.keyDown(document, { key: 'ArrowUp' });

      const firstItem = screen.getByText('API_KEY').closest('button');
      expect(firstItem).toHaveClass('bg-accent');
    });

    it('should not move selection below last item', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      mockTextareaRef.current.focus();

      // Try to move past last item
      for (let i = 0; i < 10; i++) {
        fireEvent.keyDown(document, { key: 'ArrowDown' });
      }

      const lastItem = screen.getByText('APP_URL').closest('button');
      expect(lastItem).toHaveClass('bg-accent');
    });

    it('should call onSelect when Enter is pressed on selected item', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      mockTextareaRef.current.focus();

      fireEvent.keyDown(document, { key: 'Enter' });

      expect(mockOnSelect).toHaveBeenCalledWith(mockVaultVariables[0]);
    });

    it('should select correct item after navigation', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      mockTextareaRef.current.focus();

      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'Enter' });

      expect(mockOnSelect).toHaveBeenCalledWith(mockVaultVariables[2]); // SECRET_TOKEN
    });

    it('should call onClose when Escape is pressed', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      mockTextareaRef.current.focus();

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(mockOnClose).toHaveBeenCalled();
    });

    it('should NOT handle keyboard events when textarea is not focused', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      // Don't focus textarea

      fireEvent.keyDown(document, { key: 'Enter' });

      expect(mockOnSelect).not.toHaveBeenCalled();
    });
  });

  describe('Outside Click Handling', () => {
    it('should close when clicking outside the palette', async () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);

      fireEvent.mouseDown(document.body);

      await waitFor(() => {
        expect(mockOnClose).toHaveBeenCalled();
      });
    });

    it('should NOT close when clicking inside the palette', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);

      const palette = screen.getByText('Vault Variables').closest('div');
      fireEvent.mouseDown(palette);

      expect(mockOnClose).not.toHaveBeenCalled();
    });

    it('should NOT close when clicking the textarea', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);

      fireEvent.mouseDown(mockTextareaRef.current);

      expect(mockOnClose).not.toHaveBeenCalled();
    });
  });

  describe('Visual Indicators', () => {
    it('should show chevron on selected item', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);

      const firstItem = screen.getByText('API_KEY').closest('button');
      const chevron = firstItem.querySelector('svg');

      expect(chevron).toBeInTheDocument();
    });

    it('should display Key icon for each variable', () => {
      const { container } = render(<SlashCommandAutocomplete {...defaultProps} />);

      // Count Key icons (should be one per variable + header)
      const keyIcons = container.querySelectorAll('svg');
      expect(keyIcons.length).toBeGreaterThan(mockVaultVariables.length);
    });
  });

  describe('Position', () => {
    it('should apply position styles from props', () => {
      const { container } = render(
        <SlashCommandAutocomplete {...defaultProps} position={{ bottom: 200, left: 100 }} />
      );

      const palette = container.firstChild;
      expect(palette).toHaveStyle({ bottom: '200px', left: '100px' });
    });

    it('should handle missing position gracefully', () => {
      const { container } = render(<SlashCommandAutocomplete {...defaultProps} position={null} />);

      const palette = container.firstChild;
      expect(palette).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty variable list gracefully', () => {
      const { container } = render(
        <SlashCommandAutocomplete {...defaultProps} vaultVariables={[]} />
      );
      expect(container.firstChild).toBeNull();
    });

    it('should reset selection when filtered list changes', () => {
      const { rerender } = render(<SlashCommandAutocomplete {...defaultProps} searchTerm="" />);

      mockTextareaRef.current.focus();
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'ArrowDown' });

      // Change search term to filter to only one item
      rerender(<SlashCommandAutocomplete {...defaultProps} searchTerm="database" />);

      // First (and only) item should be selected
      const item = screen.getByText('DATABASE_URL').closest('button');
      expect(item).toHaveClass('bg-accent');
    });

    it('should handle variables without descriptions', () => {
      render(<SlashCommandAutocomplete {...defaultProps} />);
      expect(screen.getByText('APP_URL')).toBeInTheDocument();
      // Description should not crash the component
    });
  });
});
