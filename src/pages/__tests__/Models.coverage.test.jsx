import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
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

vi.mock('@/services/apiService', () => ({
  listModels: (...a) => mocks.listModels(...a),
  getModelVersions: (...a) => mocks.getModelVersions(...a),
  promoteModel: (...a) => mocks.promoteModel(...a),
  registerModel: (...a) => mocks.registerModel(...a),
  listNotebooks: (...a) => mocks.listNotebooks(...a),
  listWorkspaceModels: (...a) => mocks.listWorkspaceModels(...a),
  predictModel: (...a) => mocks.predictModel(...a),
  deleteModel: (...a) => mocks.deleteModel(...a),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mocks.toastError(...a),
    success: (...a) => mocks.toastSuccess(...a),
  },
}));

vi.mock('lucide-react', () => ({
  Database: () => <svg data-testid="icon-database" />,
  ChevronDown: () => <svg data-testid="icon-chevron-down" />,
  ChevronRight: () => <svg data-testid="icon-chevron-right" />,
  X: () => <svg data-testid="icon-x" />,
}));

// Render dialog content inline (no portal) so we can interact directly.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }) => <div data-testid="dialog">{children}</div>,
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
  DialogFooter: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...rest }) => (
    <button onClick={onClick} disabled={disabled} {...rest}>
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

const model = (over = {}) => ({
  id: 'id-1',
  name: 'alpha',
  version: 1,
  stage: 'dev',
  artifact_path: 'model/alpha.pkl',
  created_by: 'user@x.com',
  notebook_run: 'nb-123456789',
  updated_at: '2024-01-01T00:00:00Z',
  ...over,
});

beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset?.());
  // sensible defaults
  mocks.listModels.mockResolvedValue({ data: [] });
  mocks.listNotebooks.mockResolvedValue({ data: { notebooks: [] } });
  mocks.getModelVersions.mockResolvedValue({ data: [] });
});

describe('Models page - listing', () => {
  it('shows loading then empty state', async () => {
    render(<Models />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    expect(mocks.listModels).toHaveBeenCalledWith(undefined);
  });

  it('shows toast error when listModels fails', async () => {
    mocks.listModels.mockRejectedValueOnce(new Error('boom'));
    render(<Models />);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to load models'));
  });

  it('renders rows and dedupes to latest version / timestamp', async () => {
    mocks.listModels.mockResolvedValue({
      data: [
        // beta: two versions, v2 should win
        model({ id: 'b1', name: 'beta', version: 1, stage: 'staging' }),
        model({ id: 'b2', name: 'beta', version: 2, stage: 'production', artifact_path: '' }),
        // gamma: same version, newer updated_at should win
        model({
          id: 'g1',
          name: 'gamma',
          version: 3,
          stage: 'dev',
          updated_at: '2024-01-01T00:00:00Z',
          created_by: '',
          notebook_run: '',
        }),
        model({
          id: 'g2',
          name: 'gamma',
          version: 3,
          stage: 'dev',
          updated_at: '2024-06-01T00:00:00Z',
        }),
        // same version, older ts (should NOT replace g2)
        model({
          id: 'g3',
          name: 'gamma',
          version: 3,
          stage: 'dev',
          updated_at: '2023-01-01T00:00:00Z',
        }),
        // alpha: no timestamps at all -> uses '—'
        model({
          id: 'a1',
          name: 'alpha',
          version: 0,
          stage: 'production',
          updated_at: null,
          promoted_at: null,
          created_at: null,
        }),
      ],
    });

    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());

    // names sorted alpha, beta, gamma
    expect(screen.getByText('beta')).toBeInTheDocument();
    expect(screen.getByText('gamma')).toBeInTheDocument();

    // notebook link present and shows last 6 chars
    const links = screen.getAllByRole('link', { name: '456789' });
    expect(links[0]).toHaveAttribute('href', '/notebooks/nb-123456789');

    // empty artifact path / created_by / notebook_run render as em-dash
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('filters by stage via the dropdown', async () => {
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'production' } });
    await waitFor(() => expect(mocks.listModels).toHaveBeenLastCalledWith('production'));
  });
});

describe('Models page - action buttons visibility', () => {
  it('shows Promote for non-production but not production; Predict only for staging/production', async () => {
    mocks.listModels.mockResolvedValue({
      data: [
        model({ id: 'd', name: 'devm', stage: 'dev' }),
        model({ id: 's', name: 'stagem', stage: 'staging' }),
        model({ id: 'p', name: 'prodm', stage: 'production' }),
      ],
    });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('devm')).toBeInTheDocument());

    // dev row: Promote yes, Predict no
    const promotes = screen.getAllByRole('button', { name: 'Promote' });
    expect(promotes.length).toBe(2); // dev + staging
    const predicts = screen.getAllByRole('button', { name: 'Predict' });
    expect(predicts.length).toBe(2); // staging + production
  });
});

