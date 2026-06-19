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

// Tag each action creator so we can assert what gets dispatched.
vi.mock('@/redux/slices/kHubSlice', () => ({
  toggleModal: (payload) => ({ type: 'kHub/toggleModal', payload }),
  setTabValue: (payload) => ({ type: 'kHub/setTabValue', payload }),
  setSelectedHubs: (payload) => ({ type: 'kHub/setSelectedHubs', payload }),
  incrementSelectionResetToken: () => ({ type: 'kHub/incrementSelectionResetToken' }),
}));

vi.mock('@/components/icons/CreateNewIcon', () => ({
  CreateNewIcon: () => <span data-testid="create-new-icon" />,
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose, confirmText, loading }) =>
    open ? (
      <div data-testid="confirm-dialog">
        <button onClick={onConfirm}>confirm-delete</button>
        <button onClick={() => onClose(false)}>close-confirm</button>
        <span data-testid="confirm-text">{confirmText}</span>
        <span data-testid="confirm-loading">{String(Boolean(loading))}</span>
      </div>
    ) : null,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open, onOpenChange }) => (
    <div data-testid="dialog" data-open={String(Boolean(open))}>
      <button onClick={() => onOpenChange?.(false)}>close-dialog</button>
      <button onClick={() => onOpenChange?.(true)}>open-dialog</button>
      {children}
    </div>
  ),
  DialogTrigger: ({ children }) => <>{children}</>,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
}));

const baseState = () => ({
  tableData: [],
  isModalOpen: false,
  tabValue: 'upload',
  selectedHubs: [],
});

describe('KnowledgeHubInitial coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = baseState();
  });

  it('renders the empty-state icon and helper text when isTitleBtn is false', () => {
    render(<KnowledgeHubInitial isTitleBtn={false} />);

    expect(screen.getByTestId('create-new-icon')).toBeInTheDocument();
    expect(
      screen.getByText(/Create your first Knowledge Hub to begin uploading/i)
    ).toBeInTheDocument();
    // isTitleBtn=false always renders the "Add" label (never the delete state).
    expect(screen.getByRole('button', { name: /Add Knowledge Hub/i })).toBeInTheDocument();
  });

  it('opens add flow (toggleModal ADD + first tab) when no hubs are selected', () => {
    render(<KnowledgeHubInitial />);

    fireEvent.click(screen.getByRole('button', { name: /Add Knowledge Hub/i }));

    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/toggleModal',
      payload: 'add',
    });
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/setTabValue',
      payload: 'upload',
    });
  });

  it('shows destructive delete state and opens confirm dialog when hubs are selected', () => {
    mocks.selectorState.selectedHubs = [{ id: 'a' }, { id: 'b' }];

    render(<KnowledgeHubInitial />);

    // destructive button shows a count of selected hubs
    const deleteBtn = screen.getByRole('button', { name: /Delete Selected \(2\)/i });
    fireEvent.click(deleteBtn);

    // confirm dialog opens and shows correct confirmText
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-text')).toHaveTextContent('Delete 2 selected');
    // toggleModal should NOT have been called for the add flow
    expect(mocks.dispatch).not.toHaveBeenCalledWith({
      type: 'kHub/toggleModal',
      payload: 'add',
    });
  });

  it('bulk delete dispatches reset actions and calls deleteKnowledgeHub per id', async () => {
    mocks.selectorState.selectedHubs = [{ id: 'id1' }, { id: 'id2' }];
    mocks.deleteKnowledgeHub.mockResolvedValue({});

    render(<KnowledgeHubInitial />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    fireEvent.click(screen.getByText('confirm-delete'));

    await waitFor(() => {
      expect(mocks.deleteKnowledgeHub).toHaveBeenCalledTimes(2);
    });
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/setSelectedHubs',
      payload: [],
    });
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/incrementSelectionResetToken',
    });
    expect(mocks.deleteKnowledgeHub).toHaveBeenCalledWith('id1');
    expect(mocks.deleteKnowledgeHub).toHaveBeenCalledWith('id2');
  });

  it('bulk delete is a no-op when selected hubs have no ids (closes confirm)', async () => {
    mocks.selectorState.selectedHubs = [{ id: null }, { foo: 'bar' }];

    render(<KnowledgeHubInitial />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByText('confirm-delete'));

    // No ids -> no delete calls, no reset dispatches, dialog closes.
    expect(mocks.deleteKnowledgeHub).not.toHaveBeenCalled();
    expect(mocks.dispatch).not.toHaveBeenCalledWith({
      type: 'kHub/incrementSelectionResetToken',
    });
    await waitFor(() => {
      expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
    });
  });

  it('confirm dialog onClose toggles confirmOpen closed when not deleting', async () => {
    mocks.selectorState.selectedHubs = [{ id: 'id1' }];

    render(<KnowledgeHubInitial />);

    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByText('close-confirm'));

    await waitFor(() => {
      expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
    });
  });

  it('non-modal main Dialog onOpenChange dispatches toggleModal with the open value', () => {
    render(<KnowledgeHubInitial />);

    // The page (non-modal) renders exactly one Dialog with the page-level onOpenChange.
    const closeBtns = screen.getAllByText('close-dialog');
    fireEvent.click(closeBtns[0]);

    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/toggleModal',
      payload: false,
    });

    const openBtns = screen.getAllByText('open-dialog');
    fireEvent.click(openBtns[0]);
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/toggleModal',
      payload: true,
    });
  });

  it('non-modal file input change calls handleInput and bumps the input key', () => {
    mocks.selectorState.tableData = [{ id: 'x', name: 'x.pdf' }];

    const { container } = render(<KnowledgeHubInitial />);

    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();

    fireEvent.change(fileInput, { target: { files: [] } });

    expect(mocks.handleInput).toHaveBeenCalledTimes(1);
    // tableData (2nd arg) is passed through to handleInput
    expect(mocks.handleInput.mock.calls[0][1]).toEqual([{ id: 'x', name: 'x.pdf' }]);
  });

  it('modalOnly mode renders only the dialog content (no page wrapper) and reacts to close', () => {
    mocks.selectorState.isModalOpen = 'add';

    render(<KnowledgeHubInitial modalOnly />);

    // page wrapper not present in modalOnly mode
    expect(screen.queryByTestId('khub-initial-page')).not.toBeInTheDocument();
    // tab content rendered
    expect(screen.getByText('UploadTab')).toBeInTheDocument();

    fireEvent.click(screen.getByText('close-dialog'));
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/toggleModal',
      payload: null,
    });
    expect(mocks.invalidateQueries).toHaveBeenCalled();
  });

  it('modalOnly dialog onOpenChange with open=true is ignored (no dispatch / no invalidate)', () => {
    render(<KnowledgeHubInitial modalOnly />);

    fireEvent.click(screen.getByText('open-dialog'));

    expect(mocks.dispatch).not.toHaveBeenCalled();
    expect(mocks.invalidateQueries).not.toHaveBeenCalled();
  });

  it('modalOnly file input change calls handleInput', () => {
    const { container } = render(<KnowledgeHubInitial modalOnly />);

    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();
    fireEvent.change(fileInput, { target: { files: [] } });

    expect(mocks.handleInput).toHaveBeenCalledTimes(1);
  });

  it('renders the active tab content inside the dialog (mapped from tabsList)', () => {
    mocks.selectorState.tabValue = 'files-list';
    render(<KnowledgeHubInitial />);

    // Radix TabsContent only renders the content matching the active value.
    expect(screen.getByText('FilesTab')).toBeInTheDocument();
  });
});
