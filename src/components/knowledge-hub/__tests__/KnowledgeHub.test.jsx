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
});
