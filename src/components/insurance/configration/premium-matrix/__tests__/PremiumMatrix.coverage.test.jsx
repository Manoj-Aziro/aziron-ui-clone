import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import PremiumMatrixSection from '../PremiumMatrix';

// ---- Mock the hook that drives all behavior. ----
const mockHook = vi.fn();
vi.mock('../usePremiumMatrix', () => ({
  usePremiumMatrix: () => mockHook(),
}));

// ---- Stub heavy/3rd-party-ish child components, exposing props for assertions. ----
vi.mock('lucide-react', () => ({
  AlertCircle: (props) => <svg data-testid="alert-circle-icon" {...props} />,
  FileSpreadsheet: (props) => <svg data-testid="file-spreadsheet-icon" {...props} />,
}));

vi.mock('../../SectionCard', () => ({
  SectionCard: ({ id, title, subtitle, children, action }) => (
    <section data-testid="section-card" data-id={id}>
      <h6 data-testid="section-title">{title}</h6>
      <p data-testid="section-subtitle">{subtitle}</p>
      <div data-testid="section-action">{action}</div>
      <div data-testid="section-children">{children}</div>
    </section>
  ),
}));

// Capture props passed to each child component so we can invoke callbacks.
let actionsProps;
vi.mock('../PremiumMatrixActions', () => ({
  default: (props) => {
    actionsProps = props;
    return (
      <div data-testid="actions">
        <button onClick={props.onEdit}>act-edit</button>
        <button onClick={props.onSave}>act-save</button>
        <button onClick={props.onCancel}>act-cancel</button>
        <button onClick={props.onImport}>act-import</button>
        <button onClick={props.onAddBand}>act-addband</button>
        <span data-testid="actions-saveDisabled">{String(props.saveDisabled)}</span>
        <span data-testid="actions-editing">{String(props.editing)}</span>
        <span data-testid="actions-addBandMode">{String(props.addBandMode)}</span>
      </div>
    );
  },
}));

let coverageBarProps;
vi.mock('../CoverageColumnsBar', () => ({
  default: (props) => {
    coverageBarProps = props;
    return (
      <div data-testid="coverage-bar">
        <button onClick={props.onAdd}>cov-add</button>
        <button onClick={() => props.onRemove({ id: 'col-9', lakh: 5 })}>cov-remove</button>
        <button onClick={() => props.onManageOpenChange(true)}>cov-manage</button>
        <button onClick={() => props.onChangeLakh('col-1', 10)}>cov-changelakh</button>
        <span data-testid="cov-canRemove">{String(props.canRemove)}</span>
        <span data-testid="cov-isAdding">{String(props.isAddingColumn)}</span>
        <span data-testid="cov-isDeleting">{String(props.isDeletingColumn)}</span>
        <span data-testid="cov-editing">{String(props.editing)}</span>
      </div>
    );
  },
}));

let tableProps;
vi.mock('../PremiumMatrixTable', () => ({
  default: (props) => {
    tableProps = props;
    return (
      <div data-testid="table">
        <button onClick={() => props.onGlobalPremiumChange('b1', 'c1', 999)}>tbl-globalprem</button>
        <button onClick={() => props.onBandChange({ ageFrom: 20 })}>tbl-bandchange-simple</button>
        <button onClick={() => props.onBandChange({ premiums: { c1: 100 } })}>
          tbl-bandchange-premiums
        </button>
        <button onClick={() => props.onAgeBandStartEdit({ id: 'b2', ageFrom: 36, ageTo: 45 })}>
          tbl-startedit
        </button>
        <button onClick={props.onAgeBandSave}>tbl-bandsave</button>
        <button onClick={props.onAgeBandCancel}>tbl-bandcancel</button>
        <button onClick={() => props.onConfirmDeleteBand({ id: 'b3', label: '46-55' })}>
          tbl-deleteband
        </button>
        <button onClick={props.onAddBand}>tbl-addband</button>
        <button onClick={props.onCancelAddBand}>tbl-canceladd</button>
        <button onClick={() => props.onNewBandChange({ ageTo: 70 })}>tbl-newbandchange</button>
        <span data-testid="tbl-isAddingBand">{String(props.isAddingBand)}</span>
        <span data-testid="tbl-isDeletingBand">{String(props.isDeletingBand)}</span>
      </div>
    );
  },
}));

