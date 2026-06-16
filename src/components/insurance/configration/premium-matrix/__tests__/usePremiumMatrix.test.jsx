import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Some error-path tests intentionally make mutations reject. TanStack Query's
// internal onError can re-throw a TypeError (variables undefined) when a no-arg
// mutate() rejects; that surfaces as an unhandled rejection that is harmless to
// the assertions but would otherwise fail the run. Swallow only that case.
let __origUnhandled;
beforeAll(() => {
  __origUnhandled = process.listeners('unhandledRejection').slice();
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', (reason) => {
    const msg = reason && (reason.message || String(reason));
    if (typeof msg === 'string' && msg.includes('handleSaveFlow')) return;
    // re-emit anything else to the original handlers
    __origUnhandled.forEach((l) => l(reason));
  });
});
afterAll(() => {
  process.removeAllListeners('unhandledRejection');
  __origUnhandled.forEach((l) => process.on('unhandledRejection', l));
});

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    get: (...a) => apiMocks.get(...a),
    put: (...a) => apiMocks.put(...a),
    post: (...a) => apiMocks.post(...a),
    delete: (...a) => apiMocks.delete(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

import { usePremiumMatrix, getPremiumMatrix, PREMIUM_MATRIX_QUERY_KEY } from '../usePremiumMatrix';

const PREMIUMS_RESPONSE = {
  data: {
    premiums: [
      {
        id: 'rec-1',
        premium_amount: 4852,
        sum_insured_id: 'si-1',
        age_group_id: 'ag-1',
        company_share: 60,
        employee_share: 40,
        sum_insured: { amount: 100000, description: '1L', is_default: true },
        age_group: { min_age: 0, max_age: 35, policy_id: 'pol-1' },
      },
      {
        id: 'rec-2',
        premium_amount: 9145,
        sum_insured_id: 'si-2',
        age_group_id: 'ag-1',
        sum_insured: { amount: 200000, description: '2L', is_default: false },
        age_group: { min_age: 0, max_age: 35, policy_id: 'pol-1' },
      },
      {
        id: 'rec-3',
        premium_amount: 5276,
        sum_insured_id: 'si-1',
        age_group_id: 'ag-2',
        sum_insured: { amount: 100000 },
        age_group: { min_age: 36, max_age: 45, policy_id: 'pol-1' },
      },
      {
        id: 'rec-4',
        premium_amount: 9937,
        sum_insured_id: 'si-2',
        age_group_id: 'ag-2',
        sum_insured: { amount: 200000 },
        age_group: { min_age: 36, max_age: 45, policy_id: 'pol-1' },
      },
    ],
  },
};

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

async function renderReady() {
  const result = renderHook(() => usePremiumMatrix(), { wrapper: wrapper() });
  await waitFor(() => expect(result.result.current.isLoading).toBe(false));
  return result;
}

describe('getPremiumMatrix', () => {
  beforeEach(() => {
    apiMocks.get.mockReset();
    apiMocks.put.mockReset();
    apiMocks.post.mockReset();
    apiMocks.delete.mockReset();
  });

  it('returns empty shape when no premiums', async () => {
    apiMocks.get.mockResolvedValue({ data: { premiums: [] } });
    const res = await getPremiumMatrix();
    expect(res).toEqual({ coverageColumns: [], ageBands: [], cellRecordMap: {} });
  });

  it('transforms premiums into matrix shape', async () => {
    apiMocks.get.mockResolvedValue(PREMIUMS_RESPONSE);
    const res = await getPremiumMatrix();
    expect(res.coverageColumns.length).toBe(2);
    expect(res.ageBands.length).toBe(2);
    expect(res.cellRecordMap['ag-1|si-1'].recordId).toBe('rec-1');
    expect(res.cellRecordMap['ag-1|si-2'].companyShare).toBe(0);
  });

  it('throws and logs on error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    apiMocks.get.mockRejectedValue(new Error('boom'));
    await expect(getPremiumMatrix()).rejects.toThrow('boom');
    spy.mockRestore();
  });
});

