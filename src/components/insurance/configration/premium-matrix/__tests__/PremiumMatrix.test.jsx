import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hookMock = vi.hoisted(() => ({ value: {} }));

vi.mock('../usePremiumMatrix', () => ({
  usePremiumMatrix: () => hookMock.value,
}));

vi.mock('../../SectionCard', () => ({
  SectionCard: ({ title, subtitle, action, children }) => (
    <section>
      <h2>{title}</h2>
      <p>{subtitle}</p>
      <div>{action}</div>
      <div>{children}</div>
    </section>
  ),
}));

vi.mock('../CoverageColumnsBar', () => ({
  default: ({ onChangeLakh, onRemove, onAddBand, onAddInline }) => (
    <div data-testid="coverage-bar">
      <button onClick={() => onChangeLakh?.('si-1', 5)}>change-lakh</button>
      <button onClick={() => onRemove?.({ id: 'si-1', lakh: 1 })}>remove-col</button>
      <button onClick={() => onAddBand?.()}>add-band</button>
      <button onClick={() => onAddInline?.()}>add-inline</button>
    </div>
  ),
}));

vi.mock('../PremiumMatrixActions', () => ({
  default: ({ onEdit, onSave, onCancel, onImport }) => (
    <div data-testid="actions">
      <button onClick={onEdit}>edit</button>
      <button onClick={onSave}>save</button>
      <button onClick={onCancel}>cancel</button>
      <button onClick={onImport}>import</button>
    </div>
  ),
}));

vi.mock('../PremiumMatrixTable', () => ({
  default: ({
    onGlobalPremiumChange,
    onBandChange,
    onAgeBandStartEdit,
    onAgeBandCancel,
    onAddBand,
    onCancelAddBand,
    onNewBandChange,
  }) => (
    <div data-testid="table">
      <button onClick={() => onGlobalPremiumChange?.('ag-1', 'si-1', 9000)}>global-prem</button>
      <button onClick={() => onBandChange?.({ premiums: { 'si-1': 5 } })}>band-change</button>
      <button onClick={() => onAgeBandStartEdit?.({ id: 'ag-1', ageFrom: 0, ageTo: 35 })}>
        band-start
      </button>
      <button onClick={() => onAgeBandCancel?.()}>band-cancel</button>
      <button onClick={() => onAddBand?.()}>confirm-add-band</button>
      <button onClick={() => onCancelAddBand?.()}>cancel-add-band</button>
      <button onClick={() => onNewBandChange?.({ ageFrom: 40 })}>new-band-change</button>
    </div>
  ),
}));

vi.mock('../PremiumMatrixDialogs', () => ({
  default: ({
    onDismissCancel,
    onDismissDeleteBand,
    onDismissDeleteColumn,
    onImportErrorClear,
    onCloseImport,
  }) => (
    <div data-testid="dialogs">
      <button onClick={onDismissCancel}>dismiss</button>
      <button onClick={onDismissDeleteBand}>dismiss-band</button>
      <button onClick={onDismissDeleteColumn}>dismiss-col</button>
      <button onClick={onImportErrorClear}>clear-import-err</button>
      <button onClick={onCloseImport}>close-import</button>
    </div>
  ),
}));

vi.mock('../utils', () => ({
  defaultNewAgeBand: () => ({ ageFrom: '', ageTo: '', premiums: {} }),
}));

vi.mock('lucide-react', () => ({
  AlertCircle: () => <span data-testid="icon" />,
  FileSpreadsheet: () => <span data-testid="icon" />,
}));

import PremiumMatrixSection from '../PremiumMatrix';