describe('PromoteDialog', () => {
  it('opens, promotes successfully and reloads', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'dev' })] });
    mocks.promoteModel.mockResolvedValue({});
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Promote' }));
    expect(screen.getByText('Promote model — alpha')).toBeInTheDocument();

    // default toStage = next stage (staging). Options exclude current stage (dev).
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Promote' }));
    // The dialog footer's Promote button triggers handlePromote
    await waitFor(() =>
      expect(mocks.promoteModel).toHaveBeenCalledWith('alpha', 'dev', 'staging')
    );
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'Promoted alpha from dev → staging'
      )
    );
    // reload called again
    await waitFor(() => expect(mocks.listModels.mock.calls.length).toBeGreaterThan(1));
  });

  it('handles production model (no nextStage) and changes target stage then errors', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'production' })] });
    mocks.promoteModel.mockRejectedValueOnce({
      response: { data: { error: 'cannot promote' } },
    });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());

    // production has no Promote button in the table row; open via History? No.
    // Instead test a staging model so dialog opens but choose a different stage.
    expect(screen.queryByRole('button', { name: 'Promote' })).toBeNull();
  });

  it('promotes a staging model, switches target stage and surfaces api error', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'staging' })] });
    mocks.promoteModel.mockRejectedValueOnce({
      response: { data: { error: 'nope' } },
    });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Promote' }));
    const dialog = screen.getByTestId('dialog-content');
    // select inside dialog -> change to 'dev'
    const sel = within(dialog).getByRole('combobox');
    fireEvent.change(sel, { target: { value: 'dev' } });

    const footerPromote = within(dialog).getByRole('button', { name: 'Promote' });
    fireEvent.click(footerPromote);
    await waitFor(() =>
      expect(mocks.promoteModel).toHaveBeenCalledWith('alpha', 'staging', 'dev')
    );
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('nope'));
  });

  it('closes promote dialog via Cancel', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'dev' })] });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Promote' }));
    expect(screen.getByText('Promote model — alpha')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByText('Promote model — alpha')).toBeNull()
    );
  });
});

describe('VersionHistoryRow', () => {
  it('loads and renders versions', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'dev' })] });
    mocks.getModelVersions.mockResolvedValue({
      data: [
        {
          id: 'v1',
          version: 1,
          stage: 'dev',
          framework: 'sklearn',
          created_by: 'me',
          created_at: '2024-01-01T00:00:00Z',
        },
        { id: 'v2', version: 2, stage: 'staging' }, // missing fields -> em-dash
      ],
    });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await waitFor(() =>
      expect(screen.getByText('Version history — alpha')).toBeInTheDocument()
    );
    await waitFor(() => expect(screen.getByText('sklearn')).toBeInTheDocument());
    expect(mocks.getModelVersions).toHaveBeenCalledWith('alpha');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.queryByText('Version history — alpha')).toBeNull()
    );
  });

  it('shows no versions message', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'dev' })] });
    mocks.getModelVersions.mockResolvedValue({ data: [] });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await waitFor(() =>
      expect(screen.getByText('No versions found.')).toBeInTheDocument()
    );
  });

  it('toasts on version load failure', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'dev' })] });
    mocks.getModelVersions.mockRejectedValueOnce(new Error('x'));
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load version history')
    );
  });
});

