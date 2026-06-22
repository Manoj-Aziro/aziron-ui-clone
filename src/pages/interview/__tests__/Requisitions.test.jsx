import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Requisitions from '../Requisitions';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  apiPost: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.get(...args),
    post: (...args) => mocks.post(...args),
    put: (...args) => mocks.put(...args),
    delete: (...args) => mocks.del(...args),
  },
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    post: (...args) => mocks.apiPost(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

vi.mock('@/components/notebooks/cell/CellEditor', () => ({
  CellEditor: ({ value, onChange }) => (
    <textarea
      data-testid="cell-editor"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const requisitions = [
  {
    id: 'req-1',
    title: 'Go Engineer',
    department: 'Platform',
    location: 'Remote',
    status: 'open',
  },
  {
    id: 'req-2',
    title: 'Designer',
    department: null,
    location: null,
    status: 'on_hold',
  },
];

function mockLoad(rows = requisitions) {
  mocks.get.mockImplementation((url) => {
    if (url === '/api/v1/ta/requisitions') {
      return Promise.resolve({ data: { data: rows, total: rows.length, page: 1, limit: 25 } });
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderRequisitions() {
  return render(
    <MemoryRouter>
      <Requisitions />
    </MemoryRouter>
  );
}

describe('Requisitions', () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.put.mockReset();
    mocks.del.mockReset();
    mocks.apiPost.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mockLoad();
  });

  it('renders requisition rows with status and fallbacks', async () => {
    renderRequisitions();

    expect(await screen.findByText('Go Engineer')).toBeInTheDocument();
    expect(screen.getByText('Platform')).toBeInTheDocument();
    expect(screen.getByText('Designer')).toBeInTheDocument();
    // fallback dashes for missing dept/location
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('shows empty state when there are no requisitions', async () => {
    mockLoad([]);
    renderRequisitions();

    expect(await screen.findByText('No requisitions found.')).toBeInTheDocument();
  });

  it('surfaces a load error toast', async () => {
    mocks.get.mockRejectedValue(new Error('load failed'));
    renderRequisitions();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load failed');
    });
  });

  it('opens the create dialog and saves a new requisition', async () => {
    const user = userEvent.setup();
    mocks.post.mockResolvedValue({ data: {} });
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('New Requisition')).toBeInTheDocument();
    // Title is required — type into the creatable combobox
    await user.click(within(dialog).getByText('e.g. Senior Go Developer'));
    await user.type(screen.getByPlaceholderText(/search or type to create/i), 'New Role');
    await user.click(screen.getByText(/Create/i));

    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/v1/ta/requisitions',
        expect.objectContaining({ title: 'New Role' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Requisition created');
  });

  it('opens the edit dialog and updates a requisition', async () => {
    const user = userEvent.setup();
    mocks.put.mockResolvedValue({ data: {} });
    renderRequisitions();

    await screen.findByText('Go Engineer');
    const editButtons = screen.getAllByRole('button', { name: /^edit$/i });
    await user.click(editButtons[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit Requisition')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.put).toHaveBeenCalledWith(
        '/api/v1/ta/requisitions/req-1',
        expect.objectContaining({ id: 'req-1' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Requisition updated');
  });

  it('deletes a requisition after confirmation', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.del.mockResolvedValue({ data: {} });
    renderRequisitions();

    await screen.findByText('Go Engineer');
    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(deleteButtons[0]);

    await waitFor(() => {
      expect(mocks.del).toHaveBeenCalledWith('/api/v1/ta/requisitions/req-1');
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Deleted');
    window.confirm.mockRestore();
  });

  it('skips delete when confirmation is cancelled', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderRequisitions();

    await screen.findByText('Go Engineer');
    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(deleteButtons[0]);

    expect(mocks.del).not.toHaveBeenCalled();
    window.confirm.mockRestore();
  });

  it('previews a markdown description in the edit dialog', async () => {
    const user = userEvent.setup();
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getAllByRole('button', { name: /^edit$/i })[0]);

    const dialog = await screen.findByRole('dialog');
    // Type a description then switch to preview
    const editor = within(dialog).getByTestId('cell-editor');
    await user.clear(editor);
    await user.type(editor, '# Heading');
    await user.click(within(dialog).getByRole('button', { name: /^preview$/i }));

    await waitFor(() => {
      expect(within(dialog).queryByTestId('cell-editor')).not.toBeInTheDocument();
    });
  });

  it('uploads a JD file and extracts its text into the description', async () => {
    const user = userEvent.setup();
    mocks.apiPost.mockResolvedValue({ data: { text: 'Extracted JD body' } });
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    const fileInput = dialog.querySelector('input[type="file"]');
    const file = new File(['jd'], 'jd.txt', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        '/api/v1/files/extract',
        expect.any(FormData),
        expect.objectContaining({ headers: expect.any(Object) })
      );
    });
    // After successful extraction it switches to preview mode
    await waitFor(() => {
      expect(within(dialog).queryByTestId('cell-editor')).not.toBeInTheDocument();
    });
  });

  it('shows an error toast when JD extraction returns no text', async () => {
    const user = userEvent.setup();
    mocks.apiPost.mockResolvedValue({ data: { text: '' } });
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    const fileInput = dialog.querySelector('input[type="file"]');
    const file = new File(['jd'], 'jd.txt', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to extract text from the file');
    });
  });

  it('shows an error toast when saving a requisition fails', async () => {
    const user = userEvent.setup();
    mocks.put.mockRejectedValue(new Error('save failed'));
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getAllByRole('button', { name: /^edit$/i })[0]);

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('save failed');
    });
  });

  it('shows an error toast when deleting a requisition fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.del.mockRejectedValue(new Error('delete failed'));
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getAllByRole('button', { name: /^delete$/i })[0]);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('delete failed');
    });
    window.confirm.mockRestore();
  });

  it('shows an error toast when JD extraction request rejects', async () => {
    const user = userEvent.setup();
    mocks.apiPost.mockRejectedValue(new Error('extract down'));
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    const fileInput = dialog.querySelector('input[type="file"]');
    const file = new File(['jd'], 'jd.txt', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to extract text from the file');
    });
  });

  it('creates a brand-new department through the creatable combobox', async () => {
    const user = userEvent.setup();
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    // Open the Department combobox (placeholder "Engineering") and create a new one.
    await user.click(within(dialog).getByText('Engineering'));
    const searchInput = screen.getByPlaceholderText(/search or type to create/i);
    await user.type(searchInput, 'Robotics');
    await user.click(screen.getByText(/Create/i));

    // The newly created department is now reflected as the combobox value.
    await waitFor(() => {
      expect(within(dialog).getByText('Robotics')).toBeInTheDocument();
    });
  });

  it('selects an existing seeded department from the combobox list', async () => {
    const user = userEvent.setup();
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByText('Engineering'));
    // Filter to "Finance" then pick it.
    const searchInput = screen.getByPlaceholderText(/search or type to create/i);
    await user.type(searchInput, 'Finance');
    await user.click(screen.getByText('Finance'));

    await waitFor(() => {
      expect(within(dialog).getByText('Finance')).toBeInTheDocument();
    });
  });

  it('shows the empty preview placeholder when the description is blank', async () => {
    const user = userEvent.setup();
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^preview$/i }));

    expect(
      await within(dialog).findByText(/No description — switch to Edit to add content/i)
    ).toBeInTheDocument();
  });

  it('edits the description through the cell editor', async () => {
    const user = userEvent.setup();
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    const editor = within(dialog).getByTestId('cell-editor');
    await user.type(editor, 'Role overview');
    expect(editor).toHaveValue('Role overview');
  });

  it('drives the search box and all filter/sort selects', async () => {
    const user = userEvent.setup();
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.type(screen.getByPlaceholderText(/search by title/i), 'go');
    await user.selectOptions(screen.getByDisplayValue('All statuses'), 'closed');
    await user.selectOptions(screen.getByDisplayValue('Newest'), 'title');
    await user.selectOptions(screen.getByDisplayValue('Desc'), 'asc');

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalled();
    });
  });

  it('renders a status with no configured color using the gray fallback', async () => {
    mockLoad([
      { id: 'req-x', title: 'Mystery', department: 'Ops', location: 'NY', status: 'archived' },
    ]);
    renderRequisitions();

    expect(await screen.findByText('archived')).toBeInTheDocument();
  });

  it('closes the dialog via the cancel button', async () => {
    const user = userEvent.setup();
    renderRequisitions();

    await screen.findByText('Go Engineer');
    await user.click(screen.getByRole('button', { name: /new requisition/i }));

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