let dialogsProps;
vi.mock('../PremiumMatrixDialogs', () => ({
  default: (props) => {
    dialogsProps = props;
    return (
      <div data-testid="dialogs">
        <button onClick={props.onDismissCancel}>dlg-dismisscancel</button>
        <button onClick={() => props.onDismissDeleteBand()}>dlg-dismissdeleteband</button>
        <button onClick={() => props.onDismissDeleteColumn()}>dlg-dismissdeletecol</button>
        <button onClick={() => props.onImportTextChange('xyz')}>dlg-importtext</button>
        <button onClick={() => props.onImportErrorClear()}>dlg-importerrorclear</button>
        <button onClick={() => props.onCloseImport()}>dlg-closeimport</button>
        <span data-testid="dlg-isDeletingColumn">{String(props.isDeletingColumn)}</span>
      </div>
    );
  },
}));

// Default coverage columns / age bands used in the "loaded" state.
const sampleColumns = [
  { id: 1, lakh: 5 },
  { id: 2, lakh: 10 },
];
const sampleBands = [
  { id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 5000, 2: 8000 } },
];

function makeHookState(overrides = {}) {
  return {
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    editing: false,
    dirty: false,
    addBandMode: false,
    matrix: { coverageColumns: sampleColumns, ageBands: sampleBands },
    matrixError: '',
    coverageColumns: sampleColumns,
    ageBands: sampleBands,
    manageCoveragesOpen: false,
    editingAgeBandId: null,
    bandDraft: null,
    newBand: null,
    confirmCancel: false,
    confirmDeleteBand: null,
    confirmDeleteColumn: null,
    importOpen: false,
    importText: '',
    importError: '',
    // setters / actions
    setBandDraft: vi.fn(),
    setEditingAgeBandId: vi.fn(),
    setDraft: vi.fn(),
    setAddBandMode: vi.fn(),
    setNewBand: vi.fn(),
    setMatrixError: vi.fn(),
    setManageCoveragesOpen: vi.fn(),
    setConfirmCancel: vi.fn(),
    setConfirmDeleteBand: vi.fn(),
    setConfirmDeleteColumn: vi.fn(),
    setImportText: vi.fn(),
    setImportError: vi.fn(),
    setImportOpen: vi.fn(),
    startEdit: vi.fn(),
    handleSave: vi.fn(),
    requestCancel: vi.fn(),
    openImport: vi.fn(),
    addAgeBand: vi.fn(),
    saveAgeBandEdit: vi.fn(),
    removeAgeBand: vi.fn(),
    removeCoverageColumn: vi.fn(),
    discardEdit: vi.fn(),
    runImport: vi.fn(),
    changeColumnLakh: vi.fn(),
    addCoverageColumn: vi.fn(),
    addCoverageColumnMutation: { isPending: false },
    deleteSumInsuredMutation: { isPending: false },
    addAgeBandMutation: { isPending: false },
    deleteAgeBandMutation: { isPending: false },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  actionsProps = undefined;
  coverageBarProps = undefined;
  tableProps = undefined;
  dialogsProps = undefined;
});