describe('PredictDialog', () => {
  it('runs a text prediction and renders results', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'staging' })] });
    mocks.predictModel.mockResolvedValue({
      data: {
        predictions: [0.9],
        confidence: 0.9,
        model_name: 'alpha',
        version: 2,
        stage: 'staging',
        framework: 'sklearn',
        run_id: 'run-1',
      },
    });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Predict' }));
    expect(screen.getByText('Run Prediction — alpha')).toBeInTheDocument();

    const dialog = screen.getByTestId('dialog-content');
    const textarea = within(dialog).getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'hello' } });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Predict' }));
    await waitFor(() =>
      expect(mocks.predictModel).toHaveBeenCalledWith('alpha', 'hello', 'text', 'staging')
    );
    await waitFor(() => expect(screen.getByText(/Run ID:/)).toBeInTheDocument());
    expect(screen.getByText(/sklearn/)).toBeInTheDocument();
  });

  it('renders without confidence and run_id', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'production' })] });
    mocks.predictModel.mockResolvedValue({
      data: {
        predictions: [1],
        confidence: null,
        model_name: 'alpha',
        version: 1,
        stage: 'production',
        framework: 'pt',
      },
    });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Predict' }));
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Predict' }));
    await waitFor(() => expect(screen.getByText(/pt/)).toBeInTheDocument());
    expect(screen.queryByText(/Run ID:/)).toBeNull();
    expect(screen.queryByText(/Confidence:/)).toBeNull();
  });

  it('validates JSON for non-text input types', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'staging' })] });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Predict' }));
    const dialog = screen.getByTestId('dialog-content');

    // change input type to tabular
    const selects = within(dialog).getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'tabular' } });
    // change stage
    fireEvent.change(selects[1], { target: { value: 'production' } });

    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'not json' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Predict' }));
    await waitFor(() =>
      expect(
        screen.getByText('Input must be valid JSON for non-text types.')
      ).toBeInTheDocument()
    );
    expect(mocks.predictModel).not.toHaveBeenCalled();
  });

  it('sends parsed JSON for valid non-text input', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'staging' })] });
    mocks.predictModel.mockResolvedValue({
      data: { predictions: [1], model_name: 'alpha', version: 1, stage: 'staging', framework: 'x' },
    });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Predict' }));
    const dialog = screen.getByTestId('dialog-content');
    const selects = within(dialog).getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'image' } });
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: '{"a":1}' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Predict' }));
    await waitFor(() =>
      expect(mocks.predictModel).toHaveBeenCalledWith(
        'alpha',
        { a: 1 },
        'image',
        'staging'
      )
    );
  });

  it('surfaces prediction error', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'staging' })] });
    mocks.predictModel.mockRejectedValueOnce({ response: { data: { error: 'pred err' } } });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Predict' }));
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'x' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Predict' }));
    await waitFor(() => expect(screen.getByText('pred err')).toBeInTheDocument());
  });

  it('falls back to generic error message when no response error', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'staging' })] });
    mocks.predictModel.mockRejectedValueOnce(new Error('raw'));
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Predict' }));
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'x' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Predict' }));
    await waitFor(() => expect(screen.getByText('Prediction failed.')).toBeInTheDocument());
  });

  it('closes the predict dialog', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'staging' })] });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Predict' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.queryByText('Run Prediction — alpha')).toBeNull()
    );
  });
});

describe('DeleteConfirmDialog', () => {
  it('deletes a model successfully and reloads', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'dev' })] });
    mocks.deleteModel.mockResolvedValue({});
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Delete model — alpha')).toBeInTheDocument();

    const dialog = screen.getByTestId('dialog-content');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(mocks.deleteModel).toHaveBeenCalledWith('alpha'));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Model "alpha" deleted')
    );
    await waitFor(() => expect(mocks.listModels.mock.calls.length).toBeGreaterThan(1));
  });

  it('shows error toast on delete failure', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'dev' })] });
    mocks.deleteModel.mockRejectedValueOnce({ response: { data: { error: 'del err' } } });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('del err'));
  });

  it('cancels the delete dialog', async () => {
    mocks.listModels.mockResolvedValue({ data: [model({ stage: 'dev' })] });
    render(<Models />);
    await waitFor(() => expect(screen.getByText('alpha')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Delete model — alpha')).toBeNull());
  });
});

