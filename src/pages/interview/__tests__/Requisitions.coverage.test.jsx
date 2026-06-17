import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import Requisitions from '../Requisitions';

const mocks = vi.hoisted(() => ({
  iGet: vi.fn(),
  iPost: vi.fn(),
  iPut: vi.fn(),
  iDelete: vi.fn(),
  apiPost: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.iGet(...args),
    post: (...args) => mocks.iPost(...args),
    put: (...args) => mocks.iPut(...args),
    delete: (...args) => mocks.iDelete(...args),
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

// Mock the codemirror-backed editor with a simple textarea so onChange works.
vi.mock('@/components/notebooks/cell/CellEditor', () => ({
  CellEditor: ({ value, onChange }) => (
    <textarea
      data-testid="cell-editor"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const REQS = [
  {
    id: 'r1',
    title: 'Senior Go Developer',
    department: 'Engineering',
    location: 'Remote',
    status: 'open',
  },
  {
    id: 'r2',
    title: 'Recruiter',
    department: '',
    location: '',
    status: 'on_hold',
  },
];

function mockLoad(rows = REQS, meta = {}) {
  mocks.iGet.mockResolvedValue({
    data: {
      data: rows,
      total: meta.total ?? rows.length,
      page: meta.page ?? 1,
      limit: meta.limit ?? 25,
    },
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <Requisitions />
    </MemoryRouter>
  );
}

async function openCreateDialog(user) {
  await user.click(screen.getByRole('button', { name: /new requisition/i }));
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByText('New Requisition');
  return dialog;
}

describe('Requisitions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLoad();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads and renders the requisitions table', async () => {
    renderPage();

    expect(await screen.findByText('Senior Go Developer')).toBeInTheDocument();
    expect(screen.getByText('Recruiter')).toBeInTheDocument();
    // empty department/location render as em dash
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
    // status label has underscore replaced by space (rendered in a span badge)
    expect(
      screen.getByText('on hold', { selector: 'span' })
    ).toBeInTheDocument();
    expect(screen.getByText('open', { selector: 'span' })).toBeInTheDocument();

    expect(mocks.iGet).toHaveBeenCalledWith(
      '/api/v1/ta/requisitions',
      expect.objectContaining({
        params: expect.objectContaining({
          page: 1,
          sort_by: 'created_at',
          sort_dir: 'desc',
        }),
      })
    );
  });

  it('shows empty state when no requisitions returned', async () => {
    mockLoad([], { total: 0 });
    renderPage();
    expect(await screen.findByText('No requisitions found.')).toBeInTheDocument();
  });

  it('shows an error toast when loading fails', async () => {
    mocks.iGet.mockRejectedValue({ response: { data: { message: 'boom' } } });
    renderPage();
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('boom'));
  });

  it('updates search and reloads with query param', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Senior Go Developer');

    const searchInput = screen.getByPlaceholderText('Search by title or department...');
    await user.type(searchInput, 'Go');

    await waitFor(() =>
      expect(mocks.iGet).toHaveBeenLastCalledWith(
        '/api/v1/ta/requisitions',
        expect.objectContaining({
          params: expect.objectContaining({ q: 'Go', page: 1 }),
        })
      )
    );
  });

  it('changes status filter, sort field and sort direction', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Senior Go Developer');

    // the first select is the status filter, second sort_by, third sort_dir
    const selects = screen.getAllByRole('combobox');
    await user.selectOptions(selects[0], 'closed');
    await waitFor(() =>
      expect(mocks.iGet).toHaveBeenLastCalledWith(
        '/api/v1/ta/requisitions',
        expect.objectContaining({ params: expect.objectContaining({ status: 'closed' }) })
      )
    );

    // second select: sort_by
    await user.selectOptions(selects[1], 'title');
    await waitFor(() =>
      expect(mocks.iGet).toHaveBeenLastCalledWith(
        '/api/v1/ta/requisitions',
        expect.objectContaining({ params: expect.objectContaining({ sort_by: 'title' }) })
      )
    );

    // third select: sort_dir
    await user.selectOptions(selects[2], 'asc');
    await waitFor(() =>
      expect(mocks.iGet).toHaveBeenLastCalledWith(
        '/api/v1/ta/requisitions',
        expect.objectContaining({ params: expect.objectContaining({ sort_dir: 'asc' }) })
      )
    );
  });

  it('opens create dialog and creates a requisition', async () => {
    const user = userEvent.setup();
    mocks.iPost.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Senior Go Developer');

    const dialog = await openCreateDialog(user);
    expect(within(dialog).getByText('New Requisition')).toBeInTheDocument();

    // title is required, set via the title combobox by typing & creating
    const titleTrigger = screen.getByText('e.g. Senior Go Developer');
    await user.click(titleTrigger);
    const comboInput = screen.getByPlaceholderText('Search or type to create...');
    await user.type(comboInput, 'Backend Engineer');
    await user.click(screen.getByText(/Create/));

    // now save
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(mocks.iPost).toHaveBeenCalledWith(
        '/api/v1/ta/requisitions',
        expect.objectContaining({ title: 'Backend Engineer', status: 'open' })
      )
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Requisition created');
  });

  it('shows error toast when save fails', async () => {
    const user = userEvent.setup();
    mocks.iPost.mockRejectedValue({ response: { data: { error: 'save failed' } } });
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    await user.click(screen.getByText('e.g. Senior Go Developer'));
    await user.type(screen.getByPlaceholderText('Search or type to create...'), 'X');
    await user.click(screen.getByText(/Create/));
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('save failed'));
  });

  it('opens edit dialog and updates a requisition', async () => {
    const user = userEvent.setup();
    mocks.iPut.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Senior Go Developer');

    const editButtons = screen.getAllByRole('button', { name: /^edit$/i });
    await user.click(editButtons[0]);
    expect(await screen.findByText('Edit Requisition')).toBeInTheDocument();

    // save without changes (title already present)
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(mocks.iPut).toHaveBeenCalledWith(
        '/api/v1/ta/requisitions/r1',
        expect.objectContaining({ title: 'Senior Go Developer' })
      )
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Requisition updated');
  });

  it('deletes a requisition after confirmation', async () => {
    const user = userEvent.setup();
    mocks.iDelete.mockResolvedValue({ data: {} });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    await screen.findByText('Senior Go Developer');

    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(deleteButtons[0]);

    await waitFor(() =>
      expect(mocks.iDelete).toHaveBeenCalledWith('/api/v1/ta/requisitions/r1')
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Deleted');
  });

  it('does not delete when confirmation is cancelled', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderPage();
    await screen.findByText('Senior Go Developer');

    await user.click(screen.getAllByRole('button', { name: /^delete$/i })[0]);
    expect(mocks.iDelete).not.toHaveBeenCalled();
  });

  it('shows error toast when delete fails', async () => {
    const user = userEvent.setup();
    mocks.iDelete.mockRejectedValue(new Error('nope'));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    await screen.findByText('Senior Go Developer');

    await user.click(screen.getAllByRole('button', { name: /^delete$/i })[0]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('nope'));
  });

  it('handles JD upload that extracts text into the description', async () => {
    const user = userEvent.setup();
    mocks.apiPost.mockResolvedValue({ data: { text: '# Job Description\nDo things' } });
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    const file = new File(['hello'], 'jd.txt', { type: 'text/plain' });
    const fileInput = document.querySelector('input[type="file"]');
    await user.upload(fileInput, file);

    await waitFor(() =>
      expect(mocks.apiPost).toHaveBeenCalledWith(
        '/api/v1/files/extract',
        expect.any(FormData),
        expect.objectContaining({
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      )
    );
    // After successful extract it switches to preview mode showing parsed markdown
    await waitFor(() => expect(screen.getByText('Job Description')).toBeInTheDocument());
  });

  it('shows error toast when JD upload extracts no text', async () => {
    const user = userEvent.setup();
    mocks.apiPost.mockResolvedValue({ data: { text: '   ' } });
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    const file = new File(['hello'], 'jd.txt', { type: 'text/plain' });
    await user.upload(document.querySelector('input[type="file"]'), file);

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to extract text from the file')
    );
  });

  it('shows error toast when JD upload request throws', async () => {
    const user = userEvent.setup();
    mocks.apiPost.mockRejectedValue(new Error('network'));
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    const file = new File(['hello'], 'jd.txt', { type: 'text/plain' });
    await user.upload(document.querySelector('input[type="file"]'), file);

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to extract text from the file')
    );
  });

  it('edits the description via the editor and toggles preview modes', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    // default edit mode shows the mocked editor
    const editor = screen.getByTestId('cell-editor');
    fireEvent.change(editor, { target: { value: '## Hello world' } });

    // switch to preview -> rendered markdown
    await user.click(screen.getByRole('button', { name: /^preview$/i }));
    await waitFor(() => expect(screen.getByText('Hello world')).toBeInTheDocument());

    // switch back to edit
    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    expect(screen.getByTestId('cell-editor')).toBeInTheDocument();
  });

  it('shows the empty-description preview placeholder', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    await user.click(screen.getByRole('button', { name: /^preview$/i }));
    expect(
      screen.getByText(/No description — switch to Edit to add content./)
    ).toBeInTheDocument();
  });

  it('CreatableCombobox filters options and selects an existing one', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    // open the department combobox (placeholder Engineering)
    await user.click(screen.getByText('Engineering', { selector: 'span' }));
    const input = screen.getByPlaceholderText('Search or type to create...');

    // filter for an existing seed department
    await user.type(input, 'Finance');
    // exact match should not show a Create row; clicking selects existing
    const financeOption = await screen.findByRole('button', { name: 'Finance' });
    await user.click(financeOption);

    // department combobox now shows Finance
    expect(screen.getAllByText('Finance').length).toBeGreaterThanOrEqual(1);
  });

  it('CreatableCombobox shows no-options placeholder when list empty and query empty', async () => {
    const user = userEvent.setup();
    // load with requisitions that have no titles so titleOptions is empty
    mockLoad([{ id: 'x', title: '', department: '', location: '', status: 'open' }]);
    renderPage();
    await waitFor(() => expect(mocks.iGet).toHaveBeenCalled());

    await openCreateDialog(user);

    // title combobox: options empty
    await user.click(screen.getByText('e.g. Senior Go Developer'));
    expect(
      screen.getByText('No options. Start typing to create.')
    ).toBeInTheDocument();
  });

  it('cancels the dialog via the Cancel button', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Senior Go Developer');

    const dialog = await openCreateDialog(user);

    await user.click(within(dialog).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('paginates via the pagination footer Next button', async () => {
    const user = userEvent.setup();
    mockLoad(REQS, { total: 60, page: 1, limit: 25 });
    renderPage();
    await screen.findByText('Senior Go Developer');

    const next = screen.getByRole('button', { name: /next/i });
    await user.click(next);

    await waitFor(() =>
      expect(mocks.iGet).toHaveBeenLastCalledWith(
        '/api/v1/ta/requisitions',
        expect.objectContaining({ params: expect.objectContaining({ page: 2 }) })
      )
    );
  });

  it('edits location and status fields in the form', async () => {
    const user = userEvent.setup();
    mocks.iPost.mockResolvedValue({ data: {} });
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    // location free text input
    const locationInput = screen.getByPlaceholderText('Remote / Mumbai');
    await user.type(locationInput, 'Mumbai');
    expect(locationInput).toHaveValue('Mumbai');

    // status select inside the form (the last combobox is the form's status select)
    const selects = screen.getAllByRole('combobox');
    const formStatus = selects[selects.length - 1];
    await user.selectOptions(formStatus, 'closed');
    expect(formStatus).toHaveValue('closed');

    // give it a title then save to confirm form state flows through
    await user.click(screen.getByText('e.g. Senior Go Developer'));
    await user.type(screen.getByPlaceholderText('Search or type to create...'), 'QA Lead');
    await user.click(screen.getByText(/Create/));
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() =>
      expect(mocks.iPost).toHaveBeenCalledWith(
        '/api/v1/ta/requisitions',
        expect.objectContaining({
          title: 'QA Lead',
          location: 'Mumbai',
          status: 'closed',
        })
      )
    );
  });

  it('triggers the hidden file input via the Upload JD button', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Senior Go Developer');

    await openCreateDialog(user);

    const fileInput = document.querySelector('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput, 'click').mockImplementation(() => {});

    await user.click(screen.getByRole('button', { name: /upload jd/i }));
    expect(clickSpy).toHaveBeenCalled();
  });

  it('renders View and Edit links for each requisition', async () => {
    renderPage();
    await screen.findByText('Senior Go Developer');

    const viewLinks = screen.getAllByRole('link', { name: /view/i });
    expect(viewLinks[0]).toHaveAttribute('href', '/interview/requisitions/r1');
  });
});