function baseHook(overrides = {}) {
  return {
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    editing: false,
    dirty: false,
    addBandMode: false,
    addCoverageMode: false,
    matrixError: '',
    coverageColumns: [
      { id: 'si-1', lakh: 1 },
      { id: 'si-2', lakh: 2 },
    ],
    ageBands: [{ id: 'ag-1', ageFrom: 0, ageTo: 35, premiums: {} }],
    matrix: {},
    manageCoveragesOpen: false,
    setManageCoveragesOpen: vi.fn(),
    changeColumnLakh: vi.fn(),
    addCoverageColumn: vi.fn(),
    startAddCoverageMode: vi.fn(),
    startAddBandMode: vi.fn(),
    setConfirmDeleteColumn: vi.fn(),
    addCoverageColumnMutation: { isPending: false },
    deleteSumInsuredMutation: { isPending: false },
    editingAgeBandId: null,
    bandDraft: null,
    newBand: { ageFrom: '', ageTo: '', premiums: {} },
    addAgeBandMutation: { isPending: false },
    deleteAgeBandMutation: { isPending: false },
    setDraft: vi.fn(),
    setBandDraft: vi.fn(),
    setEditingAgeBandId: vi.fn(),
    saveAgeBandEdit: vi.fn(),
    setConfirmDeleteBand: vi.fn(),
    addAgeBand: vi.fn(),
    setAddBandMode: vi.fn(),
    setNewBand: vi.fn(),
    setMatrixError: vi.fn(),
    newCoverage: { lakh: '', premiums: {} },
    saveNewCoverageColumn: vi.fn(),
    cancelAddCoverageMode: vi.fn(),
    changeNewCoverage: vi.fn(),
    onCoverageDraftChange: vi.fn(),
    startEdit: vi.fn(),
    handleSave: vi.fn(),
    requestCancel: vi.fn(),
    openImport: vi.fn(),
    confirmCancel: false,
    discardEdit: vi.fn(),
    setConfirmCancel: vi.fn(),
    confirmDeleteBand: null,
    removeAgeBand: vi.fn(),
    confirmDeleteColumn: null,
    removeCoverageColumn: vi.fn(),
    importOpen: false,
    importText: '',
    importError: '',
    setImportText: vi.fn(),
    setImportError: vi.fn(),
    runImport: vi.fn(),
    setImportOpen: vi.fn(),
    ...overrides,
  };
}