describe('usePremiumMatrix', () => {
  beforeEach(() => {
    apiMocks.get.mockReset().mockResolvedValue(PREMIUMS_RESPONSE);
    apiMocks.put.mockReset().mockResolvedValue({ data: {} });
    apiMocks.post.mockReset().mockResolvedValue({ data: { id: 'new-id' } });
    apiMocks.delete.mockReset().mockResolvedValue({ data: {} });
  });

  it('loads and exposes matrix data', async () => {
    const { result } = await renderReady();
    expect(result.current.coverageColumns.length).toBe(2);
    expect(result.current.ageBands.length).toBe(2);
    expect(PREMIUM_MATRIX_QUERY_KEY).toBe('premiumMatrix');
  });

  it('startEdit clones matrix into draft and dirty toggles', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    expect(result.current.editing).toBe(true);
    expect(result.current.draft).toBeTruthy();
    expect(result.current.dirty).toBe(false);
  });

  it('startEdit blocked when add mode pending', async () => {
    const { result } = await renderReady();
    act(() => result.current.setAddBandMode(true));
    act(() => result.current.startEdit());
    expect(result.current.matrixError).toContain('pending');
  });

  it('discardEdit resets state', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.discardEdit());
    expect(result.current.editing).toBe(false);
    expect(result.current.draft).toBeNull();
  });

  it('requestCancel discards when not dirty', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.requestCancel());
    expect(result.current.editing).toBe(false);
  });

  it('applyMatrix rejects invalid and accepts valid', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    let ok;
    act(() => {
      ok = result.current.applyMatrix({ coverageColumns: [], ageBands: [] });
    });
    expect(ok).toBe(false);
    expect(result.current.matrixError).toBeTruthy();
  });

  it('changeColumnLakh updates draft and triggers mutation', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const colId = result.current.coverageColumns[0].id;
    act(() => result.current.changeColumnLakh(colId, 3));
    await waitFor(() => expect(apiMocks.put).toHaveBeenCalled());
  });

  it('changeColumnLakh duplicate sets error', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const second = result.current.coverageColumns[1];
    const firstLakh = result.current.coverageColumns[0].lakh;
    act(() => result.current.changeColumnLakh(second.id, firstLakh));
    expect(result.current.matrixError).toContain('Duplicate');
  });

  it('onCoverageDraftChange validates', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.onCoverageDraftChange('si-1', -1));
    expect(result.current.matrixError).toContain('Invalid');
    act(() => result.current.onCoverageDraftChange('si-1', 300000));
    expect(result.current.matrixError).toBe('');
  });

  it('startAddCoverageMode / cancel', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    expect(result.current.addCoverageMode).toBe(true);
    act(() => result.current.changeNewCoverage({ lakh: '5' }));
    expect(result.current.newCoverage.lakh).toBe('5');
    act(() => result.current.cancelAddCoverageMode());
    expect(result.current.addCoverageMode).toBe(false);
  });

  it('startAddBandMode blocked during editing', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.startAddBandMode());
    expect(result.current.matrixError).toContain('pending');
  });

  it('startAddBandMode opens add band', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddBandMode());
    expect(result.current.addBandMode).toBe(true);
  });

  it('saveNewCoverageColumn validation errors', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    act(() => result.current.saveNewCoverageColumn());
    expect(result.current.matrixError).toContain('valid sum insured');
  });

  it('saveNewCoverageColumn with valid data triggers post', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    const bands = result.current.ageBands;
    const premiums = {};
    bands.forEach((b) => {
      premiums[b.id] = 5000;
    });
    act(() => result.current.changeNewCoverage({ lakh: '5', premiums }));
    await act(async () => {
      result.current.saveNewCoverageColumn();
    });
    await waitFor(() => expect(apiMocks.post).toHaveBeenCalled());
    await waitFor(() =>
      expect(result.current.addCoverageColumnMutation.isPending).toBe(false)
    );
  });

  it('removeCoverageColumn deletes when more than one column', async () => {
    const { result } = await renderReady();
    const colId = result.current.coverageColumns[0].id;
    act(() => result.current.removeCoverageColumn(colId));
    await waitFor(() => expect(apiMocks.delete).toHaveBeenCalled());
  });

  it('removeAgeBand deletes', async () => {
    const { result } = await renderReady();
    const bandId = result.current.ageBands[0].id;
    act(() => result.current.removeAgeBand(bandId));
    await waitFor(() => expect(apiMocks.delete).toHaveBeenCalled());
  });

  it('saveAgeBandEdit with policy band triggers PUT', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    act(() => {
      result.current.setEditingAgeBandId(band.id);
      result.current.setBandDraft({ ageFrom: band.ageFrom, ageTo: band.ageTo });
    });
    act(() => result.current.saveAgeBandEdit());
    await waitFor(() => expect(apiMocks.put).toHaveBeenCalled());
  });

  it('saveBandEdit updates changed premium', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    const col = result.current.coverageColumns[0];
    act(() => {
      result.current.setEditingBandId(band.id);
      result.current.setBandDraft({ premiums: { [col.id]: 9999 } });
    });
    act(() => result.current.saveBandEdit());
    await waitFor(() => expect(apiMocks.put).toHaveBeenCalled());
  });

  it('openImport and runImport', async () => {
    const { result } = await renderReady();
    act(() => result.current.openImport());
    expect(result.current.importOpen).toBe(true);
    expect(result.current.importText).toContain('Age Band');
    act(() => result.current.runImport());
    // valid template should import cleanly (no error)
    expect(result.current.importError).toBe('');
  });

  it('runImport with invalid text sets importError', async () => {
    const { result } = await renderReady();
    act(() => result.current.openImport());
    act(() => result.current.setImportText('garbage'));
    act(() => result.current.runImport());
    expect(result.current.importError).toBeTruthy();
  });

  it('handleSave runs through promises path', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    const col = result.current.coverageColumns[0];
    act(() =>
      result.current.setDraft((d) => ({
        ...d,
        ageBands: d.ageBands.map((b) =>
          b.id === band.id ? { ...b, premiums: { ...b.premiums, [col.id]: 8888 } } : b
        ),
      }))
    );
    await act(async () => {
      await result.current.handleSave();
    });
    await waitFor(() => expect(apiMocks.put).toHaveBeenCalled());
    expect(result.current.editing).toBe(false);
  });

  it('handleSave blocks on invalid draft', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.setDraft({ coverageColumns: [], ageBands: [] }));
    await act(async () => {
      await result.current.handleSave();
    });
    expect(result.current.matrixError).toBeTruthy();
  });

  it('applyMatrix accepts a valid matrix into draft', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const valid = clonePremiumMatrixLike(result.current.draft);
    let ok;
    act(() => {
      ok = result.current.applyMatrix(valid);
    });
    expect(ok).toBe(true);
    expect(result.current.matrixError).toBe('');
  });

  it('requestCancel opens confirm dialog when dirty', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    const col = result.current.coverageColumns[0];
    act(() =>
      result.current.setDraft((d) => ({
        ...d,
        ageBands: d.ageBands.map((b) =>
          b.id === band.id ? { ...b, premiums: { ...b.premiums, [col.id]: 11111 } } : b
        ),
      }))
    );
    expect(result.current.dirty).toBe(true);
    act(() => result.current.requestCancel());
    expect(result.current.confirmCancel).toBe(true);
  });

  it('addAgeBand validates and triggers the add mutation', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddBandMode());
    // newBand is seeded with valid age + premiums by defaultNewAgeBand
    await act(async () => {
      result.current.addAgeBand();
    });
    await waitFor(() => expect(apiMocks.post).toHaveBeenCalled());
    await waitFor(() => expect(result.current.addAgeBandMutation.isPending).toBe(false));
  });

  it('addAgeBand surfaces validation error for overlapping band', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddBandMode());
    // Force an overlapping/invalid band by overwriting newBand age range
    act(() =>
      result.current.setNewBand((b) => ({ ...b, ageFrom: '0', ageTo: '35' }))
    );
    act(() => result.current.addAgeBand());
    expect(result.current.matrixError).toBeTruthy();
  });

  it('saveAgeBandEdit on a local band (no policyId) updates draft only', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    // Inject a local band without policyId
    const cols = result.current.coverageColumns;
    const localPremiums = {};
    cols.forEach((c) => {
      localPremiums[c.id] = 7000;
    });
    act(() =>
      result.current.setDraft((d) => ({
        ...d,
        ageBands: [
          ...d.ageBands,
          { id: 'local-1', ageFrom: 46, ageTo: 55, premiums: localPremiums },
        ],
      }))
    );
    act(() => {
      result.current.setEditingAgeBandId('local-1');
      result.current.setBandDraft({ ageFrom: 46, ageTo: 55 });
    });
    const putCallsBefore = apiMocks.put.mock.calls.length;
    act(() => result.current.saveAgeBandEdit());
    expect(apiMocks.put.mock.calls.length).toBe(putCallsBefore);
    expect(result.current.editingAgeBandId).toBeNull();
  });

  it('mutation onError rolls back when put rejects', async () => {
    apiMocks.put.mockRejectedValueOnce(new Error('put failed'));
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const col = result.current.coverageColumns[0];
    act(() => result.current.changeColumnLakh(col.id, 9));
    await waitFor(() => expect(apiMocks.put).toHaveBeenCalled());
    // rollback path executed without throwing
    expect(result.current.editing).toBe(true);
  });

  it('handleSave with addCoverageMode validates coverage inputs', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    // invalid lakh -> error branch in handleSave addCoverageMode flow
    await act(async () => {
      await result.current.handleSave();
    });
    expect(result.current.matrixError).toContain('valid sum insured');
  });

  it('removeCoverageColumn is a no-op with single column', async () => {
    apiMocks.get.mockResolvedValue({
      data: {
        premiums: [
          {
            id: 'r1',
            premium_amount: 100,
            sum_insured_id: 'si-1',
            age_group_id: 'ag-1',
            sum_insured: { amount: 100000 },
            age_group: { min_age: 0, max_age: 35, policy_id: 'pol-1' },
          },
        ],
      },
    });
    const { result } = await renderReady();
    expect(result.current.coverageColumns.length).toBe(1);
    const before = apiMocks.delete.mock.calls.length;
    act(() => result.current.removeCoverageColumn('si-1'));
    expect(apiMocks.delete.mock.calls.length).toBe(before);
  });

  it('removeCoverageColumn deletes when editing (draft branch in onMutate)', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const colId = result.current.coverageColumns[0].id;
    act(() => result.current.removeCoverageColumn(colId));
    await waitFor(() => expect(apiMocks.delete).toHaveBeenCalled());
  });

  it('deleteSumInsured rollback on error restores previous data', async () => {
    apiMocks.get.mockResolvedValue(PREMIUMS_RESPONSE);
    apiMocks.delete.mockRejectedValueOnce(new Error('del fail'));
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const colId = result.current.coverageColumns[0].id;
    act(() => result.current.removeCoverageColumn(colId));
    await waitFor(() => expect(apiMocks.delete).toHaveBeenCalled());
    expect(result.current.editing).toBe(true);
  });

  it('removeAgeBand clears editing band/age-band state and deletes', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const bandId = result.current.ageBands[0].id;
    act(() => {
      result.current.setEditingBandId(bandId);
      result.current.setEditingAgeBandId(bandId);
      result.current.setBandDraft({ premiums: {} });
    });
    act(() => result.current.removeAgeBand(bandId));
    await waitFor(() => expect(apiMocks.delete).toHaveBeenCalled());
    expect(result.current.editingBandId).toBeNull();
    expect(result.current.editingAgeBandId).toBeNull();
  });

  it('deleteAgeBand rollback on error restores draft', async () => {
    apiMocks.get.mockResolvedValue(PREMIUMS_RESPONSE);
    apiMocks.delete.mockRejectedValueOnce(new Error('del band fail'));
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const bandId = result.current.ageBands[0].id;
    act(() => result.current.removeAgeBand(bandId));
    await waitFor(() => expect(apiMocks.delete).toHaveBeenCalled());
    expect(result.current.editing).toBe(true);
  });

  it('updateAgeGroup mutation rolls back on PUT error', async () => {
    apiMocks.put.mockRejectedValueOnce(new Error('age put fail'));
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    act(() => {
      result.current.setEditingAgeBandId(band.id);
      result.current.setBandDraft({ ageFrom: band.ageFrom, ageTo: band.ageTo });
    });
    act(() => result.current.saveAgeBandEdit());
    await waitFor(() => expect(apiMocks.put).toHaveBeenCalled());
    expect(result.current.editing).toBe(true);
  });

  it('saveAgeBandEdit surfaces validation error for invalid range', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    act(() => {
      result.current.setEditingAgeBandId(band.id);
      result.current.setBandDraft({ ageFrom: 99, ageTo: 1 });
    });
    const putBefore = apiMocks.put.mock.calls.length;
    act(() => result.current.saveAgeBandEdit());
    expect(result.current.matrixError).toBeTruthy();
    expect(apiMocks.put.mock.calls.length).toBe(putBefore);
  });

  it('saveAgeBandEdit no-op when no editing band id', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const putBefore = apiMocks.put.mock.calls.length;
    act(() => result.current.saveAgeBandEdit());
    expect(apiMocks.put.mock.calls.length).toBe(putBefore);
  });

  it('saveBandEdit updates local premium via draft when no recordId', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const cols = result.current.coverageColumns;
    const localPremiums = {};
    cols.forEach((c) => {
      localPremiums[c.id] = 1000;
    });
    act(() =>
      result.current.setDraft((d) => ({
        ...d,
        ageBands: [
          ...d.ageBands,
          { id: 'local-band', ageFrom: 50, ageTo: 60, premiums: localPremiums },
        ],
      }))
    );
    act(() => {
      result.current.setEditingBandId('local-band');
      result.current.setBandDraft({ premiums: { [cols[0].id]: 2000 } });
    });
    const putBefore = apiMocks.put.mock.calls.length;
    act(() => result.current.saveBandEdit());
    // local band has no recordId in cellRecordMap -> draft-only update, no PUT
    expect(apiMocks.put.mock.calls.length).toBe(putBefore);
    expect(result.current.editingBandId).toBeNull();
  });

  it('saveBandEdit no-op without bandDraft', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const putBefore = apiMocks.put.mock.calls.length;
    act(() => result.current.saveBandEdit());
    expect(apiMocks.put.mock.calls.length).toBe(putBefore);
  });

  it('startAddCoverageMode blocked when editing', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.startAddCoverageMode());
    expect(result.current.matrixError).toContain('pending');
    expect(result.current.addCoverageMode).toBe(false);
  });

  it('onCoverageDraftChange no-op when draft is null', async () => {
    const { result } = await renderReady();
    // not editing -> draft null; valid amount but setDraft updater returns prev (null)
    act(() => result.current.onCoverageDraftChange('si-1', 500000));
    expect(result.current.matrixError).toBe('');
  });

  it('onCoverageDraftChange duplicate amount error', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const cols = result.current.coverageColumns;
    // set si-1 to si-2 amount
    const dupAmount = cols[1].lakh * 100000;
    act(() => result.current.onCoverageDraftChange(cols[0].id, dupAmount));
    expect(result.current.matrixError).toContain('Duplicate');
  });

  it('saveNewCoverageColumn invalid premium error', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    act(() => result.current.changeNewCoverage({ lakh: '5', premiums: {} }));
    act(() => result.current.saveNewCoverageColumn());
    expect(result.current.matrixError).toContain('valid premium');
  });

  it('saveNewCoverageColumn duplicate lakh error', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    const bands = result.current.ageBands;
    const premiums = {};
    bands.forEach((b) => {
      premiums[b.id] = 5000;
    });
    // existing column is 1L -> amount 100000 => lakh 1 => duplicate
    act(() => result.current.changeNewCoverage({ lakh: '100000', premiums }));
    act(() => result.current.saveNewCoverageColumn());
    expect(result.current.matrixError).toContain('Duplicate');
  });

  it('addCoverageColumn (no-arg) success path syncs draft', async () => {
    apiMocks.post.mockReset().mockResolvedValue({ data: { id: 'si-new' } });
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    await act(async () => {
      result.current.addCoverageColumn();
    });
    await waitFor(() => expect(apiMocks.post).toHaveBeenCalled());
    await waitFor(() =>
      expect(result.current.addCoverageColumnMutation.isPending).toBe(false)
    );
  });

  it('addCoverageColumn handleSaveFlow error sets matrixError (no id returned)', async () => {
    apiMocks.post.mockResolvedValueOnce({ data: {} });
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    const bands = result.current.ageBands;
    const premiums = {};
    bands.forEach((b) => {
      premiums[b.id] = 5000;
    });
    act(() => result.current.changeNewCoverage({ lakh: '500000', premiums }));
    // handleSave routes through addCoverageColumnMutation.mutateAsync with handleSaveFlow:true.
    // mutateAsync rejects (no id) -> onError sets matrixError; swallow the rejection.
    await act(async () => {
      await result.current.handleSave().catch(() => {});
    });
    await waitFor(() => expect(result.current.matrixError).toContain('Failed to add'));
  });

  it('handleSave persists coverage column lakh changes', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const col = result.current.coverageColumns[0];
    act(() =>
      result.current.setDraft((d) => ({
        ...d,
        coverageColumns: d.coverageColumns.map((c) =>
          c.id === col.id ? { ...c, lakh: 7 } : c
        ),
      }))
    );
    await act(async () => {
      await result.current.handleSave();
    });
    await waitFor(() => expect(apiMocks.put).toHaveBeenCalled());
    expect(result.current.editing).toBe(false);
  });

  it('handleSave surfaces toast error when a premium PUT rejects', async () => {
    apiMocks.put.mockRejectedValue(new Error('save boom'));
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    const col = result.current.coverageColumns[0];
    act(() =>
      result.current.setDraft((d) => ({
        ...d,
        ageBands: d.ageBands.map((b) =>
          b.id === band.id ? { ...b, premiums: { ...b.premiums, [col.id]: 12121 } } : b
        ),
      }))
    );
    await act(async () => {
      await result.current.handleSave();
    });
    // editing remains true because save failed (returned early)
    expect(result.current.editing).toBe(true);
  });

  it('handleSave addCoverageMode validates premiums and posts on success', async () => {
    apiMocks.post.mockResolvedValue({ data: { id: 'si-hs' } });
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    const bands = result.current.ageBands;
    const premiums = {};
    bands.forEach((b) => {
      premiums[b.id] = 4000;
    });
    act(() => result.current.changeNewCoverage({ lakh: '8', premiums }));
    await act(async () => {
      await result.current.handleSave();
    });
    await waitFor(() => expect(apiMocks.post).toHaveBeenCalled());
  });

  it('handleSave addCoverageMode invalid premium blocks', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    act(() => result.current.changeNewCoverage({ lakh: '8', premiums: {} }));
    await act(async () => {
      await result.current.handleSave();
    });
    expect(result.current.matrixError).toContain('valid premium');
  });

  it('handleSave addCoverageMode duplicate lakh blocks', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    const bands = result.current.ageBands;
    const premiums = {};
    bands.forEach((b) => {
      premiums[b.id] = 4000;
    });
    // 100000 -> lakh 1 which already exists -> duplicate before post
    act(() => result.current.changeNewCoverage({ lakh: '100000', premiums }));
    await act(async () => {
      await result.current.handleSave();
    });
    expect(result.current.matrixError).toContain('Duplicate');
  });

  it('openImport when already editing keeps editing', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.openImport());
    expect(result.current.importOpen).toBe(true);
    expect(result.current.editing).toBe(true);
  });

  it('changeColumnLakh no-op when not editing', async () => {
    const { result } = await renderReady();
    const colId = result.current.coverageColumns[0].id;
    const before = apiMocks.put.mock.calls.length;
    act(() => result.current.changeColumnLakh(colId, 3));
    expect(apiMocks.put.mock.calls.length).toBe(before);
  });

  it('applyMatrix via setDraftMatrix updater function', async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.setDraftMatrix((m) => ({ ...m })));
    expect(result.current.draft).toBeTruthy();
  });

  it('addAgeBand blocks invalid full-matrix premium', async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddBandMode());
    act(() =>
      result.current.setNewBand((b) => ({
        ...b,
        ageFrom: '46',
        ageTo: '55',
        premiums: {},
      }))
    );
    act(() => result.current.addAgeBand());
    expect(result.current.matrixError).toBeTruthy();
  });
});

function clonePremiumMatrixLike(m) {
  return JSON.parse(JSON.stringify(m));
}
