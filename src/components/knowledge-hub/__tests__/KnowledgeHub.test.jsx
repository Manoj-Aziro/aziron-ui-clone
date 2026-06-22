import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KnowledgeHubInitial from '../KnowledgeHub';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    tableData: [],
    isModalOpen: false,
    tabValue: 'upload',
    selectedHubs: [],
  },
  deleteKnowledgeHub: vi.fn(),
  handleInput: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

vi.mock('../comp/tabs-list', () => ({
  tabsList: [
    { val: 'upload', comp: 'UploadTab' },
    { val: 'files-list', comp: 'FilesTab' },
  ],
}));

vi.mock('../comp/const', () => ({
  deleteKnowledgeHub: (...args) => mocks.deleteKnowledgeHub(...args),
}));

vi.mock('../utils/form-utils', () => ({
  handleInput: (...args) => mocks.handleInput(...args),
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: (...args) => mocks.invalidateQueries(...args),
  },
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose, confirmText }) =>
    open ? (
      <div>
        <button onClick={onConfirm}>confirm-delete</button>
        <button onClick={() => onClose(false)}>close-confirm</button>
        <span>{confirmText}</span>
      </div>
    ) : null,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, onOpenChange }) => (
    <div>
      <button onClick={() => onOpenChange?.(false)}>close-dialog</button>
      {children}
    </div>
  ),
  DialogTrigger: ({ children }) => <>{children}</>,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
}));

describe('KnowledgeHubInitial', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = {
      tableData: [],
      isModalOpen: false,
      tabValue: 'upload',
      selectedHubs: [],
    };
  });

  it('opens add flow when no selected hubs', () => {
    render(<KnowledgeHubInitial />);

    fireEvent.click(screen.getByRole('button', { name: /Add Knowledge Hub/i }));

    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('supports bulk delete confirm flow for selected hubs', async () => {
    mocks.selectorState.selectedHubs = [{ id: 'id1' }, { id: 'id2' }];
    mocks.deleteKnowledgeHub.mockResolvedValue({});

    render(<KnowledgeHubInitial />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByText('confirm-delete'));

    await waitFor(() => {
      expect(mocks.deleteKnowledgeHub).toHaveBeenCalledTimes(2);
    });
  });

  it('renders modal-only mode without title button', () => {
    render(<KnowledgeHubInitial modalOnly />);

    expect(screen.queryByText('Create Knowledge Hub')).not.toBeInTheDocument();
    expect(screen.getByText('UploadTab')).toBeInTheDocument();
  });

  it('invalidates queries when dialog closes', () => {
    render(<KnowledgeHubInitial modalOnly />);

    fireEvent.click(screen.getByText('close-dialog'));
    expect(mocks.invalidateQueries).toHaveBeenCalled();
  });

  it('renders intro copy and create icon when not a title button', () => {
    render(<KnowledgeHubInitial isTitleBtn={false} />);

    expect(
      screen.getByText(/Create your first Knowledge Hub/)
    ).toBeInTheDocument();
  });

  it('forwards file picker changes to handleInput', () => {
    render(<KnowledgeHubInitial modalOnly />);

    const fileInput = document.getElementById('k-h-upload');
    fireEvent.change(fileInput, { target: { files: [] } });

    expect(mocks.handleInput).toHaveBeenCalled();
  });

  it('clicks the dialog trigger create button when not modal-only', () => {
    render(<KnowledgeHubInitial isTitleBtn={false} />);

    fireEvent.click(screen.getByRole('button', { name: /Add Knowledge Hub/i }));
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('closes the confirm dialog when not deleting', async () => {
    mocks.selectorState.selectedHubs = [{ id: 'id1' }];

    render(<KnowledgeHubInitial />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByText('close-confirm'));

    // confirm dialog is dismissed
    expect(screen.queryByText('confirm-delete')).not.toBeInTheDocument();
  });

  it('short-circuits bulk delete when no valid ids are selected', async () => {
    mocks.selectorState.selectedHubs = [{ id: null }, {}];

    render(<KnowledgeHubInitial />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByText('confirm-delete'));

    await waitFor(() => {
      expect(mocks.deleteKnowledgeHub).not.toHaveBeenCalled();
    });
  });

  it('toggles the main-page dialog and forwards its file input', () => {
    mocks.selectorState.isModalOpen = 'add';
    render(<KnowledgeHubInitial />);

    // bottom dialog onOpenChange (main, non-modal page)
    const closeButtons = screen.getAllByText('close-dialog');
    fireEvent.click(closeButtons[closeButtons.length - 1]);
    expect(mocks.dispatch).toHaveBeenCalled();

    // file input change on the main-page dialog
    const fileInput = document.getElementById('k-h-upload');
    fireEvent.change(fileInput, { target: { files: [] } });
    expect(mocks.handleInput).toHaveBeenCalled();
  });

  it('opens the confirm dialog but ignores close while bulk deleting', async () => {
    mocks.selectorState.selectedHubs = [{ id: 'id1' }];
    // make deleteKnowledgeHub hang so isBulkDeleting stays true momentarily
    let resolveDelete;
    mocks.deleteKnowledgeHub.mockReturnValue(
      new Promise((res) => {
        resolveDelete = res;
      })
    );

    render(<KnowledgeHubInitial />);
    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByText('confirm-delete'));

    // while deleting, the close handler should be a no-op (dialog stays)
    fireEvent.click(screen.getByText('close-confirm'));
    expect(screen.getByText('confirm-delete')).toBeInTheDocument();

    resolveDelete?.({});
    await waitFor(() => expect(mocks.deleteKnowledgeHub).toHaveBeenCalled());
  });
});