describe('PremiumMatrixSection', () => {
  beforeEach(() => {
    hookMock.value = baseHook();
  });

  it('renders loading state', () => {
    hookMock.value = baseHook({ isLoading: true });
    render(<PremiumMatrixSection />);
    expect(screen.getByText('Loading premium matrix...')).toBeInTheDocument();
  });

  it('renders error state with retry', () => {
    const refetch = vi.fn();
    hookMock.value = baseHook({ isError: true, error: { message: 'boom' }, refetch });
    render(<PremiumMatrixSection />);
    expect(screen.getByText('boom')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(refetch).toHaveBeenCalled();
  });

  it('renders error state with fallback message', () => {
    hookMock.value = baseHook({ isError: true, error: null });
    render(<PremiumMatrixSection />);
    expect(screen.getByText('Failed to load premium matrix.')).toBeInTheDocument();
  });

  it('renders populated matrix with table, coverage bar and actions', () => {
    render(<PremiumMatrixSection />);
    expect(screen.getByTestId('table')).toBeInTheDocument();
    expect(screen.getByTestId('coverage-bar')).toBeInTheDocument();
    expect(screen.getByTestId('actions')).toBeInTheDocument();
  });

  it('shows matrix error message when present', () => {
    hookMock.value = baseHook({ matrixError: 'overlap!' });
    render(<PremiumMatrixSection />);
    expect(screen.getByText('overlap!')).toBeInTheDocument();
  });

  it('action buttons call hook handlers', () => {
    const startEdit = vi.fn();
    const handleSave = vi.fn();
    const requestCancel = vi.fn();
    const openImport = vi.fn();
    hookMock.value = baseHook({ startEdit, handleSave, requestCancel, openImport });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('edit'));
    fireEvent.click(screen.getByText('save'));
    fireEvent.click(screen.getByText('cancel'));
    fireEvent.click(screen.getByText('import'));
    expect(startEdit).toHaveBeenCalled();
    expect(handleSave).toHaveBeenCalled();
    expect(requestCancel).toHaveBeenCalled();
    expect(openImport).toHaveBeenCalled();
  });

  it('coverage bar handlers wire through', () => {
    const changeColumnLakh = vi.fn();
    const setConfirmDeleteColumn = vi.fn();
    const startAddBandMode = vi.fn();
    const startAddCoverageMode = vi.fn();
    hookMock.value = baseHook({
      changeColumnLakh,
      setConfirmDeleteColumn,
      startAddBandMode,
      startAddCoverageMode,
    });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('change-lakh'));
    fireEvent.click(screen.getByText('remove-col'));
    fireEvent.click(screen.getByText('add-band'));
    fireEvent.click(screen.getByText('add-inline'));
    expect(changeColumnLakh).toHaveBeenCalledWith('si-1', 5);
    expect(setConfirmDeleteColumn).toHaveBeenCalledWith({ id: 'si-1', label: '1L' });
    expect(startAddBandMode).toHaveBeenCalled();
    expect(startAddCoverageMode).toHaveBeenCalled();
  });

  it('handleGlobalPremiumChange updates draft via setDraft', () => {
    const setDraft = vi.fn();
    hookMock.value = baseHook({ setDraft });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('global-prem'));
    expect(setDraft).toHaveBeenCalled();
    // exercise the updater function
    const updater = setDraft.mock.calls[0][0];
    expect(updater(null)).toBeNull();
    const next = updater({ ageBands: [{ id: 'ag-1', premiums: {} }] });
    expect(next.ageBands[0].premiums['si-1']).toBe(9000);
  });

  it('handleBandChange merges patch via setBandDraft', () => {
    const setBandDraft = vi.fn();
    hookMock.value = baseHook({ setBandDraft });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('band-change'));
    const updater = setBandDraft.mock.calls[0][0];
    expect(updater(null)).toBeNull();
    const merged = updater({ premiums: { 'si-2': 1 } });
    expect(merged.premiums['si-1']).toBe(5);
    expect(merged.premiums['si-2']).toBe(1);
  });

  it('handleBandChange without existing premiums', () => {
    const setBandDraft = vi.fn();
    hookMock.value = baseHook({ setBandDraft });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('band-change'));
    const updater = setBandDraft.mock.calls[0][0];
    const merged = updater({ ageFrom: 0 });
    expect(merged.premiums['si-1']).toBe(5);
  });

  it('handleAgeBandStartEdit sets editing id and draft', () => {
    const setEditingAgeBandId = vi.fn();
    const setBandDraft = vi.fn();
    hookMock.value = baseHook({ setEditingAgeBandId, setBandDraft });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('band-start'));
    expect(setEditingAgeBandId).toHaveBeenCalledWith('ag-1');
    expect(setBandDraft).toHaveBeenCalledWith({ ageFrom: 0, ageTo: 35 });
  });

  it('handleAgeBandCancel clears editing', () => {
    const setEditingAgeBandId = vi.fn();
    const setBandDraft = vi.fn();
    hookMock.value = baseHook({ setEditingAgeBandId, setBandDraft });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('band-cancel'));
    expect(setEditingAgeBandId).toHaveBeenCalledWith(null);
    expect(setBandDraft).toHaveBeenCalledWith(null);
  });

  it('handleConfirmAddBand calls addAgeBand', () => {
    const addAgeBand = vi.fn();
    hookMock.value = baseHook({ addAgeBand });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('confirm-add-band'));
    expect(addAgeBand).toHaveBeenCalled();
  });

  it('handleCancelAddBand resets add-band state', () => {
    const setAddBandMode = vi.fn();
    const setNewBand = vi.fn();
    const setMatrixError = vi.fn();
    hookMock.value = baseHook({ setAddBandMode, setNewBand, setMatrixError });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('cancel-add-band'));
    expect(setAddBandMode).toHaveBeenCalledWith(false);
    expect(setNewBand).toHaveBeenCalled();
    expect(setMatrixError).toHaveBeenCalledWith('');
  });

  it('handleNewBandChange patches newBand', () => {
    const setNewBand = vi.fn();
    hookMock.value = baseHook({ setNewBand });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('new-band-change'));
    const updater = setNewBand.mock.calls[0][0];
    expect(updater({ ageFrom: 0, premiums: {} })).toMatchObject({ ageFrom: 40 });
  });

  it('dialog dismiss handler wires through', () => {
    const setConfirmCancel = vi.fn();
    hookMock.value = baseHook({ setConfirmCancel });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('dismiss'));
    expect(setConfirmCancel).toHaveBeenCalledWith(false);
  });

  it('dialog delete-band/column dismiss handlers wire through', () => {
    const setConfirmDeleteBand = vi.fn();
    const setConfirmDeleteColumn = vi.fn();
    hookMock.value = baseHook({ setConfirmDeleteBand, setConfirmDeleteColumn });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('dismiss-band'));
    fireEvent.click(screen.getByText('dismiss-col'));
    expect(setConfirmDeleteBand).toHaveBeenCalledWith(null);
    expect(setConfirmDeleteColumn).toHaveBeenCalledWith(null);
  });

  it('dialog import error-clear and close handlers wire through', () => {
    const setImportError = vi.fn();
    const setImportOpen = vi.fn();
    hookMock.value = baseHook({ setImportError, setImportOpen });
    render(<PremiumMatrixSection />);
    fireEvent.click(screen.getByText('clear-import-err'));
    fireEvent.click(screen.getByText('close-import'));
    expect(setImportError).toHaveBeenCalledWith('');
    expect(setImportOpen).toHaveBeenCalledWith(false);
  });
});
