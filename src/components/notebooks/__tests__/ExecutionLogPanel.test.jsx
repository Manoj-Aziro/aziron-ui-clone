import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ExecutionLogPanel } from '../ExecutionLogPanel';

vi.mock('lucide-react', () => ({
  Copy: (props) => <svg data-testid="copy-icon" {...props} />,
  Check: (props) => <svg data-testid="check-icon" {...props} />,
  Download: (props) => <svg data-testid="download-icon" {...props} />,
  FileText: (props) => <svg data-testid="filetext-icon" {...props} />,
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { toast } from 'sonner';

describe('ExecutionLogPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows empty state when run has no stdout', () => {
    render(<ExecutionLogPanel run={{ id: 'abc', stdout: '' }} />);
    expect(screen.getByText('No combined log recorded for this run.')).toBeInTheDocument();
  });

  it('shows empty state when run is null', () => {
    render(<ExecutionLogPanel run={null} />);
    expect(screen.getByText('No combined log recorded for this run.')).toBeInTheDocument();
  });

  it('renders log content', () => {
    render(<ExecutionLogPanel run={{ id: 'run-123', stdout: 'Hello World' }} />);
    expect(screen.getByText('Hello World')).toBeInTheDocument();
  });

  it('displays file size in KB', () => {
    const stdout = 'x'.repeat(2048);
    render(<ExecutionLogPanel run={{ id: 'a', stdout }} />);
    expect(screen.getByText('2.0 KB')).toBeInTheDocument();
  });

  it('renders header with label', () => {
    render(<ExecutionLogPanel run={{ id: 'a', stdout: 'log' }} />);
    expect(screen.getByText('Execution log')).toBeInTheDocument();
  });

  it('copy button is disabled when log is empty', () => {
    render(<ExecutionLogPanel run={{ id: 'a', stdout: '' }} />);
    expect(screen.getByTitle('Copy full log')).toBeDisabled();
  });

  it('download button is disabled when log is empty', () => {
    render(<ExecutionLogPanel run={{ id: 'a', stdout: '' }} />);
    const btn = screen.getByText('Download').closest('button');
    expect(btn).toBeDisabled();
  });

  it('copies log to clipboard on copy click', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ExecutionLogPanel run={{ id: 'r1', stdout: 'some log' }} />);
    fireEvent.click(screen.getByTitle('Copy full log'));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('some log');
    });
    expect(toast.success).toHaveBeenCalledWith('Log copied to clipboard');
  });

  it('shows error toast when copy fails', async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) },
    });

    render(<ExecutionLogPanel run={{ id: 'r1', stdout: 'log' }} />);
    fireEvent.click(screen.getByTitle('Copy full log'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Copy failed');
    });
  });

  it('downloads log file on download click', () => {
    const createObjectURL = vi.fn(() => 'blob:url');
    const revokeObjectURL = vi.fn();
    global.URL.createObjectURL = createObjectURL;
    global.URL.revokeObjectURL = revokeObjectURL;

    const clickMock = vi.fn();
    const removeMock = vi.fn();
    const fakeAnchor = { href: '', download: '', click: clickMock, remove: removeMock };

    render(<ExecutionLogPanel run={{ id: 'abc-def-1234-5678', stdout: 'data' }} />);

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'a') return fakeAnchor;
      return originalCreateElement(tag);
    });
    vi.spyOn(document.body, 'appendChild').mockImplementation((el) => el);

    const btn = screen.getByText('Download').closest('button');
    fireEvent.click(btn);

    expect(createObjectURL).toHaveBeenCalled();
    expect(clickMock).toHaveBeenCalled();
    expect(removeMock).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:url');

    vi.restoreAllMocks();
  });

  it('shows truncation notice for large logs', () => {
    const stdout = 'x'.repeat(60000);
    render(<ExecutionLogPanel run={{ id: 'a', stdout }} />);
    expect(screen.getByText(/earlier chars hidden/)).toBeInTheDocument();
    expect(screen.getByText(/showing last 49 KB/)).toBeInTheDocument();
  });

  it('uses shortId from run id in download title', () => {
    render(<ExecutionLogPanel run={{ id: 'aaaa-bbbb-cccc-dddd1234', stdout: 'log' }} />);
    const btn = screen.getByText('Download').closest('button');
    expect(btn.title).toContain('dddd1234');
  });
});
