import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DocumentControls from '../DocumentControls';

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick, ...props }) => (
    <button type="button" onClick={onClick} {...props}>
      {children}
    </button>
  ),
}));

vi.mock('../KeyboardShortcutsHelp', () => ({
  default: ({ open, onOpenChange }) =>
    open ? (
      <div data-testid="kb-help">
        <button onClick={() => onOpenChange(false)}>close-help</button>
      </div>
    ) : null,
}));

describe('DocumentControls keyboard and validation branches', () => {
  const onZoomIn = vi.fn();
  const onZoomOut = vi.fn();
  const onDownload = vi.fn();
  const onPageChange = vi.fn();

  beforeEach(() => {
    onZoomIn.mockReset();
    onZoomOut.mockReset();
    onDownload.mockReset();
    onPageChange.mockReset();
  });

  it('opens help with ? and closes with escape in page input', () => {
    const { container } = render(
      <DocumentControls
        zoom={100}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onDownload={onDownload}
        currentPage={1}
        totalPages={3}
        onPageChange={onPageChange}
      />
    );

    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByTestId('kb-help')).toBeInTheDocument();

    const input = screen.getByLabelText('Go to page number');
    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveValue('');
    expect(container).toBeInTheDocument();
  });

  it('handles page validation boundaries and keyboard page movement', () => {
    render(
      <DocumentControls
        zoom={120}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onDownload={onDownload}
        currentPage={2}
        totalPages={4}
        onPageChange={onPageChange}
      />
    );

    const input = screen.getByLabelText('Go to page number');

    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getAllByText('Page number must be at least 1').length).toBeGreaterThan(0);

    fireEvent.change(input, { target: { value: '10' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getAllByText('Page number cannot exceed 4').length).toBeGreaterThan(0);

    fireEvent.keyDown(window, { key: 'PageUp' });
    fireEvent.keyDown(window, { key: 'PageDown' });
    fireEvent.keyDown(window, { key: 'Home' });
    fireEvent.keyDown(window, { key: 'End' });
    expect(onPageChange).toHaveBeenCalled();
  });

  it('handles zoom keyboard shortcuts including ctrl+0 reset path', () => {
    const setTimeoutSpy = vi.spyOn(global, 'setTimeout').mockImplementation((fn) => {
      fn();
      return 0;
    });

    render(
      <DocumentControls
        zoom={80}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onDownload={onDownload}
      />
    );

    fireEvent.keyDown(window, { key: '+', ctrlKey: true });
    fireEvent.keyDown(window, { key: '-', ctrlKey: true });
    fireEvent.keyDown(window, { key: '=', ctrlKey: true });
    fireEvent.keyDown(window, { key: '0', ctrlKey: true });

    expect(onZoomIn).toHaveBeenCalled();
    expect(onZoomOut).toHaveBeenCalled();

    setTimeoutSpy.mockRestore();
  });

  it('blurs page input when Enter is pressed with empty input', () => {
    const blurSpy = vi.spyOn(HTMLElement.prototype, 'blur').mockImplementation(() => {});

    render(
      <DocumentControls
        zoom={100}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onDownload={onDownload}
        currentPage={1}
        totalPages={3}
        onPageChange={onPageChange}
      />
    );

    const input = screen.getByLabelText('Go to page number');
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(blurSpy).toHaveBeenCalled();
    blurSpy.mockRestore();
  });

  it('selects DOCX format and triggers DOCX download action', async () => {
    const onDownloadPdf = vi.fn();
    const onDownloadDocx = vi.fn();

    render(
      <DocumentControls
        zoom={100}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        showFormatSelector={true}
        onDownloadPdf={onDownloadPdf}
        onDownloadDocx={onDownloadDocx}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Download document/i }));
    const menuItem = await waitFor(() => screen.getByText('Download as DOCX'));
    fireEvent.click(menuItem);

    expect(onDownloadDocx).toHaveBeenCalledTimes(1);
    expect(onDownloadPdf).not.toHaveBeenCalled();
  });
});