describe('PremiumMatrixSection', () => {
  it('renders the loading state when isLoading is true', () => {
    mockHook.mockReturnValue(makeHookState({ isLoading: true }));
    render(<PremiumMatrixSection />);

    expect(screen.getByTestId('section-subtitle')).toHaveTextContent('Loading premium matrix...');
    expect(
      screen.getByText('Please wait while we load the premium matrix.')
    ).toBeInTheDocument();
    // No actions / table / dialogs in the loading branch.
    expect(screen.queryByTestId('table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dialogs')).not.toBeInTheDocument();
  });

  it('renders the error state with the error message and wires Retry', () => {
    const state = makeHookState({
      isError: true,
      error: { message: 'boom failed' },
    });
    mockHook.mockReturnValue(state);
    render(<PremiumMatrixSection />);

    expect(screen.getByTestId('section-subtitle')).toHaveTextContent('Failed to load premium matrix');
    expect(screen.getByText('boom failed')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(state.refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('table')).not.toBeInTheDocument();
  });

  it('renders the error state with a fallback message when error has no message', () => {
    mockHook.mockReturnValue(makeHookState({ isError: true, error: null }));
    render(<PremiumMatrixSection />);
    expect(screen.getByText('Failed to load premium matrix.')).toBeInTheDocument();
  });

  it('renders the loaded matrix (actions, coverage bar, table, dialogs) without matrix error', () => {
    mockHook.mockReturnValue(makeHookState());
    render(<PremiumMatrixSection />);

    expect(screen.getByTestId('actions')).toBeInTheDocument();
    expect(screen.getByTestId('coverage-bar')).toBeInTheDocument();
    expect(screen.getByTestId('table')).toBeInTheDocument();
    expect(screen.getByTestId('dialogs')).toBeInTheDocument();

    // No matrix error alert present.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(/Step 2 ·/)).toBeInTheDocument();
    expect(screen.getByText(/All amounts are annual premiums in INR/)).toBeInTheDocument();

    // canRemove: true because two columns; saveDisabled true (not dirty).
    expect(screen.getByTestId('cov-canRemove')).toHaveTextContent('true');
    expect(screen.getByTestId('actions-saveDisabled')).toHaveTextContent('true');
  });

  it('renders the matrix error alert when matrixError is set', () => {
    mockHook.mockReturnValue(makeHookState({ matrixError: 'Overlapping age bands.' }));
    render(<PremiumMatrixSection />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Overlapping age bands.');
    expect(screen.getByTestId('alert-circle-icon')).toBeInTheDocument();
  });

  it('saveDisabled is true when addBandMode even if dirty (||addBandMode branch)', () => {
    mockHook.mockReturnValue(makeHookState({ dirty: true, addBandMode: true }));
    render(<PremiumMatrixSection />);
    expect(screen.getByTestId('actions-saveDisabled')).toHaveTextContent('true');
  });

  it('saveDisabled is false when dirty and not in addBandMode', () => {
    mockHook.mockReturnValue(makeHookState({ dirty: true, addBandMode: false }));
    render(<PremiumMatrixSection />);
    expect(screen.getByTestId('actions-saveDisabled')).toHaveTextContent('false');
  });

  it('canRemove is false when only one coverage column', () => {
    mockHook.mockReturnValue(
      makeHookState({ coverageColumns: [{ id: 1, lakh: 5 }] })
    );
    render(<PremiumMatrixSection />);
    expect(screen.getByTestId('cov-canRemove')).toHaveTextContent('false');
  });

  it('forwards pending mutation flags to children', () => {
    mockHook.mockReturnValue(
      makeHookState({
        addCoverageColumnMutation: { isPending: true },
        deleteSumInsuredMutation: { isPending: true },
        addAgeBandMutation: { isPending: true },
        deleteAgeBandMutation: { isPending: true },
      })
    );
    render(<PremiumMatrixSection />);
    expect(screen.getByTestId('cov-isAdding')).toHaveTextContent('true');
    expect(screen.getByTestId('cov-isDeleting')).toHaveTextContent('true');
    expect(screen.getByTestId('tbl-isAddingBand')).toHaveTextContent('true');
    expect(screen.getByTestId('tbl-isDeletingBand')).toHaveTextContent('true');
    expect(screen.getByTestId('dlg-isDeletingColumn')).toHaveTextContent('true');
  });

  describe('action wiring', () => {
    it('wires the simple action callbacks directly to the hook', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('act-edit'));
      expect(state.startEdit).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByText('act-save'));
      expect(state.handleSave).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByText('act-cancel'));
      expect(state.requestCancel).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByText('act-import'));
      expect(state.openImport).toHaveBeenCalledTimes(1);
    });

    it('handleAddBandClick seeds new band, clears matrix error and enters add mode', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('act-addband'));
      expect(state.setNewBand).toHaveBeenCalledTimes(1);
      expect(state.setMatrixError).toHaveBeenCalledWith('');
      expect(state.setAddBandMode).toHaveBeenCalledWith(true);
      // setNewBand receives the computed default band object.
      const seeded = state.setNewBand.mock.calls[0][0];
      expect(seeded).toMatchObject({ ageFrom: expect.anything(), ageTo: expect.anything() });
    });
  });

  describe('coverage bar wiring', () => {
    it('passes through add / manage / changeLakh and maps onRemove to setConfirmDeleteColumn', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('cov-add'));
      expect(state.addCoverageColumn).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByText('cov-manage'));
      expect(state.setManageCoveragesOpen).toHaveBeenCalledWith(true);

      fireEvent.click(screen.getByText('cov-changelakh'));
      expect(state.changeColumnLakh).toHaveBeenCalledWith('col-1', 10);

      fireEvent.click(screen.getByText('cov-remove'));
      expect(state.setConfirmDeleteColumn).toHaveBeenCalledWith({ id: 'col-9', label: '5L' });
    });
  });

  describe('table wiring', () => {
    it('handleGlobalPremiumChange updates the matching band premium immutably', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('tbl-globalprem'));
      expect(state.setDraft).toHaveBeenCalledTimes(1);

      const updater = state.setDraft.mock.calls[0][0];
      // null prev -> returns prev (guard branch)
      expect(updater(null)).toBeNull();

      const prev = {
        ageBands: [
          { id: 'b1', premiums: { c1: 1, c2: 2 } },
          { id: 'bX', premiums: { c1: 7 } },
        ],
      };
      const next = updater(prev);
      expect(next.ageBands[0].premiums.c1).toBe(999); // updated band
      expect(next.ageBands[0].premiums.c2).toBe(2); // other premium preserved
      expect(next.ageBands[1]).toEqual(prev.ageBands[1]); // untouched band
      expect(next).not.toBe(prev); // new object
    });

    it('handleBandChange merges a simple patch into the draft', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('tbl-bandchange-simple'));
      const updater = state.setBandDraft.mock.calls[0][0];

      // null draft guard
      expect(updater(null)).toBeNull();

      const merged = updater({ ageFrom: 0, ageTo: 35 });
      expect(merged).toEqual({ ageFrom: 20, ageTo: 35 });
    });

    it('handleBandChange merges nested premiums when both patch and draft have premiums', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('tbl-bandchange-premiums'));
      const updater = state.setBandDraft.mock.calls[0][0];

      // draft WITHOUT premiums -> nested merge branch skipped (next.premiums = patch.premiums)
      const noExisting = updater({ ageFrom: 0 });
      expect(noExisting.premiums).toEqual({ c1: 100 });

      // draft WITH premiums -> nested merge branch taken
      const merged = updater({ ageFrom: 0, premiums: { c2: 200 } });
      expect(merged.premiums).toEqual({ c2: 200, c1: 100 });
    });

    it('handleAgeBandStartEdit sets editing id and seeds the band draft', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('tbl-startedit'));
      expect(state.setEditingAgeBandId).toHaveBeenCalledWith('b2');
      expect(state.setBandDraft).toHaveBeenCalledWith({ ageFrom: 36, ageTo: 45 });
    });

    it('onAgeBandSave is wired to hook saveAgeBandEdit', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);
      fireEvent.click(screen.getByText('tbl-bandsave'));
      expect(state.saveAgeBandEdit).toHaveBeenCalledTimes(1);
    });

    it('handleAgeBandCancel clears editing id and band draft', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('tbl-bandcancel'));
      expect(state.setEditingAgeBandId).toHaveBeenCalledWith(null);
      expect(state.setBandDraft).toHaveBeenCalledWith(null);
    });

    it('onConfirmDeleteBand is wired to setConfirmDeleteBand', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);
      fireEvent.click(screen.getByText('tbl-deleteband'));
      expect(state.setConfirmDeleteBand).toHaveBeenCalledWith({ id: 'b3', label: '46-55' });
    });

    it('handleConfirmAddBand calls addAgeBand', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);
      fireEvent.click(screen.getByText('tbl-addband'));
      expect(state.addAgeBand).toHaveBeenCalledTimes(1);
    });

    it('handleCancelAddBand exits add mode, reseeds new band and clears matrix error', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('tbl-canceladd'));
      expect(state.setAddBandMode).toHaveBeenCalledWith(false);
      expect(state.setNewBand).toHaveBeenCalledTimes(1);
      expect(state.setMatrixError).toHaveBeenCalledWith('');
    });

    it('handleNewBandChange merges a patch into the new band', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      fireEvent.click(screen.getByText('tbl-newbandchange'));
      const updater = state.setNewBand.mock.calls[0][0];
      expect(updater({ ageFrom: '0', ageTo: '35' })).toEqual({ ageFrom: '0', ageTo: 70 });
    });
  });

  describe('dialogs wiring', () => {
    it('wires confirm/dismiss callbacks for cancel, delete band, delete column and import', () => {
      const state = makeHookState();
      mockHook.mockReturnValue(state);
      render(<PremiumMatrixSection />);

      // Passthrough props
      expect(dialogsProps.onConfirmCancel).toBe(state.discardEdit);
      expect(dialogsProps.onConfirmDeleteBand).toBe(state.removeAgeBand);
      expect(dialogsProps.onConfirmDeleteColumn).toBe(state.removeCoverageColumn);
      expect(dialogsProps.onRunImport).toBe(state.runImport);
      expect(dialogsProps.setImportText).toBeUndefined();
      expect(dialogsProps.onImportTextChange).toBe(state.setImportText);

      // Inline dismiss handlers
      fireEvent.click(screen.getByText('dlg-dismisscancel'));
      expect(state.setConfirmCancel).toHaveBeenCalledWith(false);

      fireEvent.click(screen.getByText('dlg-dismissdeleteband'));
      expect(state.setConfirmDeleteBand).toHaveBeenCalledWith(null);

      fireEvent.click(screen.getByText('dlg-dismissdeletecol'));
      expect(state.setConfirmDeleteColumn).toHaveBeenCalledWith(null);

      fireEvent.click(screen.getByText('dlg-importerrorclear'));
      expect(state.setImportError).toHaveBeenCalledWith('');

      fireEvent.click(screen.getByText('dlg-closeimport'));
      expect(state.setImportOpen).toHaveBeenCalledWith(false);
    });
  });
});
