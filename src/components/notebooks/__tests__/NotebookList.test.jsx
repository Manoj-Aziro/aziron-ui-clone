import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NotebookList } from '../NotebookList';

// Mock child components
vi.mock('../UploadDialog', () => ({
  UploadDialog: ({ open, onOpenChange, onUploaded }) =>
    open ? (
      <div data-testid="upload-dialog">
        <button
          onClick={() => {
            onUploaded();
          }}
        >
          Upload
        </button>
        <button onClick={() => onOpenChange(false)}>Cancel</button>
      </div>
    ) : null,
}));

vi.mock('../DeleteNotebookDialog', () => ({
  DeleteNotebookDialog: ({ open, onOpenChange, notebookName, onDeleted }) =>
    open ? (
      <div data-testid="delete-dialog">
        <div>Delete {notebookName}?</div>
        <button
          onClick={() => {
            onDeleted();
          }}
        >
          Confirm Delete
        </button>
        <button onClick={() => onOpenChange(false)}>Cancel Delete</button>
      </div>
    ) : null,
}));

// Mock UI components
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, ...props }) => (
    <button onClick={onClick} {...props}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (props) => <div data-testid="skeleton" {...props} />,
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  FileCode2: (props) => <svg data-testid="file-icon" {...props} />,
  Trash2: (props) => <svg data-testid="trash-icon" {...props} />,
  Pencil: (props) => <svg data-testid="pencil-icon" {...props} />,
}));

const defaultProps = {
  notebooks: [],
  loading: false,
  selectedName: null,
  onSelect: vi.fn(),
  onRefresh: vi.fn(),
  onEditInJupyter: vi.fn(),
  onDeleted: vi.fn(),
};

const mockNotebooks = [
  { name: 'notebook1.ipynb', size_bytes: 1024 },
  { name: 'notebook2.py', size_bytes: 2048 },
  { name: 'large-notebook.ipynb', size_bytes: 1048576 },
];

