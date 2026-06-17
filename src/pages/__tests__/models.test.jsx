import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Models from '../Models';

const mocks = vi.hoisted(() => ({
  listModels: vi.fn(),
  getModelVersions: vi.fn(),
  promoteModel: vi.fn(),
  registerModel: vi.fn(),
  listNotebooks: vi.fn(),
  listWorkspaceModels: vi.fn(),
  predictModel: vi.fn(),
  deleteModel: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

vi.mock('@/services/apiService', () => ({
  listModels: (...args) => mocks.listModels(...args),
  getModelVersions: (...args) => mocks.getModelVersions(...args),
  promoteModel: (...args) => mocks.promoteModel(...args),
  registerModel: (...args) => mocks.registerModel(...args),
  listNotebooks: (...args) => mocks.listNotebooks(...args),
  listWorkspaceModels: (...args) => mocks.listWorkspaceModels(...args),
  predictModel: (...args) => mocks.predictModel(...args),
  deleteModel: (...args) => mocks.deleteModel(...args),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/label', () => ({
  Label: ({ children, htmlFor }) => <label htmlFor={htmlFor}>{children}</label>,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }) => <div data-testid="dialog">{children}</div>,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <div>{children}</div>,
  DialogFooter: ({ children }) => <div>{children}</div>,
}));

const MODEL_ROWS = [
  {
    id: 'm1',
    name: 'beta-model',
    version: '1',
    stage: 'dev',
    artifact_path: 'model/beta.pkl',
    created_by: 'alice',
    notebook_run: 'nb-run-12345678',
    created_at: '2025-01-02T00:00:00Z',
  },
  {
    id: 'm2',
    name: 'alpha-model',
    version: '2',
    stage: 'staging',
    artifact_path: '',
    created_at: '2025-01-01T00:00:00Z',
  },
  // duplicate name, lower version — exercises latestModels dedup
  {
    id: 'm3',
    name: 'alpha-model',
    version: '1',
    stage: 'production',
    created_at: '2025-01-03T00:00:00Z',
  },
];

describe('Models page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listModels.mockResolvedValue({ data: MODEL_ROWS });
    mocks.getModelVersions.mockResolvedValue({ data: [] });
    mocks.listNotebooks.mockResolvedValue({ data: { notebooks: [] } });
    mocks.listWorkspaceModels.mockResolvedValue({ data: [] });
  });

  it('renders the registry table with deduped latest models', async () => {
    render(<Models />);

    await waitFor(() => {
      expect(screen.getByText('Model Registry')).toBeInTheDocument();
    });

    expect(screen.getByText('beta-model')).toBeInTheDocument();
    expect(screen.getByText('alpha-model')).toBeInTheDocument();
  });

  it('shows empty state when no models are returned', async () => {
    mocks.listModels.mockResolvedValue({ data: [] });

    render(<Models />);

    await waitFor(() => {
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument();
    });
  });

  it('shows an error toast when models fail to load', async () => {
    mocks.listModels.mockRejectedValue(new Error('boom'));

    render(<Models />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load models');
    });
  });

  it('reloads models when the stage filter changes', async () => {
    render(<Models />);

    await waitFor(() => expect(mocks.listModels).toHaveBeenCalled());

    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'production' } });

    await waitFor(() => {
      expect(mocks.listModels).toHaveBeenCalledWith('production');
    });
  });

  it('opens the register dialog and lists notebooks', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'nb-one' }] },
    });

    render(<Models />);

    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));

    await waitFor(() => {
      expect(screen.getByText('Register new model')).toBeInTheDocument();
    });
  });

  it('opens promote, history, predict and delete dialogs from row actions', async () => {
    render(<Models />);

    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    // beta-model (dev) -> Promote + History + Delete; alpha (staging) -> Predict
    fireEvent.click(screen.getAllByText('Promote')[0]);
    await waitFor(() =>
      expect(screen.getByText(/Promote model/)).toBeInTheDocument()
    );

    fireEvent.click(screen.getAllByText('History')[0]);
    await waitFor(() =>
      expect(screen.getByText(/Version history/)).toBeInTheDocument()
    );

    fireEvent.click(screen.getAllByText('Predict')[0]);
    await waitFor(() =>
      expect(screen.getByText(/Run Prediction/)).toBeInTheDocument()
    );

    fireEvent.click(screen.getAllByText('Delete')[0]);
    await waitFor(() =>
      expect(screen.getByText(/Delete model/)).toBeInTheDocument()
    );
  });

  it('promotes a model and reloads', async () => {
    mocks.promoteModel.mockResolvedValue({});

    render(<Models />);
    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Promote')[0]);
    await waitFor(() => expect(screen.getByText(/Promote model/)).toBeInTheDocument());

    const promoteButtons = screen.getAllByText('Promote');
    fireEvent.click(promoteButtons[promoteButtons.length - 1]);

    await waitFor(() => {
      expect(mocks.promoteModel).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('deletes a model and shows success toast', async () => {
    mocks.deleteModel.mockResolvedValue({});

    render(<Models />);
    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Delete')[0]);
    await waitFor(() => expect(screen.getByText(/Delete model/)).toBeInTheDocument());

    const deleteButtons = screen.getAllByText('Delete');
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => {
      expect(mocks.deleteModel).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('renders version history rows when versions exist', async () => {
    mocks.getModelVersions.mockResolvedValue({
      data: [
        {
          id: 'v1',
          version: '1',
          stage: 'dev',
          framework: 'sklearn',
          created_by: 'bob',
          created_at: '2025-01-01T00:00:00Z',
        },
      ],
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('History')[0]);

    await waitFor(() => {
      expect(screen.getByText('sklearn')).toBeInTheDocument();
    });
    expect(mocks.getModelVersions).toHaveBeenCalled();
  });

  it('runs a prediction and shows the result', async () => {
    mocks.predictModel.mockResolvedValue({
      data: {
        predictions: [1, 0],
        confidence: 0.9,
        model_name: 'alpha-model',
        version: '2',
        stage: 'staging',
        framework: 'sklearn',
        run_id: 'run-1',
      },
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Predict')[0]);
    await waitFor(() => expect(screen.getByText(/Run Prediction/)).toBeInTheDocument());

    const textarea = screen.getByPlaceholderText('Enter text…');
    fireEvent.change(textarea, { target: { value: 'hello' } });
    // The dialog's Predict button is the last one rendered
    const predictButtons = screen.getAllByText('Predict');
    fireEvent.click(predictButtons[predictButtons.length - 1]);

    await waitFor(() => {
      expect(mocks.predictModel).toHaveBeenCalled();
    });
    expect(screen.getByText('Predictions:')).toBeInTheDocument();
  });

  it('shows an error toast when version history fails to load', async () => {
    mocks.getModelVersions.mockRejectedValue(new Error('history boom'));

    render(<Models />);
    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('History')[0]);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load version history');
    });
  });

  it('shows "No versions found." when version history is empty', async () => {
    mocks.getModelVersions.mockResolvedValue({ data: [] });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('History')[0]);

    await waitFor(() => {
      expect(screen.getByText('No versions found.')).toBeInTheDocument();
    });
  });

  it('rejects invalid JSON for non-text prediction input', async () => {
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Predict')[0]);
    await waitFor(() => expect(screen.getByText(/Run Prediction/)).toBeInTheDocument());

    // switch to tabular (JSON) input type via the first select inside the dialog
    const selects = screen.getAllByRole('combobox');
    // dialog input-type select is the second combobox on the page after the stage filter
    fireEvent.change(selects[1], { target: { value: 'tabular' } });

    const textarea = screen.getByPlaceholderText('Paste JSON…');
    fireEvent.change(textarea, { target: { value: 'not-json' } });

    const predictButtons = screen.getAllByText('Predict');
    fireEvent.click(predictButtons[predictButtons.length - 1]);

    await waitFor(() => {
      expect(
        screen.getByText('Input must be valid JSON for non-text types.')
      ).toBeInTheDocument();
    });
    expect(mocks.predictModel).not.toHaveBeenCalled();
  });

  it('surfaces a prediction error from the API', async () => {
    mocks.predictModel.mockRejectedValue({ response: { data: { error: 'bad predict' } } });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Predict')[0]);
    await waitFor(() => expect(screen.getByText(/Run Prediction/)).toBeInTheDocument());

    const textarea = screen.getByPlaceholderText('Enter text…');
    fireEvent.change(textarea, { target: { value: 'hello' } });
    const predictButtons = screen.getAllByText('Predict');
    fireEvent.click(predictButtons[predictButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('bad predict')).toBeInTheDocument();
    });
  });

  it('shows a toast when promotion fails', async () => {
    mocks.promoteModel.mockRejectedValue({ response: { data: { error: 'promote err' } } });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Promote')[0]);
    await waitFor(() => expect(screen.getByText(/Promote model/)).toBeInTheDocument());

    const promoteButtons = screen.getAllByText('Promote');
    fireEvent.click(promoteButtons[promoteButtons.length - 1]);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('promote err');
    });
  });

  it('shows a toast when deletion fails', async () => {
    mocks.deleteModel.mockRejectedValue({ response: { data: { error: 'del err' } } });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Delete')[0]);
    await waitFor(() => expect(screen.getByText(/Delete model/)).toBeInTheDocument());

    const deleteButtons = screen.getAllByText('Delete');
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('del err');
    });
  });

  it('shows a toast when notebooks fail to load in the register dialog', async () => {
    mocks.listNotebooks.mockRejectedValue(new Error('nb boom'));

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load notebooks');
    });
  });

  it('requires a name when registering in manual mode', async () => {
    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    // manual mode is default — submit without a name
    fireEvent.click(screen.getByText('Register'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Name is required');
    });
  });

  it('registers a model manually and reloads', async () => {
    mocks.registerModel.mockResolvedValue({});

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText('e.g. sentiment-model'), {
      target: { value: 'my-model' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. model/sentiment_model.pkl'), {
      target: { value: 'model/x.pkl' },
    });
    fireEvent.change(screen.getByPlaceholderText('optional'), {
      target: { value: 'run-9' },
    });

    fireEvent.click(screen.getByText('Register'));

    await waitFor(() => {
      expect(mocks.registerModel).toHaveBeenCalledWith({
        name: 'my-model',
        artifact_path: 'model/x.pkl',
        notebook_run: 'run-9',
      });
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('handles a registration API failure', async () => {
    mocks.registerModel.mockRejectedValue({ response: { data: { error: 'reg err' } } });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText('e.g. sentiment-model'), {
      target: { value: 'my-model' },
    });
    fireEvent.click(screen.getByText('Register'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('reg err');
    });
  });

  it('scans a notebook and registers discovered models', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'nb-one' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: {
        files: [{ name: 'disc-model', artifact_path: 'model/disc.pkl' }],
        scanned_paths: ['/p1', '/p2'],
        selected_path: '/p1',
      },
    });
    mocks.registerModel.mockResolvedValue({});

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    // switch to notebook mode
    fireEvent.click(screen.getByText('From notebook'));

    // select the notebook (the dialog notebook select)
    const notebookSelect = screen.getByRole('combobox', { name: '' }) || screen.getAllByRole('combobox').pop();
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[selects.length - 1], { target: { value: 'nb-one' } });

    await waitFor(() => {
      expect(mocks.listWorkspaceModels).toHaveBeenCalledWith('nb-one', { includeDebug: true });
      expect(screen.getByText('disc-model')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Register'));

    await waitFor(() => {
      expect(mocks.registerModel).toHaveBeenCalledWith({
        name: 'disc-model',
        artifact_path: 'model/disc.pkl',
        notebook_run: 'nb-one',
      });
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('errors when notebook scan finds models but none are selected', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'nb-one' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: { files: [{ name: 'disc-model', artifact_path: 'model/disc.pkl' }] },
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.click(screen.getByText('From notebook'));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[selects.length - 1], { target: { value: 'nb-one' } });

    await waitFor(() => expect(screen.getByText('disc-model')).toBeInTheDocument());

    // uncheck the discovered model
    fireEvent.click(screen.getByRole('checkbox'));

    fireEvent.click(screen.getByText('Register'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Select at least one model to register');
    });
  });

  it('shows the empty-scan message and handles a scan error', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'nb-one' }] },
    });
    mocks.listWorkspaceModels.mockRejectedValue({
      response: { data: { error: 'scan failed' } },
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.click(screen.getByText('From notebook'));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[selects.length - 1], { target: { value: 'nb-one' } });

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('scan failed');
    });
  });

  it('renders an unknown stage with the fallback badge style', async () => {
    mocks.listModels.mockResolvedValue({
      data: [
        {
          id: 'mx',
          name: 'weird-model',
          version: '1',
          stage: 'archived',
        },
      ],
    });

    render(<Models />);

    await waitFor(() => expect(screen.getByText('weird-model')).toBeInTheDocument());
    // The unknown stage label still renders inside its badge
    expect(screen.getByText('archived')).toBeInTheDocument();
  });

  it('renders an em-dash for missing notebook id and timestamp', async () => {
    mocks.listModels.mockResolvedValue({
      data: [
        {
          id: 'mn',
          name: 'no-meta-model',
          version: '1',
          stage: 'dev',
        },
      ],
    });

    render(<Models />);

    await waitFor(() => expect(screen.getByText('no-meta-model')).toBeInTheDocument());
    // No link rendered when notebook_run absent
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders a prediction result without confidence or run id', async () => {
    mocks.predictModel.mockResolvedValue({
      data: {
        predictions: ['ok'],
        model_name: 'alpha-model',
        version: '2',
        stage: 'staging',
        framework: 'sklearn',
      },
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Predict')[0]);
    await waitFor(() => expect(screen.getByText(/Run Prediction/)).toBeInTheDocument());

    const textarea = screen.getByPlaceholderText('Enter text…');
    fireEvent.change(textarea, { target: { value: 'hi' } });
    const predictButtons = screen.getAllByText('Predict');
    fireEvent.click(predictButtons[predictButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Predictions:')).toBeInTheDocument();
    });
    // No confidence row when confidence is null/undefined
    expect(screen.queryByText('Confidence:')).not.toBeInTheDocument();
    // No run id line
    expect(screen.queryByText(/Run ID:/)).not.toBeInTheDocument();
  });

  it('falls back to a generic prediction error when no API error is supplied', async () => {
    mocks.predictModel.mockRejectedValue(new Error('no response shape'));

    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Predict')[0]);
    await waitFor(() => expect(screen.getByText(/Run Prediction/)).toBeInTheDocument());

    const textarea = screen.getByPlaceholderText('Enter text…');
    fireEvent.change(textarea, { target: { value: 'hi' } });
    const predictButtons = screen.getAllByText('Predict');
    fireEvent.click(predictButtons[predictButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Prediction failed.')).toBeInTheDocument();
    });
  });

  it('changes the prediction stage selector', async () => {
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Predict')[0]);
    await waitFor(() => expect(screen.getByText(/Run Prediction/)).toBeInTheDocument());

    // Second combobox is input-type, third is stage
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[selects.length - 1], { target: { value: 'production' } });
    expect(selects[selects.length - 1]).toHaveValue('production');
  });

  it('falls back to a generic toast when scan fails without an API error', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'nb-one' }] },
    });
    mocks.listWorkspaceModels.mockRejectedValue(new Error('boom scan'));

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.click(screen.getByText('From notebook'));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[selects.length - 1], { target: { value: 'nb-one' } });

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        'Could not scan workspace models for this notebook'
      );
    });
  });

  it('shows scan debug paths when no model artifacts are found', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'nb-one' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: {
        files: [],
        scanned_paths: ['/primary/path', '/fallback/path'],
        selected_path: '/primary/path',
      },
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.click(screen.getByText('From notebook'));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[selects.length - 1], { target: { value: 'nb-one' } });

    await waitFor(() => {
      expect(
        screen.getByText("No model artifacts found in this notebook's workspace.")
      ).toBeInTheDocument();
    });
    expect(screen.getByText('/primary/path')).toBeInTheDocument();
    expect(screen.getByText('/fallback/path')).toBeInTheDocument();
  });

  it('clears discovered models when the notebook selection is reset to empty', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'nb-one' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: { files: [{ name: 'disc-model', artifact_path: 'model/disc.pkl' }] },
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.click(screen.getByText('From notebook'));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[selects.length - 1], { target: { value: 'nb-one' } });

    await waitFor(() => expect(screen.getByText('disc-model')).toBeInTheDocument());

    // Reset to empty selection -> early return, discovered models cleared
    fireEvent.change(selects[selects.length - 1], { target: { value: '' } });

    await waitFor(() => expect(screen.queryByText('disc-model')).not.toBeInTheDocument());
  });

  it('reads notebooks from a bare array response shape', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: [{ id: 'n2', name: 'array-nb' }],
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.click(screen.getByText('From notebook'));

    await waitFor(() => expect(screen.getByText('array-nb')).toBeInTheDocument());
  });

  it('reads discovered files from a bare array workspace response', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'nb-one' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: [{ name: 'bare-model', artifact_path: 'model/bare.pkl' }],
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.click(screen.getByText('From notebook'));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[selects.length - 1], { target: { value: 'nb-one' } });

    await waitFor(() => expect(screen.getByText('bare-model')).toBeInTheDocument());
  });

  it('breaks ties between equal versions using the most recent timestamp', async () => {
    mocks.listModels.mockResolvedValue({
      data: [
        // same name + same version, older timestamp
        {
          id: 'tie-old',
          name: 'tie-model',
          version: '3',
          stage: 'dev',
          artifact_path: 'model/old.pkl',
          updated_at: '2025-01-01T00:00:00Z',
        },
        // same name + same version, newer timestamp -> should win
        {
          id: 'tie-new',
          name: 'tie-model',
          version: '3',
          stage: 'production',
          artifact_path: 'model/new.pkl',
          updated_at: '2025-06-01T00:00:00Z',
        },
      ],
    });

    render(<Models />);

    await waitFor(() => expect(screen.getByText('tie-model')).toBeInTheDocument());
    // The newer-timestamp row wins -> its artifact path is shown, the older one is not
    expect(screen.getByText('model/new.pkl')).toBeInTheDocument();
    expect(screen.queryByText('model/old.pkl')).not.toBeInTheDocument();
  });

  it('runs a prediction with valid JSON for a non-text input type', async () => {
    mocks.predictModel.mockResolvedValue({
      data: {
        predictions: [42],
        model_name: 'alpha-model',
        version: '2',
        stage: 'staging',
        framework: 'sklearn',
      },
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Predict')[0]);
    await waitFor(() => expect(screen.getByText(/Run Prediction/)).toBeInTheDocument());

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[1], { target: { value: 'tabular' } });

    const textarea = screen.getByPlaceholderText('Paste JSON…');
    fireEvent.change(textarea, { target: { value: '{"feature": 1}' } });

    const predictButtons = screen.getAllByText('Predict');
    fireEvent.click(predictButtons[predictButtons.length - 1]);

    await waitFor(() => {
      expect(mocks.predictModel).toHaveBeenCalledWith(
        'alpha-model',
        { feature: 1 },
        'tabular',
        'staging'
      );
    });
    expect(screen.getByText('Predictions:')).toBeInTheDocument();
  });

  it('toggles register mode between notebook and manual', async () => {
    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    // Default mode is manual -> name input visible
    expect(screen.getByPlaceholderText('e.g. sentiment-model')).toBeInTheDocument();

    // Switch to notebook mode -> notebook select visible, manual inputs gone
    fireEvent.click(screen.getByText('From notebook'));
    expect(screen.queryByPlaceholderText('e.g. sentiment-model')).not.toBeInTheDocument();

    // Switch back to manual mode
    fireEvent.click(screen.getByText('Manual'));
    expect(screen.getByPlaceholderText('e.g. sentiment-model')).toBeInTheDocument();
  });

  it('closes the register dialog via the Cancel button', async () => {
    render(<Models />);
    await waitFor(() => expect(screen.getByText('Model Registry')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Register model'));
    await waitFor(() => expect(screen.getByText('Register new model')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Cancel'));

    await waitFor(() =>
      expect(screen.queryByText('Register new model')).not.toBeInTheDocument()
    );
  });

  it('closes the history dialog via the Close button', async () => {
    render(<Models />);
    await waitFor(() => expect(screen.getByText('beta-model')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('History')[0]);
    await waitFor(() => expect(screen.getByText(/Version history/)).toBeInTheDocument());

    fireEvent.click(screen.getByText('Close'));

    await waitFor(() =>
      expect(screen.queryByText(/Version history/)).not.toBeInTheDocument()
    );
  });

  it('renders a notebook link and updated-at timestamp in the table', async () => {
    mocks.listModels.mockResolvedValue({
      data: [
        {
          id: 'm9',
          name: 'linked-model',
          version: '1',
          stage: 'production',
          notebook_run: 'abcdef123456',
          updated_at: '2025-02-01T00:00:00Z',
        },
      ],
    });

    render(<Models />);

    await waitFor(() => expect(screen.getByText('linked-model')).toBeInTheDocument());

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/notebooks/abcdef123456');
    // last 6 chars shown
    expect(link).toHaveTextContent('123456');
  });
});