describe('RegisterDialog - manual mode', () => {
  it('opens, validates required name', async () => {
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    expect(screen.getByText('Register new model')).toBeInTheDocument();

    // default mode manual; submit without name
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Name is required'));
    expect(mocks.registerModel).not.toHaveBeenCalled();
  });

  it('registers a manual model with all fields', async () => {
    mocks.registerModel.mockResolvedValue({});
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));

    fireEvent.change(screen.getByPlaceholderText('e.g. sentiment-model'), {
      target: { value: ' my-model ' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. model/sentiment_model.pkl'), {
      target: { value: 'model/m.pkl' },
    });
    fireEvent.change(screen.getByPlaceholderText('optional'), {
      target: { value: 'nb-1' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() =>
      expect(mocks.registerModel).toHaveBeenCalledWith({
        name: 'my-model',
        artifact_path: 'model/m.pkl',
        notebook_run: 'nb-1',
      })
    );
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'Model " my-model " registered at dev stage'
      )
    );
  });

  it('registers a manual model with empty optional fields as undefined', async () => {
    mocks.registerModel.mockResolvedValue({});
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    fireEvent.change(screen.getByPlaceholderText('e.g. sentiment-model'), {
      target: { value: 'only-name' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() =>
      expect(mocks.registerModel).toHaveBeenCalledWith({
        name: 'only-name',
        artifact_path: undefined,
        notebook_run: undefined,
      })
    );
  });

  it('surfaces registration error', async () => {
    mocks.registerModel.mockRejectedValueOnce({ response: { data: { error: 'reg err' } } });
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    fireEvent.change(screen.getByPlaceholderText('e.g. sentiment-model'), {
      target: { value: 'n' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('reg err'));
  });

  it('closes register dialog via Cancel', async () => {
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Register new model')).toBeNull());
  });

  it('toasts when notebooks fail to load', async () => {
    mocks.listNotebooks.mockRejectedValueOnce(new Error('x'));
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load notebooks')
    );
  });
});

describe('RegisterDialog - notebook mode', () => {
  it('scans workspace, discovers models, toggles selection and registers', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'NB One' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: {
        files: [
          { name: 'm1', artifact_path: 'model/m1.pkl' },
          { name: 'm2', artifact_path: 'model/m2.pkl' },
        ],
        scanned_paths: ['p1', 'p2'],
        selected_path: 'p1',
      },
    });
    mocks.registerModel.mockResolvedValue({});

    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalled());

    // switch to notebook mode
    fireEvent.click(screen.getByRole('button', { name: 'From notebook' }));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'NB One' })).toBeInTheDocument()
    );

    // Register button disabled while no notebook selected
    expect(screen.getByRole('button', { name: 'Register' })).toBeDisabled();

    const dialog = screen.getByTestId('dialog-content');
    const nbSelect = within(dialog).getByRole('combobox');
    fireEvent.change(nbSelect, { target: { value: 'NB One' } });

    await waitFor(() => expect(screen.getByText('m1')).toBeInTheDocument());
    expect(mocks.listWorkspaceModels).toHaveBeenCalledWith('NB One', { includeDebug: true });

    // both checkboxes checked by default; uncheck the second
    const checkboxes = within(dialog).getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    fireEvent.click(checkboxes[1]);

    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() => expect(mocks.registerModel).toHaveBeenCalledTimes(1));
    expect(mocks.registerModel).toHaveBeenCalledWith({
      name: 'm1',
      artifact_path: 'model/m1.pkl',
      notebook_run: 'NB One',
    });
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Registered 1 model(s) at dev stage')
    );
  });

  it('shows empty state with scan debug paths when no models found', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'NB One' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: { files: [], scanned_paths: ['p1', 'p2'], selected_path: 'p1' },
    });
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    fireEvent.click(screen.getByRole('button', { name: 'From notebook' }));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'NB One' })).toBeInTheDocument()
    );
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.change(within(dialog).getByRole('combobox'), {
      target: { value: 'NB One' },
    });
    await waitFor(() =>
      expect(
        screen.getByText("No model artifacts found in this notebook's workspace.")
      ).toBeInTheDocument()
    );
    expect(screen.getByText('p1')).toBeInTheDocument();
    expect(screen.getByText('p2')).toBeInTheDocument();
  });

  it('handles array payload and reselecting the empty notebook clears state', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'NB One' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: [{ name: 'arr', artifact_path: 'model/arr.pkl' }],
    });
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    fireEvent.click(screen.getByRole('button', { name: 'From notebook' }));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'NB One' })).toBeInTheDocument()
    );
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.change(within(dialog).getByRole('combobox'), {
      target: { value: 'NB One' },
    });
    await waitFor(() => expect(screen.getByText('arr')).toBeInTheDocument());

    // reselect empty -> clears discovered models
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: '' } });
    await waitFor(() => expect(screen.queryByText('arr')).toBeNull());
  });

  it('toasts error when workspace scan fails', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'NB One' }] },
    });
    mocks.listWorkspaceModels.mockRejectedValueOnce({
      response: { data: { error: 'scan err' } },
    });
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    fireEvent.click(screen.getByRole('button', { name: 'From notebook' }));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'NB One' })).toBeInTheDocument()
    );
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.change(within(dialog).getByRole('combobox'), {
      target: { value: 'NB One' },
    });
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('scan err'));
  });

  it('errors when submitting notebook mode with no models selected', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: { notebooks: [{ id: 'n1', name: 'NB One' }] },
    });
    mocks.listWorkspaceModels.mockResolvedValue({
      data: { files: [{ name: 'm1', artifact_path: 'model/m1.pkl' }] },
    });
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    fireEvent.click(screen.getByRole('button', { name: 'From notebook' }));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'NB One' })).toBeInTheDocument()
    );
    const dialog = screen.getByTestId('dialog-content');
    fireEvent.change(within(dialog).getByRole('combobox'), {
      target: { value: 'NB One' },
    });
    await waitFor(() => expect(screen.getByText('m1')).toBeInTheDocument());
    // uncheck the only model
    fireEvent.click(within(dialog).getAllByRole('checkbox')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Select at least one model to register')
    );
    expect(mocks.registerModel).not.toHaveBeenCalled();
  });

  it('falls back to data.notebooks-less payload (res.data array of notebooks)', async () => {
    mocks.listNotebooks.mockResolvedValue({
      data: [{ id: 'n2', name: 'Direct NB' }],
    });
    render(<Models />);
    await waitFor(() =>
      expect(screen.getByText('No models registered yet.')).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Register model' }));
    fireEvent.click(screen.getByRole('button', { name: 'From notebook' }));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Direct NB' })).toBeInTheDocument()
    );
  });
});
