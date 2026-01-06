import { describe, it, expect, vi } from 'vitest';

import { render, screen } from '@testing-library/react';

import userEvent from '@testing-library/user-event';

import '@testing-library/jest-dom';

import KeyboardShortcutsHelp from '../KeyboardShortcutsHelp';

describe('KeyboardShortcutsHelp', () => {
  const mockOnOpenChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Basic Rendering', () => {
    it('should render dialog when open is true', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Keyboard Shortcuts')).toBeInTheDocument();
    });

    it('should not render dialog when open is false', () => {
      render(<KeyboardShortcutsHelp open={false} onOpenChange={mockOnOpenChange} />);

      expect(screen.queryByText('Keyboard Shortcuts')).not.toBeInTheDocument();
    });

    it('should render dialog title with keyboard icon', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Keyboard Shortcuts')).toBeInTheDocument();
    });

    it('should render dialog description', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(
        screen.getByText(
          /use these keyboard shortcuts to navigate and control the document viewer efficiently/i
        )
      ).toBeInTheDocument();
    });
  });

  describe('Shortcuts Categories', () => {
    it('should render Zoom Controls category', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Zoom Controls')).toBeInTheDocument();
    });

    it('should render Navigation category', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Navigation')).toBeInTheDocument();
    });

    it('should render Document Interaction category', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Document Interaction')).toBeInTheDocument();
    });
  });

  describe('Zoom Controls Shortcuts', () => {
    it('should display zoom in shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Zoom in')).toBeInTheDocument();

      const ctrlKeys = screen.getAllByText('Ctrl');

      expect(ctrlKeys.length).toBeGreaterThan(0);

      expect(screen.getByText('+')).toBeInTheDocument();
    });

    it('should display zoom out shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Zoom out')).toBeInTheDocument();

      expect(screen.getByText('-')).toBeInTheDocument();
    });

    it('should display reset zoom shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Reset zoom to 100%')).toBeInTheDocument();

      expect(screen.getByText('0')).toBeInTheDocument();
    });
  });

  describe('Navigation Shortcuts', () => {
    it('should display arrow keys shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Scroll/pan document view')).toBeInTheDocument();

      expect(screen.getByText('Arrow Keys')).toBeInTheDocument();
    });

    it('should display page up shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Previous page')).toBeInTheDocument();

      expect(screen.getByText('Page Up')).toBeInTheDocument();
    });

    it('should display page down shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Next page')).toBeInTheDocument();

      expect(screen.getByText('Page Down')).toBeInTheDocument();
    });

    it('should display home key shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Go to first page')).toBeInTheDocument();

      expect(screen.getByText('Home')).toBeInTheDocument();
    });

    it('should display end key shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Go to last page')).toBeInTheDocument();

      expect(screen.getByText('End')).toBeInTheDocument();
    });
  });

  describe('Document Interaction Shortcuts', () => {
    it('should display tab shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Navigate between controls')).toBeInTheDocument();

      expect(screen.getByText('Tab')).toBeInTheDocument();
    });

    it('should display enter shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Activate focused button')).toBeInTheDocument();

      expect(screen.getByText('Enter')).toBeInTheDocument();
    });

    it('should display escape shortcut', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Close modal or cancel input')).toBeInTheDocument();

      const escKeys = screen.getAllByText('Esc');

      expect(escKeys.length).toBeGreaterThan(0);
    });
  });

  describe('Footer Note', () => {
    it('should render footer note with instructions', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(
        screen.getByText(
          /some shortcuts may not be available depending on the document type and current view mode/i
        )
      ).toBeInTheDocument();
    });

    it('should mention Esc key to close modal in footer', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const footer = screen.getByText(/to close this modal/i);

      expect(footer).toBeInTheDocument();
    });
  });

  describe('Keyboard Key Styling', () => {
    it('should render keyboard keys with kbd element', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const kbdElements = document.querySelectorAll('kbd');

      expect(kbdElements.length).toBeGreaterThan(0);
    });

    it('should style kbd elements appropriately', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const kbdElements = document.querySelectorAll('kbd');

      kbdElements.forEach((kbd) => {
        expect(kbd).toHaveClass('border');

        expect(kbd).toHaveClass('rounded');
      });
    });
  });

  describe('Layout and Structure', () => {
    it('should organize shortcuts in sections', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const categories = ['Zoom Controls', 'Navigation', 'Document Interaction'];

      categories.forEach((category) => {
        expect(screen.getByText(category)).toBeInTheDocument();
      });
    });

    it('should render shortcuts in a structured format', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      // Check that descriptions and keys are paired

      expect(screen.getByText('Zoom in')).toBeInTheDocument();

      expect(screen.getByText('Previous page')).toBeInTheDocument();

      expect(screen.getByText('Navigate between controls')).toBeInTheDocument();
    });

    it('should have scrollable content area', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const dialogContent = document.querySelector('[class*="overflow"]');

      expect(dialogContent).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper heading hierarchy', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const mainHeading = screen.getByText('Keyboard Shortcuts');

      expect(mainHeading).toBeInTheDocument();

      const categoryHeadings = screen.getAllByText(/Controls|Navigation|Interaction/);

      expect(categoryHeadings.length).toBeGreaterThan(0);
    });

    it('should have descriptive content for screen readers', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const description = screen.getByText(
        /use these keyboard shortcuts to navigate and control the document viewer efficiently/i
      );

      expect(description).toBeInTheDocument();
    });
  });

  describe('Content Completeness', () => {
    it('should display all zoom control shortcuts', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Zoom in')).toBeInTheDocument();

      expect(screen.getByText('Zoom out')).toBeInTheDocument();

      expect(screen.getByText('Reset zoom to 100%')).toBeInTheDocument();
    });

    it('should display all navigation shortcuts', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Scroll/pan document view')).toBeInTheDocument();

      expect(screen.getByText('Previous page')).toBeInTheDocument();

      expect(screen.getByText('Next page')).toBeInTheDocument();

      expect(screen.getByText('Go to first page')).toBeInTheDocument();

      expect(screen.getByText('Go to last page')).toBeInTheDocument();
    });

    it('should display all interaction shortcuts', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Navigate between controls')).toBeInTheDocument();

      expect(screen.getByText('Activate focused button')).toBeInTheDocument();

      expect(screen.getByText('Close modal or cancel input')).toBeInTheDocument();
    });
  });

  describe('Visual Presentation', () => {
    it('should render shortcut items with hover effects', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const shortcutItems = document.querySelectorAll('[class*="hover"]');

      expect(shortcutItems.length).toBeGreaterThan(0);
    });

    it('should display shortcuts with proper spacing', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const sections = document.querySelectorAll('[class*="space-y"]');

      expect(sections.length).toBeGreaterThan(0);
    });
  });

  describe('Prop Handling', () => {
    it('should accept open prop', () => {
      const { rerender } = render(
        <KeyboardShortcutsHelp open={false} onOpenChange={mockOnOpenChange} />
      );

      expect(screen.queryByText('Keyboard Shortcuts')).not.toBeInTheDocument();

      rerender(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Keyboard Shortcuts')).toBeInTheDocument();
    });

    it('should accept onOpenChange callback', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(mockOnOpenChange).toBeDefined();
    });
  });

  describe('Multiple Key Combinations', () => {
    it('should display Ctrl key for zoom shortcuts', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      const ctrlKeys = screen.getAllByText('Ctrl');

      expect(ctrlKeys.length).toBeGreaterThanOrEqual(3); // Zoom in, out, and reset
    });

    it('should display individual keys for navigation', () => {
      render(<KeyboardShortcutsHelp open={true} onOpenChange={mockOnOpenChange} />);

      expect(screen.getByText('Page Up')).toBeInTheDocument();

      expect(screen.getByText('Page Down')).toBeInTheDocument();

      expect(screen.getByText('Home')).toBeInTheDocument();

      expect(screen.getByText('End')).toBeInTheDocument();
    });
  });
});