describe('NotebookList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders the header with title', () => {
      render(<NotebookList {...defaultProps} />);
      expect(screen.getByText('Notebooks')).toBeInTheDocument();
    });

    it('renders upload button', () => {
      render(<NotebookList {...defaultProps} />);
      expect(screen.getByText('+ Upload')).toBeInTheDocument();
    });

    it('displays loading skeletons when loading', () => {
      render(<NotebookList {...defaultProps} loading={true} />);
      const skeletons = screen.getAllByTestId('skeleton');
      expect(skeletons).toHaveLength(3);
    });

    it('displays empty state when no notebooks', () => {
      render(<NotebookList {...defaultProps} />);
      expect(screen.getByText(/No notebooks yet/i)).toBeInTheDocument();
      expect(screen.getByText(/Upload a/i)).toBeInTheDocument();
    });

    it('displays list of notebooks when provided', () => {
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} />);
      expect(screen.getByText('notebook1.ipynb')).toBeInTheDocument();
      expect(screen.getByText('notebook2.py')).toBeInTheDocument();
      expect(screen.getByText('large-notebook.ipynb')).toBeInTheDocument();
    });
  });

  describe('File Size Formatting', () => {
    it('formats bytes correctly for small files', () => {
      render(
        <NotebookList {...defaultProps} notebooks={[{ name: 'small.py', size_bytes: 512 }]} />
      );
      expect(screen.getByText('512 B')).toBeInTheDocument();
    });

    it('formats bytes correctly for KB files', () => {
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} />);
      expect(screen.getByText('1.0 KB')).toBeInTheDocument();
      expect(screen.getByText('2.0 KB')).toBeInTheDocument();
    });

    it('formats bytes correctly for large files', () => {
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} />);
      expect(screen.getByText('1024.0 KB')).toBeInTheDocument();
    });
  });

  describe('Selection', () => {
    it('highlights selected notebook', () => {
      render(
        <NotebookList {...defaultProps} notebooks={mockNotebooks} selectedName="notebook1.ipynb" />
      );
      const listItems = screen.getAllByRole('listitem');
      expect(listItems[0].className).toContain('bg-muted');
    });

    it('does not highlight unselected notebooks', () => {
      render(
        <NotebookList {...defaultProps} notebooks={mockNotebooks} selectedName="notebook1.ipynb" />
      );
      const listItems = screen.getAllByRole('listitem');
      // Check that it doesn't have the exact 'bg-muted' class (but may have hover:bg-muted/50)
      const classNames = listItems[1].className.split(' ');
      expect(classNames).not.toContain('bg-muted');
    });

    it('calls onSelect when notebook is clicked', () => {
      const onSelect = vi.fn();
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} onSelect={onSelect} />);

      const notebook = screen.getByText('notebook1.ipynb');
      fireEvent.click(notebook);

      expect(onSelect).toHaveBeenCalledWith(mockNotebooks[0]);
    });
  });

  describe('Upload Dialog', () => {
    it('opens upload dialog when upload button is clicked', () => {
      render(<NotebookList {...defaultProps} />);

      const uploadButton = screen.getByText('+ Upload');
      fireEvent.click(uploadButton);

      expect(screen.getByTestId('upload-dialog')).toBeInTheDocument();
    });

    it('closes upload dialog and refreshes on upload', () => {
      const onRefresh = vi.fn();
      render(<NotebookList {...defaultProps} onRefresh={onRefresh} />);

      const uploadButton = screen.getByText('+ Upload');
      fireEvent.click(uploadButton);

      const uploadConfirm = screen.getByText('Upload');
      fireEvent.click(uploadConfirm);

      expect(onRefresh).toHaveBeenCalled();
      expect(screen.queryByTestId('upload-dialog')).not.toBeInTheDocument();
    });

    it('closes upload dialog when cancel is clicked', () => {
      render(<NotebookList {...defaultProps} />);

      const uploadButton = screen.getByText('+ Upload');
      fireEvent.click(uploadButton);

      const cancelButton = screen.getByText('Cancel');
      fireEvent.click(cancelButton);

      expect(screen.queryByTestId('upload-dialog')).not.toBeInTheDocument();
    });
  });

  describe('Edit in JupyterLab', () => {
    it('renders edit button for each notebook', () => {
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} />);
      const editButtons = screen.getAllByTestId('pencil-icon');
      expect(editButtons).toHaveLength(3);
    });

    it('calls onEditInJupyter when edit button is clicked', () => {
      const onEditInJupyter = vi.fn();
      render(
        <NotebookList
          {...defaultProps}
          notebooks={mockNotebooks}
          onEditInJupyter={onEditInJupyter}
        />
      );

      const editButtons = screen.getAllByTestId('pencil-icon');
      fireEvent.click(editButtons[0]);

      expect(onEditInJupyter).toHaveBeenCalledWith(mockNotebooks[0]);
    });

    it('does not trigger onSelect when edit button is clicked', () => {
      const onSelect = vi.fn();
      const onEditInJupyter = vi.fn();
      render(
        <NotebookList
          {...defaultProps}
          notebooks={mockNotebooks}
          onSelect={onSelect}
          onEditInJupyter={onEditInJupyter}
        />
      );

      const editButtons = screen.getAllByTestId('pencil-icon');
      fireEvent.click(editButtons[0]);

      expect(onEditInJupyter).toHaveBeenCalled();
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('handles missing onEditInJupyter callback gracefully', () => {
      render(
        <NotebookList {...defaultProps} notebooks={mockNotebooks} onEditInJupyter={undefined} />
      );

      const editButtons = screen.getAllByTestId('pencil-icon');
      expect(() => fireEvent.click(editButtons[0])).not.toThrow();
    });
  });

  describe('Delete Functionality', () => {
    it('renders delete button for each notebook', () => {
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} />);
      const deleteButtons = screen.getAllByTestId('trash-icon');
      expect(deleteButtons).toHaveLength(3);
    });

    it('opens delete dialog when delete button is clicked', () => {
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} />);

      const deleteButtons = screen.getAllByTestId('trash-icon');
      fireEvent.click(deleteButtons[0]);

      expect(screen.getByTestId('delete-dialog')).toBeInTheDocument();
      expect(screen.getByText('Delete notebook1.ipynb?')).toBeInTheDocument();
    });

    it('does not trigger onSelect when delete button is clicked', () => {
      const onSelect = vi.fn();
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} onSelect={onSelect} />);

      const deleteButtons = screen.getAllByTestId('trash-icon');
      fireEvent.click(deleteButtons[0]);

      expect(onSelect).not.toHaveBeenCalled();
    });

    it('calls onDeleted and onRefresh when deletion is confirmed', () => {
      const onDeleted = vi.fn();
      const onRefresh = vi.fn();
      render(
        <NotebookList
          {...defaultProps}
          notebooks={mockNotebooks}
          onDeleted={onDeleted}
          onRefresh={onRefresh}
        />
      );

      const deleteButtons = screen.getAllByTestId('trash-icon');
      fireEvent.click(deleteButtons[1]);

      const confirmButton = screen.getByText('Confirm Delete');
      fireEvent.click(confirmButton);

      expect(onDeleted).toHaveBeenCalledWith('notebook2.py');
      expect(onRefresh).toHaveBeenCalled();
    });

    it('closes delete dialog when cancel is clicked', () => {
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} />);

      const deleteButtons = screen.getAllByTestId('trash-icon');
      fireEvent.click(deleteButtons[0]);

      const cancelButton = screen.getByText('Cancel Delete');
      fireEvent.click(cancelButton);

      expect(screen.queryByTestId('delete-dialog')).not.toBeInTheDocument();
    });

    it('handles missing onDeleted callback gracefully', () => {
      render(
        <NotebookList
          {...defaultProps}
          notebooks={mockNotebooks}
          onDeleted={undefined}
          onRefresh={vi.fn()}
        />
      );

      const deleteButtons = screen.getAllByTestId('trash-icon');
      fireEvent.click(deleteButtons[0]);

      const confirmButton = screen.getByText('Confirm Delete');
      expect(() => fireEvent.click(confirmButton)).not.toThrow();
    });
  });

  describe('Icons', () => {
    it('renders file icon for each notebook', () => {
      render(<NotebookList {...defaultProps} notebooks={mockNotebooks} />);
      const fileIcons = screen.getAllByTestId('file-icon');
      expect(fileIcons).toHaveLength(3);
    });
  });
});
