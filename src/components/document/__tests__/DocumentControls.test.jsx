import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { render, screen, fireEvent, waitFor } from '@testing-library/react';

import userEvent from '@testing-library/user-event';

import '@testing-library/jest-dom';

import DocumentControls from '../DocumentControls';

// Mock KeyboardShortcutsHelp component

vi.mock('../KeyboardShortcutsHelp', () => ({
  default: ({ open, onOpenChange }) =>
    open ? (
      <div data-testid="keyboard-shortcuts-help">
        <button onClick={() => onOpenChange(false)}>Close</button>
      </div>
    ) : null,
}));

describe('DocumentControls', () => {
  const mockOnZoomIn = vi.fn();

  const mockOnZoomOut = vi.fn();

  const mockOnDownload = vi.fn();

  const mockOnDownloadPdf = vi.fn();

  const mockOnDownloadDocx = vi.fn();

  const mockOnPageChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Basic Rendering', () => {
    it('should render document controls toolbar', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const toolbar = screen.getByRole('toolbar', { name: /document controls/i });

      expect(toolbar).toBeInTheDocument();
    });

    it('should render zoom controls', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      expect(screen.getByLabelText(/zoom out/i)).toBeInTheDocument();

      expect(screen.getByLabelText(/zoom in/i)).toBeInTheDocument();

      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    it('should render download button', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      expect(screen.getByRole('button', { name: /download/i })).toBeInTheDocument();
    });
  });

  describe('Zoom Controls', () => {
    it('should call onZoomIn when zoom in button is clicked', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const zoomInButton = screen.getByLabelText(/zoom in/i);

      await user.click(zoomInButton);

      expect(mockOnZoomIn).toHaveBeenCalledTimes(1);
    });

    it('should call onZoomOut when zoom out button is clicked', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const zoomOutButton = screen.getByLabelText(/zoom out/i);

      await user.click(zoomOutButton);

      expect(mockOnZoomOut).toHaveBeenCalledTimes(1);
    });

    it('should disable zoom out button at minimum zoom (50%)', () => {
      render(
        <DocumentControls
          zoom={50}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const zoomOutButton = screen.getByLabelText(/zoom out/i);

      expect(zoomOutButton).toBeDisabled();
    });

    it('should disable zoom in button at maximum zoom (200%)', () => {
      render(
        <DocumentControls
          zoom={200}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const zoomInButton = screen.getByLabelText(/zoom in/i);

      expect(zoomInButton).toBeDisabled();
    });

    it('should display current zoom percentage', () => {
      render(
        <DocumentControls
          zoom={150}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      expect(screen.getByText('150%')).toBeInTheDocument();
    });
  });

  describe('Download Functionality', () => {
    it('should call onDownload when download button is clicked', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const downloadButton = screen.getByRole('button', { name: /download/i });

      await user.click(downloadButton);

      expect(mockOnDownload).toHaveBeenCalledTimes(1);
    });

    it('should render format selector when showFormatSelector is true', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          showFormatSelector={true}
          onDownloadPdf={mockOnDownloadPdf}
          onDownloadDocx={mockOnDownloadDocx}
        />
      );

      expect(screen.getByText(/download pdf/i)).toBeInTheDocument();
    });

    it('should call onDownloadPdf when PDF format is selected', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          showFormatSelector={true}
          onDownloadPdf={mockOnDownloadPdf}
          onDownloadDocx={mockOnDownloadDocx}
        />
      );

      const downloadButton = screen.getByRole('button', { name: /download document/i });

      await user.click(downloadButton);

      await waitFor(() => {
        const pdfOption = screen.getByText(/download as pdf/i);

        expect(pdfOption).toBeInTheDocument();
      });

      await user.click(screen.getByRole('menuitem', { name: /download as pdf/i }));
      expect(mockOnDownloadPdf).toHaveBeenCalledTimes(1);
    });

    it('should use custom download label', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          downloadLabel="Export"
        />
      );

      expect(screen.getByRole('button', { name: /download document/i })).toBeInTheDocument();
      expect(screen.getByText('Export')).toBeInTheDocument();
    });
  });

  describe('Page Navigation', () => {
    it('should render page navigation when totalPages is provided', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={5}
          onPageChange={mockOnPageChange}
        />
      );

      const ofFiveTexts = screen.getAllByText(/of 5/i);

      expect(ofFiveTexts.length).toBeGreaterThan(0);
    });

    it('should not render page navigation when totalPages is null', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      expect(screen.queryByText(/page/i)).not.toBeInTheDocument();
    });

    it('should display current page in placeholder', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={3}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      const pageInput = screen.getByLabelText(/go to page number/i);

      expect(pageInput).toHaveAttribute('placeholder', '3');
    });

    it('should call onPageChange with valid page number on Enter', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      const pageInput = screen.getByLabelText(/go to page number/i);

      await user.type(pageInput, '5{Enter}');

      expect(mockOnPageChange).toHaveBeenCalledWith(5);
    });

    it('should show error for invalid page number', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      const pageInput = screen.getByLabelText(/go to page number/i);

      await user.type(pageInput, 'abc{Enter}');

      await waitFor(() => {
        const errors = screen.getAllByText(/please enter a valid number/i);

        expect(errors.length).toBeGreaterThan(0);
      });
    });

    it('should show error for page number less than 1', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      const pageInput = screen.getByLabelText(/go to page number/i);

      await user.type(pageInput, '0{Enter}');

      await waitFor(() => {
        const errors = screen.getAllByText(/page number must be at least 1/i);

        expect(errors.length).toBeGreaterThan(0);
      });
    });

    it('should show error for page number exceeding total pages', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      const pageInput = screen.getByLabelText(/go to page number/i);

      await user.type(pageInput, '15{Enter}');

      await waitFor(() => {
        const errors = screen.getAllByText(/page number cannot exceed 10/i);

        expect(errors.length).toBeGreaterThan(0);
      });
    });

    it('should clear input on Escape key', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      const pageInput = screen.getByLabelText(/go to page number/i);

      await user.type(pageInput, '5');

      await user.keyboard('{Escape}');

      expect(pageInput).toHaveValue('');
    });
  });

  describe('Keyboard Shortcuts', () => {
    it('should handle Ctrl+Plus for zoom in', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      fireEvent.keyDown(window, { key: '+', ctrlKey: true });

      expect(mockOnZoomIn).toHaveBeenCalled();
    });

    it('should handle Ctrl+Minus for zoom out', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      fireEvent.keyDown(window, { key: '-', ctrlKey: true });

      expect(mockOnZoomOut).toHaveBeenCalled();
    });

    it('should not zoom in beyond 200%', () => {
      render(
        <DocumentControls
          zoom={200}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      fireEvent.keyDown(window, { key: '+', ctrlKey: true });

      expect(mockOnZoomIn).not.toHaveBeenCalled();
    });

    it('should not zoom out below 50%', () => {
      render(
        <DocumentControls
          zoom={50}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      fireEvent.keyDown(window, { key: '-', ctrlKey: true });

      expect(mockOnZoomOut).not.toHaveBeenCalled();
    });

    it('should handle PageDown for next page', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={5}
          onPageChange={mockOnPageChange}
        />
      );

      fireEvent.keyDown(window, { key: 'PageDown' });

      expect(mockOnPageChange).toHaveBeenCalledWith(2);
    });

    it('should handle PageUp for previous page', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={3}
          totalPages={5}
          onPageChange={mockOnPageChange}
        />
      );

      fireEvent.keyDown(window, { key: 'PageUp' });

      expect(mockOnPageChange).toHaveBeenCalledWith(2);
    });

    it('should handle Home key to go to first page', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={5}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      fireEvent.keyDown(window, { key: 'Home' });

      expect(mockOnPageChange).toHaveBeenCalledWith(1);
    });

    it('should handle End key to go to last page', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      fireEvent.keyDown(window, { key: 'End' });

      expect(mockOnPageChange).toHaveBeenCalledWith(10);
    });

    it('should not trigger shortcuts when typing in input field', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      const pageInput = screen.getByLabelText(/go to page number/i);

      pageInput.focus();

      fireEvent.keyDown(pageInput, { key: '+', ctrlKey: true });

      expect(mockOnZoomIn).not.toHaveBeenCalled();
    });
  });

  describe('Help Modal', () => {
    it('should show help button when page navigation is available', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={5}
          onPageChange={mockOnPageChange}
        />
      );

      expect(screen.getByLabelText(/show keyboard shortcuts/i)).toBeInTheDocument();
    });

    it('should not show help button when page navigation is not available', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      expect(screen.queryByLabelText(/show keyboard shortcuts/i)).not.toBeInTheDocument();
    });

    it('should open help modal when help button is clicked', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={5}
          onPageChange={mockOnPageChange}
        />
      );

      const helpButton = screen.getByLabelText(/show keyboard shortcuts/i);

      await user.click(helpButton);

      expect(screen.getByTestId('keyboard-shortcuts-help')).toBeInTheDocument();
    });

    it('should toggle help modal with ? key', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={5}
          onPageChange={mockOnPageChange}
        />
      );

      fireEvent.keyDown(window, { key: '?' });

      expect(screen.getByTestId('keyboard-shortcuts-help')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA labels on toolbar', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const toolbar = screen.getByRole('toolbar');

      expect(toolbar).toHaveAttribute('aria-label', 'Document controls');
    });

    it('should have proper ARIA labels on zoom controls group', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const zoomGroup = screen.getByRole('group', { name: /zoom controls/i });

      expect(zoomGroup).toBeInTheDocument();
    });

    it('should have live region for zoom percentage', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const zoomDisplay = screen.getByText('100%');

      expect(zoomDisplay).toHaveAttribute('aria-live', 'polite');
    });

    it('should have proper ARIA labels on page navigation', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={5}
          onPageChange={mockOnPageChange}
        />
      );

      const pageGroup = screen.getByRole('group', { name: /page navigation/i });

      expect(pageGroup).toBeInTheDocument();
    });

    it('should mark page input as invalid when there is an error', async () => {
      const user = userEvent.setup();

      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
          currentPage={1}
          totalPages={10}
          onPageChange={mockOnPageChange}
        />
      );

      const pageInput = screen.getByLabelText(/go to page number/i);

      await user.type(pageInput, '15{Enter}');

      await waitFor(() => {
        expect(pageInput).toHaveAttribute('aria-invalid', 'true');
      });
    });
  });

  describe('Responsive Behavior', () => {
    it('should render controls with flex-wrap for mobile', () => {
      render(
        <DocumentControls
          zoom={100}
          onZoomIn={mockOnZoomIn}
          onZoomOut={mockOnZoomOut}
          onDownload={mockOnDownload}
        />
      );

      const toolbar = screen.getByRole('toolbar');

      expect(toolbar.className).toContain('flex-wrap');
    });
  });
});
