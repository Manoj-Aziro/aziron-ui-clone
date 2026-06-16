import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KhubForm from '../kh-form';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    tableData: [],
    resource: null,
    isLoading: false,
    isModalOpen: 'add',
    tabValue: 'form',
  },
  handleSubmit: vi.fn((e) => e.preventDefault()),
  ingestCloudFiles: vi.fn((a) => ({ type: 'ingestCloudFiles', payload: a })),
  setTabValue: vi.fn((v) => ({ type: 'setTabValue', payload: v })),
  ingestShouldReject: false,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => (action) => {
    mocks.dispatch(action);
    return {
      unwrap: () =>
        action?.type === 'ingestCloudFiles' && mocks.ingestShouldReject
          ? Promise.reject('fail')
          : Promise.resolve({}),
    };
  },
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  ingestCloudFiles: (...a) => mocks.ingestCloudFiles(...a),
  setTabValue: (...a) => mocks.setTabValue(...a),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, fallback) => fallback,
  }),
}));

vi.mock('../utils/form-utils', () => ({
  handleSubmit: (...args) => mocks.handleSubmit(...args),
}));

vi.mock('../comp/tabs-list', () => ({
  tabsList: [{ val: 'upload' }, { val: 'files-list' }, { val: 'form' }, { val: 'edit-list' }],
}));

vi.mock('@/components/ui/dialog', () => ({
  DialogClose: ({ children }) => <div>{children}</div>,
  DialogFooter: ({ children }) => <div>{children}</div>,
}));

describe('KhubForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.ingestShouldReject = false;
    mocks.handleSubmit = vi.fn((e) => e.preventDefault());
    mocks.selectorState = {
      tableData: [],
      resource: null,
      isLoading: false,
      isModalOpen: 'add',
      tabValue: 'form',
    };
  });

  it('submits via handleSubmit wrapper with current data', () => {
    const { container } = render(<KhubForm />);

    fireEvent.submit(container.querySelector('form'));

    expect(mocks.handleSubmit).toHaveBeenCalled();
  });

  it('renders update mode and loading text in edit mode', () => {
    mocks.selectorState = {
      tableData: [],
      resource: { name: 'Hub A', description: 'Desc A' },
      isLoading: true,
      isModalOpen: 'edit',
      tabValue: 'form',
    };

    render(<KhubForm />);

    expect(screen.getByDisplayValue('Hub A')).toBeInTheDocument();
    expect(screen.getByText('Updating...')).toBeInTheDocument();
  });

  it('dispatches previous tab on Back click', () => {
    render(<KhubForm />);

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('uses previousTab on Back click when present', () => {
    mocks.selectorState = {
      tableData: [],
      resource: null,
      isLoading: false,
      isModalOpen: 'add',
      tabValue: 'form',
      previousTab: 'cloud-files',
    };

    render(<KhubForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(mocks.setTabValue).toHaveBeenCalledWith('cloud-files');
  });

  it('ingests pending cloud files after creating a new hub', async () => {
    mocks.handleSubmit = vi.fn(() => Promise.resolve('new-db-1'));
    mocks.selectorState = {
      tableData: [],
      resource: null,
      isLoading: false,
      isModalOpen: 'add',
      tabValue: 'form',
      selectedCloudItems: [{ id: 'f1' }],
      selectedConnection: { id: 'conn-1' },
    };

    const { container } = render(<KhubForm />);
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(mocks.ingestCloudFiles).toHaveBeenCalledWith(
        expect.objectContaining({ vectorDBId: 'new-db-1', connectionId: 'conn-1' })
      );
    });
  });

  it('clamps Back to the first tab when already on the first tab', () => {
    mocks.selectorState = {
      tableData: [],
      resource: null,
      isLoading: false,
      isModalOpen: 'add',
      tabValue: 'upload', // index 0
    };
    render(<KhubForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(mocks.setTabValue).toHaveBeenCalledWith('upload');
  });

  it('does not ingest when a hub is created but no cloud items are pending', async () => {
    mocks.handleSubmit = vi.fn(() => Promise.resolve('db-x'));
    mocks.selectorState = {
      tableData: [],
      resource: null,
      isLoading: false,
      isModalOpen: 'add',
      tabValue: 'form',
      selectedCloudItems: [],
      selectedConnection: null,
    };
    const { container } = render(<KhubForm />);
    fireEvent.submit(container.querySelector('form'));
    await waitFor(() => {
      expect(mocks.handleSubmit).toHaveBeenCalled();
    });
    expect(mocks.ingestCloudFiles).not.toHaveBeenCalled();
  });

  it('swallows ingest failures (non-fatal) after hub creation', async () => {
    mocks.handleSubmit = vi.fn(() => Promise.resolve('new-db-2'));
    mocks.ingestShouldReject = true;
    mocks.selectorState = {
      tableData: [],
      resource: null,
      isLoading: false,
      isModalOpen: 'add',
      tabValue: 'form',
      selectedCloudItems: [{ id: 'f1' }],
      selectedConnection: { id: 'conn-1' },
    };

    const { container } = render(<KhubForm />);
    // Should not throw despite the rejected ingest thunk.
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(mocks.ingestCloudFiles).toHaveBeenCalled();
    });
  });
});
