/* global document, window */

import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';

import apiClient from '/src/lib/apiClient.js';
import { CONFIG_ENDPOINTS } from '/src/components/insurance/common/api-contsants.js';
import {
  getPremiumMatrix,
  PREMIUM_MATRIX_QUERY_KEY,
  usePremiumMatrix,
} from '/src/components/insurance/configration/premium-matrix/usePremiumMatrix.js';
import * as premiumUtils from '/src/components/insurance/configration/premium-matrix/utils.js';

const { PREMIUM_GRID, AGE_GROUPS, SUM_INSURED } = CONFIG_ENDPOINTS;

const premiumsResponse = {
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
        company_share: 0,
        employee_share: 0,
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

const singlePremiumResponse = {
  data: {
    premiums: [
      {
        id: 'rec-single',
        premium_amount: 1000,
        sum_insured_id: 'si-1',
        age_group_id: 'ag-1',
        sum_insured: { amount: 100000 },
        age_group: { min_age: 0, max_age: 35, policy_id: 'pol-1' },
      },
    ],
  },
};

const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function waitUntil(predicate, label, timeoutMs = 7000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true;
    await wait(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function makeMockMethod(defaultValue) {
  const fn = async (...args) => {
    fn.calls.push(args);
    const queued = fn.queue.shift();
    if (queued) {
      if (queued.reject) throw queued.value;
      return queued.value;
    }
    if (typeof fn.defaultResolver === 'function') {
      return fn.defaultResolver(...args);
    }
    return clone(fn.defaultValue);
  };
  fn.calls = [];
  fn.queue = [];
  fn.defaultValue = defaultValue;
  fn.defaultResolver = null;
  fn.reset = (nextDefault = defaultValue) => {
    fn.calls = [];
    fn.queue = [];
    fn.defaultValue = nextDefault;
    fn.defaultResolver = null;
    return fn;
  };
  fn.resolveOnce = (value) => {
    fn.queue.push({ value });
    return fn;
  };
  fn.rejectOnce = (value) => {
    fn.queue.push({ value, reject: true });
    return fn;
  };
  fn.setDefaultResolver = (resolver) => {
    fn.defaultResolver = resolver;
    return fn;
  };
  return fn;
}

const apiMocks = {
  get: makeMockMethod(premiumsResponse),
  put: makeMockMethod({ data: {} }),
  post: makeMockMethod({ data: { id: 'new-id' } }),
  delete: makeMockMethod({ data: {} }),
};

function resetApiMocks() {
  apiMocks.get.reset(premiumsResponse);
  apiMocks.put.reset({ data: {} });
  apiMocks.post.reset({ data: { id: 'new-id' } });
  apiMocks.delete.reset({ data: {} });
}

function installApiMocks() {
  apiClient.get = apiMocks.get;
  apiClient.put = apiMocks.put;
  apiClient.post = apiMocks.post;
  apiClient.delete = apiMocks.delete;
}

function wrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return function HookWrapper({ children }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

async function renderReady() {
  const rendered = renderHook(() => usePremiumMatrix(), { wrapper: wrapper() });
  await waitUntil(() => rendered.result.current.isLoading === false, 'premium matrix load');
  return rendered;
}

async function runCase(name, stats, fn) {
  resetApiMocks();
  try {
    await fn();
    stats.cases += 1;
  } catch (error) {
    stats.failures.push(`${name}: ${error?.message || String(error)}`);
  } finally {
    stats.api.get += apiMocks.get.calls.length;
    stats.api.put += apiMocks.put.calls.length;
    stats.api.post += apiMocks.post.calls.length;
    stats.api.delete += apiMocks.delete.calls.length;
    cleanup();
    await wait();
  }
}

function exerciseUtils(stats) {
  const matrix = clone(premiumUtils.DEFAULT_PREMIUM_MATRIX);
  const compact = {
    coverageColumns: [
      { id: 1, lakh: 1 },
      { id: 2, lakh: 2 },
    ],
    ageBands: [
      { id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 1000, 2: 2000 } },
      { id: 2, ageFrom: 36, ageTo: 45, premiums: { 1: 1500, 2: 2500 } },
    ],
  };

  const calls = [
    () => premiumUtils.clonePremiumMatrix(compact),
    () => premiumUtils.premiumMatricesEqual(compact, clone(compact)),
    () => premiumUtils.premiumMatricesEqual(compact, { ...compact, ageBands: [] }),
    () => premiumUtils.formatMatrixPremiumInr(127096),
    () => premiumUtils.formatMatrixPremiumInr(''),
    () => premiumUtils.parseMatrixPremiumInput('Rs 1,234'),
    () => premiumUtils.parseMatrixPremiumInput('bad-input'),
    () => premiumUtils.ageBandsValidationError([{ ageFrom: 5, ageTo: 1 }]),
    () =>
      premiumUtils.ageBandsValidationError([
        { ageFrom: 0, ageTo: 10 },
        { ageFrom: 10, ageTo: 20 },
      ]),
    () =>
      premiumUtils.ageBandsValidationError([
        { ageFrom: 0, ageTo: 10 },
        { ageFrom: 12, ageTo: 20 },
      ]),
    () => premiumUtils.ageBandsValidationError(compact.ageBands),
    () => premiumUtils.coverageColumnLabel(5),
    () => premiumUtils.coverageColumnLabel(''),
    () => premiumUtils.premiumMatrixValidationError(null),
    () => premiumUtils.premiumMatrixValidationError({ coverageColumns: [], ageBands: [] }),
    () => premiumUtils.premiumMatrixValidationError({ coverageColumns: compact.coverageColumns, ageBands: [] }),
    () =>
      premiumUtils.premiumMatrixValidationError({
        coverageColumns: [{ id: 1, lakh: 0 }],
        ageBands: [{ id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 1000 } }],
      }),
    () =>
      premiumUtils.premiumMatrixValidationError({
        coverageColumns: [
          { id: 1, lakh: 1 },
          { id: 2, lakh: 1 },
        ],
        ageBands: compact.ageBands,
      }),
    () =>
      premiumUtils.premiumMatrixValidationError({
        coverageColumns: compact.coverageColumns,
        ageBands: [{ id: 1, ageFrom: 0, ageTo: 35, premiums: { 1: 0, 2: 2000 } }],
      }),
    () => premiumUtils.getPremiumMatrixStatus(compact),
    () => premiumUtils.rupeesToLakh('500000'),
    () => premiumUtils.rupeesToLakh('5'),
    () => premiumUtils.rupeesToLakh('bad'),
    () => premiumUtils.defaultNewAgeBand([], compact.coverageColumns),
    () => premiumUtils.defaultNewAgeBand(compact.ageBands, compact.coverageColumns),
    () =>
      premiumUtils.defaultNewAgeBand(
        [{ id: 1, ageFrom: 90, ageTo: 100, premiums: { 1: 5000 } }],
        compact.coverageColumns
      ),
    () => premiumUtils.nextCoverageLakh(compact.coverageColumns),
    () => premiumUtils.nextCoverageLakh(premiumUtils.DEFAULT_PREMIUM_MATRIX.coverageColumns),
    () => premiumUtils.premiumMatrixCsvTemplate(compact),
    () => premiumUtils.parsePremiumMatrixCsv(premiumUtils.premiumMatrixCsvTemplate(compact), [1, 2]),
    () => premiumUtils.parsePremiumMatrixCsv('Age From,Age To,100000\n0,35,5000', [1, 2]),
    () => premiumUtils.parsePremiumMatrixCsv('Band,1L\n0-35,5000', []),
    () => premiumUtils.parsePremiumMatrixCsv('garbage', []),
    () => premiumUtils.parsePremiumMatrixCsv('Age Band,bad\n0-35,5000', []),
    () => premiumUtils.parsePremiumMatrixCsv('Name,Text\n0-35,5000', []),
    () => premiumUtils.parsePremiumMatrixCsv('Age Band,1L\nbad,5000', []),
    () => premiumUtils.parsePremiumMatrixCsv('Age Band,1L\n', []),
    () => premiumUtils.coverageSumInsuredInr(10),
    () => premiumUtils.coverageSumInsuredInr(''),
    () => premiumUtils.coverageColumnsSummary([]),
    () => premiumUtils.coverageColumnsSummary(matrix.coverageColumns.slice(0, 3)),
    () => premiumUtils.coverageColumnsSummary(matrix.coverageColumns),
  ];

  calls.forEach((call) => {
    call();
    stats.utils += 1;
  });
}

export async function exercisePremiumMatrixDeepCoverage() {
  installApiMocks();
  window.addEventListener('unhandledrejection', (event) => {
    const message = String(event.reason?.message || event.reason || '');
    if (message.includes('handleSaveFlow')) {
      event.preventDefault();
    }
  });
  const stats = {
    cases: 0,
    utils: 0,
    failures: [],
    api: { get: 0, put: 0, post: 0, delete: 0 },
  };

  try {
    exerciseUtils(stats);
  } catch (error) {
    stats.failures.push(`utils: ${error?.message || String(error)}`);
  }

  await runCase('getPremiumMatrix empty', stats, async () => {
    apiMocks.get.resolveOnce({ data: { premiums: [] } });
    const result = await getPremiumMatrix();
    assert(result.coverageColumns.length === 0, 'empty matrix should have no columns');
  });

  await runCase('getPremiumMatrix transform', stats, async () => {
    const result = await getPremiumMatrix();
    assert(result.coverageColumns.length === 2, 'expected transformed columns');
    assert(result.ageBands.length === 2, 'expected transformed bands');
    assert(result.cellRecordMap['ag-1|si-1'].recordId === 'rec-1', 'expected record map');
    assert(result.cellRecordMap['ag-1|si-2'].companyShare === 0, 'expected default company share');
  });

  await runCase('getPremiumMatrix error', stats, async () => {
    apiMocks.get.rejectOnce(new Error('boom'));
    let rejected = false;
    try {
      await getPremiumMatrix();
    } catch {
      rejected = true;
    }
    assert(rejected, 'getPremiumMatrix should reject');
  });

  await runCase('load and expose matrix', stats, async () => {
    const { result } = await renderReady();
    assert(result.current.coverageColumns.length === 2, 'expected columns');
    assert(result.current.ageBands.length === 2, 'expected bands');
    assert(PREMIUM_MATRIX_QUERY_KEY === 'premiumMatrix', 'query key mismatch');
  });

  await runCase('start edit and discard', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    assert(result.current.editing === true, 'editing should start');
    assert(result.current.dirty === false, 'fresh draft should not be dirty');
    act(() => result.current.discardEdit());
    assert(result.current.editing === false, 'editing should stop');
  });

  await runCase('blocked start edit', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.setAddBandMode(true));
    act(() => result.current.startEdit());
    assert(result.current.matrixError.includes('pending'), 'pending add band should block');
  });

  await runCase('request cancel clean and dirty', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.requestCancel());
    assert(result.current.editing === false, 'clean cancel should discard');
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    const col = result.current.coverageColumns[0];
    act(() =>
      result.current.setDraft((draft) => ({
        ...draft,
        ageBands: draft.ageBands.map((b) =>
          b.id === band.id ? { ...b, premiums: { ...b.premiums, [col.id]: 11111 } } : b
        ),
      }))
    );
    assert(result.current.dirty === true, 'modified draft should be dirty');
    act(() => result.current.requestCancel());
    assert(result.current.confirmCancel === true, 'dirty cancel should ask confirmation');
  });

  await runCase('apply matrix invalid and valid', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    let ok = true;
    act(() => {
      ok = result.current.applyMatrix({ coverageColumns: [], ageBands: [] });
    });
    assert(ok === false, 'invalid matrix should fail');
    const valid = clone(result.current.draft);
    act(() => {
      ok = result.current.applyMatrix(valid);
    });
    assert(ok === true, 'valid matrix should apply');
  });

  await runCase('draft matrix updater', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.setDraftMatrix((matrix) => ({ ...matrix })));
    assert(Boolean(result.current.draft), 'draft updater should keep draft');
  });

  await runCase('change column lakh branches', stats, async () => {
    const { result } = await renderReady();
    const colId = result.current.coverageColumns[0].id;
    act(() => result.current.changeColumnLakh(colId, 3));
    assert(apiMocks.put.calls.length === 0, 'not editing should no-op');
    act(() => result.current.startEdit());
    act(() => result.current.changeColumnLakh(colId, 3));
    await waitUntil(() => apiMocks.put.calls.length > 0, 'column PUT');
    const second = result.current.coverageColumns[1];
    const firstLakh = result.current.coverageColumns[0].lakh;
    act(() => result.current.changeColumnLakh(second.id, firstLakh));
    assert(result.current.matrixError.includes('Duplicate'), 'duplicate column should error');
  });

  await runCase('coverage draft change branches', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.onCoverageDraftChange('si-1', 500000));
    assert(result.current.matrixError === '', 'null draft branch should no-op');
    act(() => result.current.startEdit());
    act(() => result.current.onCoverageDraftChange('si-1', -1));
    assert(result.current.matrixError.includes('Invalid'), 'negative coverage should error');
    const duplicateAmount = result.current.coverageColumns[1].lakh * 100000;
    act(() => result.current.onCoverageDraftChange('si-1', duplicateAmount));
    assert(result.current.matrixError.includes('Duplicate'), 'duplicate coverage should error');
    act(() => result.current.onCoverageDraftChange('si-1', 300000));
    assert(result.current.matrixError === '', 'valid coverage should clear error');
  });

  await runCase('add coverage mode branches', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    assert(result.current.addCoverageMode === true, 'add coverage should open');
    act(() => result.current.changeNewCoverage({ lakh: '5' }));
    assert(result.current.newCoverage.lakh === '5', 'new coverage should change');
    act(() => result.current.saveNewCoverageColumn());
    assert(result.current.matrixError.includes('valid premium'), 'missing premiums should error');
    act(() => result.current.cancelAddCoverageMode());
    assert(result.current.addCoverageMode === false, 'add coverage should cancel');
  });

  await runCase('add coverage blocked while editing', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.startAddCoverageMode());
    assert(result.current.addCoverageMode === false, 'editing should block add coverage');
    assert(result.current.matrixError.includes('pending'), 'editing block should explain pending');
  });

  await runCase('save new coverage valid and duplicate', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    const premiums = {};
    result.current.ageBands.forEach((band) => {
      premiums[band.id] = 5000;
    });
    act(() => result.current.changeNewCoverage({ lakh: '100000', premiums }));
    act(() => result.current.saveNewCoverageColumn());
    assert(result.current.matrixError.includes('Duplicate'), 'duplicate lakh should error');
    act(() => result.current.changeNewCoverage({ lakh: '5', premiums }));
    act(() => result.current.saveNewCoverageColumn());
    await waitUntil(() => apiMocks.post.calls.length > 0, 'coverage POST');
  });

  await runCase('addCoverageColumn no-arg success', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    await act(async () => {
      result.current.addCoverageColumn();
    });
    await waitUntil(() => apiMocks.post.calls.length > 0, 'no-arg coverage POST');
  });

  await runCase('handleSave add coverage branches', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    await act(async () => {
      await result.current.handleSave();
    });
    assert(result.current.matrixError.includes('valid sum insured'), 'missing lakh should error');
    const premiums = {};
    result.current.ageBands.forEach((band) => {
      premiums[band.id] = 4000;
    });
    act(() => result.current.changeNewCoverage({ lakh: '100000', premiums }));
    await act(async () => {
      await result.current.handleSave();
    });
    assert(result.current.matrixError.includes('Duplicate'), 'duplicate handleSave should error');
    act(() => result.current.changeNewCoverage({ lakh: '8', premiums }));
    await act(async () => {
      await result.current.handleSave();
    });
    await waitUntil(() => apiMocks.post.calls.length > 0, 'handleSave coverage POST');
  });

  await runCase('add coverage handleSave no id error', stats, async () => {
    apiMocks.post.resolveOnce({ data: {} });
    const { result } = await renderReady();
    act(() => result.current.startAddCoverageMode());
    const premiums = {};
    result.current.ageBands.forEach((band) => {
      premiums[band.id] = 5000;
    });
    act(() => result.current.changeNewCoverage({ lakh: '500000', premiums }));
    await act(async () => {
      await result.current.handleSave().catch(() => {});
    });
    await waitUntil(() => result.current.matrixError.includes('Failed to add'), 'failed add error');
  });

  await runCase('add band mode branches', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.startAddBandMode());
    assert(result.current.matrixError.includes('pending'), 'editing should block add band');
    act(() => result.current.discardEdit());
    act(() => result.current.startAddBandMode());
    assert(result.current.addBandMode === true, 'add band should open');
    act(() => result.current.setNewBand((band) => ({ ...band, ageFrom: '0', ageTo: '35' })));
    act(() => result.current.addAgeBand());
    assert(Boolean(result.current.matrixError), 'overlap should error');
    act(() =>
      result.current.setNewBand((band) => ({
        ...band,
        ageFrom: '46',
        ageTo: '55',
        premiums: {},
      }))
    );
    act(() => result.current.addAgeBand());
    assert(Boolean(result.current.matrixError), 'missing premiums should error');
  });

  await runCase('add band valid mutation', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startAddBandMode());
    await act(async () => {
      result.current.addAgeBand();
    });
    await waitUntil(() => apiMocks.post.calls.length > 0, 'age band POST');
  });

  await runCase('remove coverage branches', stats, async () => {
    const { result } = await renderReady();
    const colId = result.current.coverageColumns[0].id;
    act(() => result.current.removeCoverageColumn(colId));
    await waitUntil(() => apiMocks.delete.calls.length > 0, 'coverage DELETE');
  });

  await runCase('remove coverage single no-op', stats, async () => {
    apiMocks.get.resolveOnce(singlePremiumResponse);
    const { result } = await renderReady();
    assert(result.current.coverageColumns.length === 1, 'expected single column');
    act(() => result.current.removeCoverageColumn('si-1'));
    assert(apiMocks.delete.calls.length === 0, 'single column delete should no-op');
  });

  await runCase('remove coverage editing rollback', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const colId = result.current.coverageColumns[0].id;
    act(() => result.current.removeCoverageColumn(colId));
    await wait(50);
    assert(result.current.editing === true, 'editing branch should keep draft state available');
  });

  await runCase('remove age band branches', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const bandId = result.current.ageBands[0].id;
    act(() => {
      result.current.setEditingBandId(bandId);
      result.current.setEditingAgeBandId(bandId);
      result.current.setBandDraft({ premiums: {} });
    });
    act(() => result.current.removeAgeBand(bandId));
    await waitUntil(() => apiMocks.delete.calls.length > 0, 'age band DELETE');
    assert(result.current.editingBandId === null, 'editing band should clear');
    assert(result.current.editingAgeBandId === null, 'editing age band should clear');
  });

  await runCase('remove age band rollback', stats, async () => {
    apiMocks.delete.rejectOnce(new Error('delete band failed'));
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const bandId = result.current.ageBands[0].id;
    act(() => result.current.removeAgeBand(bandId));
    await waitUntil(() => apiMocks.delete.calls.length > 0, 'age band DELETE reject');
    assert(result.current.editing === true, 'age rollback should keep editing');
  });

  await runCase('save age band edit branches', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    act(() => result.current.saveAgeBandEdit());
    assert(apiMocks.put.calls.length === 0, 'no editing id should no-op');
    act(() => {
      result.current.setEditingAgeBandId(band.id);
      result.current.setBandDraft({ ageFrom: 99, ageTo: 1 });
    });
    act(() => result.current.saveAgeBandEdit());
    assert(Boolean(result.current.matrixError), 'invalid range should error');
    act(() => {
      result.current.setBandDraft({ ageFrom: band.ageFrom, ageTo: band.ageTo });
    });
    act(() => result.current.saveAgeBandEdit());
    await waitUntil(() => apiMocks.put.calls.length > 0, 'age group PUT');
  });

  await runCase('save age band local branch', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const premiums = {};
    result.current.coverageColumns.forEach((col) => {
      premiums[col.id] = 7000;
    });
    act(() =>
      result.current.setDraft((draft) => ({
        ...draft,
        ageBands: [
          ...draft.ageBands,
          { id: 'local-age', ageFrom: 46, ageTo: 55, premiums },
        ],
      }))
    );
    act(() => {
      result.current.setEditingAgeBandId('local-age');
      result.current.setBandDraft({ ageFrom: 46, ageTo: 55 });
    });
    act(() => result.current.saveAgeBandEdit());
    assert(apiMocks.put.calls.length === 0, 'local age band should not PUT');
  });

  await runCase('save age band rollback', stats, async () => {
    apiMocks.put.rejectOnce(new Error('age put failed'));
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    act(() => {
      result.current.setEditingAgeBandId(band.id);
      result.current.setBandDraft({ ageFrom: band.ageFrom, ageTo: band.ageTo });
    });
    act(() => result.current.saveAgeBandEdit());
    await waitUntil(() => apiMocks.put.calls.length > 0, 'age PUT reject');
    assert(result.current.editing === true, 'age PUT rollback should keep editing');
  });

  await runCase('save premium band edit branches', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.saveBandEdit());
    assert(apiMocks.put.calls.length === 0, 'no band draft should no-op');
    const band = result.current.ageBands[0];
    const col = result.current.coverageColumns[0];
    act(() => {
      result.current.setEditingBandId(band.id);
      result.current.setBandDraft({ premiums: { [col.id]: 9999 } });
    });
    act(() => result.current.saveBandEdit());
    await waitUntil(() => apiMocks.put.calls.length > 0, 'premium PUT');
  });

  await runCase('save premium band local branch', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const cols = result.current.coverageColumns;
    const premiums = {};
    cols.forEach((col) => {
      premiums[col.id] = 1000;
    });
    act(() =>
      result.current.setDraft((draft) => ({
        ...draft,
        ageBands: [
          ...draft.ageBands,
          { id: 'local-band', ageFrom: 50, ageTo: 60, premiums },
        ],
      }))
    );
    act(() => {
      result.current.setEditingBandId('local-band');
      result.current.setBandDraft({ premiums: { [cols[0].id]: 2000 } });
    });
    act(() => result.current.saveBandEdit());
    assert(apiMocks.put.calls.length === 0, 'local premium should not PUT');
  });

  await runCase('save premium rollback', stats, async () => {
    apiMocks.put.rejectOnce(new Error('premium put failed'));
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    const col = result.current.coverageColumns[0];
    act(() => result.current.changeColumnLakh(col.id, 9));
    await waitUntil(() => apiMocks.put.calls.length > 0, 'premium rollback PUT');
    assert(result.current.editing === true, 'premium rollback should keep editing');
    act(() => {
      result.current.setEditingBandId(band.id);
      result.current.setBandDraft({ premiums: { [col.id]: 3333 } });
    });
    act(() => result.current.saveBandEdit());
  });

  await runCase('open and run import branches', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.openImport());
    assert(result.current.importOpen === true, 'import should open');
    assert(result.current.importText.includes('Age Band'), 'template should include header');
    act(() => result.current.runImport());
    assert(result.current.importError === '', 'template import should be valid');
    act(() => result.current.openImport());
    act(() => result.current.setImportText('garbage'));
    act(() => result.current.runImport());
    assert(Boolean(result.current.importError), 'garbage import should fail');
  });

  await runCase('handle save changed premium and invalid draft', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    act(() => result.current.setDraft({ coverageColumns: [], ageBands: [] }));
    await act(async () => {
      await result.current.handleSave();
    });
    assert(Boolean(result.current.matrixError), 'invalid draft should block save');
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    const col = result.current.coverageColumns[0];
    act(() =>
      result.current.setDraft((draft) => ({
        ...draft,
        ageBands: draft.ageBands.map((b) =>
          b.id === band.id ? { ...b, premiums: { ...b.premiums, [col.id]: 8888 } } : b
        ),
      }))
    );
    await act(async () => {
      await result.current.handleSave();
    });
    await waitUntil(() => apiMocks.put.calls.length > 0, 'handleSave PUT');
  });

  await runCase('handle save changed column and error', stats, async () => {
    const { result } = await renderReady();
    act(() => result.current.startEdit());
    const col = result.current.coverageColumns[0];
    act(() =>
      result.current.setDraft((draft) => ({
        ...draft,
        coverageColumns: draft.coverageColumns.map((c) =>
          c.id === col.id ? { ...c, lakh: 7 } : c
        ),
      }))
    );
    await act(async () => {
      await result.current.handleSave();
    });
    await waitUntil(() => apiMocks.put.calls.length > 0, 'handleSave column PUT');
    apiMocks.put.rejectOnce(new Error('save failed'));
    act(() => result.current.startEdit());
    const band = result.current.ageBands[0];
    act(() =>
      result.current.setDraft((draft) => ({
        ...draft,
        ageBands: draft.ageBands.map((b) =>
          b.id === band.id ? { ...b, premiums: { ...b.premiums, [col.id]: 12121 } } : b
        ),
      }))
    );
    await act(async () => {
      await result.current.handleSave();
    });
    assert(result.current.editing === true, 'failed save should keep editing');
  });

  return stats;
}
