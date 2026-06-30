import { useEffect, useState, useRef } from 'react';
import {
  ageBandsValidationError,
  clonePremiumMatrix,
  coverageColumnLabel,
  defaultNewAgeBand,
  nextCoverageLakh,
  parsePremiumMatrixCsv,
  premiumMatricesEqual,
  premiumMatrixCsvTemplate,
  premiumMatrixValidationError,
} from './utils';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/lib/apiClient';
import { CONFIG_ENDPOINTS } from '../../common/api-contsants';
import { toast } from 'sonner';

const PREMIUM_MATRIX_QUERY_KEY = 'premiumMatrix';
const { PREMIUM_GRID, AGE_GROUPS, SUM_INSURED } = CONFIG_ENDPOINTS;

async function getPremiumMatrix() {
  try {
    const { data } = await apiClient.get(PREMIUM_GRID);
    const { premiums } = data || {};

    if (!premiums?.length) return { coverageColumns: [], ageBands: [], cellRecordMap: {} };

    const sumInsuredMap = new Map();
    const bandsMap = new Map();
    const cellRecordMap = {};

    premiums.forEach((pre) => {
      const {
        id,
        premium_amount,
        sum_insured,
        age_group,
        age_group_id,
        sum_insured_id,
        company_share,
        employee_share,
      } = pre;
      const { amount } = sum_insured || {};
      const { min_age, max_age, policy_id } = age_group || {};

      if (!sumInsuredMap.has(sum_insured_id)) {
        const { description, is_default } = sum_insured || {};
        sumInsuredMap.set(sum_insured_id, {
          id: sum_insured_id,
          lakh: amount / 100000,
          description,
          isDefault: is_default,
        });
      }

      if (!bandsMap.has(age_group_id)) {
        bandsMap.set(age_group_id, {
          id: age_group_id,
          ageFrom: min_age,
          ageTo: max_age,
          policyId: policy_id,
          premiums: {},
        });
      }
      const band = bandsMap.get(age_group_id);
      band.premiums[sum_insured_id] = premium_amount;

      cellRecordMap[`${age_group_id}|${sum_insured_id}`] = {
        recordId: id,
        companyShare: company_share ?? 0,
        employeeShare: employee_share ?? 0,
      };
    });

    const coverageColumns = Array.from(sumInsuredMap.values()).sort((a, b) => a.lakh - b.lakh);
    const ageBands = Array.from(bandsMap.values()).sort((a, b) => a.ageFrom - b.ageFrom);

    return { coverageColumns, ageBands, cellRecordMap };
  } catch (error) {
    console.error(error);
    throw error;
  }
}

export function usePremiumMatrix() {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [matrixError, setMatrixError] = useState('');
  const [addBandMode, setAddBandMode] = useState(false);
  const [newBand, setNewBand] = useState(() => defaultNewAgeBand([], []));
  const [confirmDeleteBand, setConfirmDeleteBand] = useState(null);
  const [confirmDeleteColumn, setConfirmDeleteColumn] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [editingBandId, setEditingBandId] = useState(null);
  const [editingAgeBandId, setEditingAgeBandId] = useState(null);
  const [bandDraft, setBandDraft] = useState(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [manageCoveragesOpen, setManageCoveragesOpen] = useState(false);
  const [addCoverageMode, setAddCoverageMode] = useState(false);
  const [newCoverage, setNewCoverage] = useState({ lakh: '', premiums: {} });
  const [saving, setSaving] = useState(false);
  const nextBandId = useRef(1);
  const nextColId = useRef(1);

  const {
    data,
    isPending: isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [PREMIUM_MATRIX_QUERY_KEY],
    queryFn: getPremiumMatrix,
    staleTime: 0,
  });

  const queryClient = useQueryClient();

  const updatePremiumMutation = useMutation({
    mutationFn: ({ recordId, payload }) => apiClient.put(`${PREMIUM_GRID}/${recordId}`, payload),
    onMutate: async ({ payload }) => {
      const { age_group_id, sum_insured_id, premium_amount } = payload;

      const previousData = queryClient.getQueryData([PREMIUM_MATRIX_QUERY_KEY]);
      const previousDraft = draft;

      queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], (old) => {
        if (!old) return old;
        return {
          ...old,
          ageBands: old.ageBands.map((b) =>
            b.id === age_group_id
              ? { ...b, premiums: { ...b.premiums, [sum_insured_id]: premium_amount } }
              : b
          ),
        };
      });

      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          ageBands: prev.ageBands.map((b) =>
            b.id === age_group_id
              ? { ...b, premiums: { ...b.premiums, [sum_insured_id]: premium_amount } }
              : b
          ),
        };
      });

      return { previousData, previousDraft };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], context.previousData);
      }
      if (context?.previousDraft) {
        setDraft(context.previousDraft);
      }
    },
    onSettled: () => {
      refetch();
    },
  });

  const updateAgeGroupMutation = useMutation({
    mutationFn: ({ ageGroupId, payload }) => apiClient.put(`${AGE_GROUPS}/${ageGroupId}`, payload),
    onMutate: async ({ ageGroupId, payload }) => {
      const { min_age, max_age } = payload;

      const previousData = queryClient.getQueryData([PREMIUM_MATRIX_QUERY_KEY]);
      const previousDraft = draft;

      queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], (old) => {
        if (!old) return old;
        return {
          ...old,
          ageBands: old.ageBands.map((b) =>
            b.id === ageGroupId ? { ...b, ageFrom: min_age, ageTo: max_age } : b
          ),
        };
      });

      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          ageBands: prev.ageBands.map((b) =>
            b.id === ageGroupId ? { ...b, ageFrom: min_age, ageTo: max_age } : b
          ),
        };
      });

      return { previousData, previousDraft };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], context.previousData);
      }
      if (context?.previousDraft) {
        setDraft(context.previousDraft);
      }
    },
    onSettled: () => {
      refetch();
    },
  });

  const updateSumInsuredMutation = useMutation({
    mutationFn: ({ sumInsuredId, payload }) =>
      apiClient.put(`${SUM_INSURED}/${sumInsuredId}`, payload),
    onMutate: async ({ sumInsuredId, payload }) => {
      const { amount } = payload;
      const lakh = amount / 100000;

      const previousData = queryClient.getQueryData([PREMIUM_MATRIX_QUERY_KEY]);
      const previousDraft = draft;

      queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], (old) => {
        if (!old) return old;
        return {
          ...old,
          coverageColumns: old.coverageColumns.map((c) =>
            c.id === sumInsuredId ? { ...c, lakh, name: payload.name } : c
          ),
        };
      });

      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          coverageColumns: prev.coverageColumns.map((c) =>
            c.id === sumInsuredId ? { ...c, lakh, name: payload.name } : c
          ),
        };
      });

      return { previousData, previousDraft };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], context.previousData);
      }
      if (context?.previousDraft) {
        setDraft(context.previousDraft);
      }
    },
    onSettled: () => {
      refetch();
    },
  });

  const apiMatrix = data || { coverageColumns: [], ageBands: [], cellRecordMap: {} };
  const matrix = editing && draft ? draft : apiMatrix;
  const { coverageColumns, ageBands } = matrix;
  const cellRecordMap = matrix.cellRecordMap || {};
  const dirty = editing && draft && !premiumMatricesEqual(draft, apiMatrix);

  useEffect(() => {
    if (!editing) return;
    const t = setTimeout(() => {
      const err = premiumMatrixValidationError(draft);
      setMatrixError(err ?? '');
    }, 300);
    return () => clearTimeout(t);
  }, [draft, editing]);

  const setDraftMatrix = (updater) => {
    setDraft((m) => (typeof updater === 'function' ? updater(m) : updater));
  };

  const applyMatrix = (next) => {
    const err = premiumMatrixValidationError(next);
    if (err) {
      setMatrixError(err);
      return false;
    }
    setDraftMatrix(next);
    setMatrixError('');
    return true;
  };

  const startEdit = () => {
    if (addBandMode || addCoverageMode) {
      setMatrixError('Please save or cancel the pending add operation first.');
      return;
    }
    setDraft(clonePremiumMatrix(apiMatrix));
    setMatrixError('');
    setEditing(true);
  };

  const discardEdit = () => {
    setDraft(null);
    setEditing(false);
    setEditingBandId(null);
    setBandDraft(null);
    setMatrixError('');
    setConfirmCancel(false);
  };

  const requestCancel = () => {
    if (dirty) {
      setConfirmCancel(true);
      return;
    }
    discardEdit();
  };

  const validateNewCoverage = () => {
    const rawAmount = newCoverage.lakh;
    const amount = Number(rawAmount);
    if (!rawAmount || Number.isNaN(amount) || amount <= 0) {
      return { error: 'Please enter a valid sum insured amount.' };
    }

    for (const band of ageBands) {
      const premium = newCoverage.premiums?.[band.id];
      const premiumNum = Number(premium);
      if (premium == null || premium === '' || Number.isNaN(premiumNum) || premiumNum <= 0) {
        return {
          error: `Please enter a valid premium for age band ${band.ageFrom}–${band.ageTo}.`,
        };
      }
    }

    const lakh = amount / 100000;
    const existingLakh = coverageColumns.find((c) => Number(c.lakh) === lakh);
    if (existingLakh) {
      return { error: `Duplicate coverage column: ${coverageColumnLabel(lakh)}.` };
    }

    return { amount };
  };

  const persistNewCoverageColumnIfNeeded = async () => {
    if (!addCoverageMode) {
      return true;
    }

    const validation = validateNewCoverage();
    if (validation.error) {
      setMatrixError(validation.error);
      return false;
    }

    await addCoverageColumnMutation.mutateAsync({
      amount: validation.amount,
      premiums: newCoverage.premiums,
      handleSaveFlow: true,
    });
    return true;
  };

  const deleteRemovedCoverageColumns = async (originalCoverageColumns, draftCoverageColumns) => {
    for (const originalCol of originalCoverageColumns) {
      const draftCol = draftCoverageColumns.find((c) => c.id === originalCol.id);
      if (!draftCol) {
        try {
          await deleteSumInsuredMutation.mutateAsync({ sumInsuredId: originalCol.id });
        } catch (error) {
          toast.error(error?.message || 'Failed to delete coverage column. Please try again.');
          return false;
        }
      }
    }

    return true;
  };

  const collectCoverageUpdatePromises = (originalCoverageColumns, draftCoverageColumns) =>
    draftCoverageColumns
      .map((draftCol) => {
        const originalCol = originalCoverageColumns.find((c) => c.id === draftCol.id);
        if (!originalCol || draftCol.lakh === originalCol.lakh) {
          return null;
        }

        const amount = Number(draftCol.lakh) * 100000;
        return updateSumInsuredMutation.mutateAsync({
          sumInsuredId: draftCol.id,
          payload: {
            amount,
            name: `${draftCol.lakh} Lakhs`,
            description: originalCol.description || `Coverage of ${draftCol.lakh} lakh rupees`,
            is_default: originalCol.isDefault ?? false,
          },
        });
      })
      .filter(Boolean);

  const collectPremiumUpdatePromises = (originalMatrix, draftAgeBands, draftCoverageColumns) => {
    const originalAgeBands = originalMatrix.ageBands || [];
    const promises = [];

    for (const draftBand of draftAgeBands) {
      const originalBand = originalAgeBands.find((b) => b.id === draftBand.id);
      if (!originalBand) continue;

      for (const col of draftCoverageColumns) {
        const originalValue = originalBand.premiums?.[col.id];
        const draftValue = draftBand.premiums?.[col.id];
        if (draftValue === undefined || draftValue === originalValue) continue;

        const key = `${draftBand.id}|${col.id}`;
        const meta = originalMatrix.cellRecordMap?.[key];
        if (!meta?.recordId) continue;

        promises.push(
          updatePremiumMutation.mutateAsync({
            recordId: meta.recordId,
            payload: {
              age_group_id: draftBand.id,
              sum_insured_id: col.id,
              premium_amount: Number(draftValue) || 0,
              company_share: meta.companyShare,
              employee_share: meta.employeeShare,
            },
          })
        );
      }
    }

    return promises;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const coverageSaved = await persistNewCoverageColumnIfNeeded();
      if (!coverageSaved) return;

      const err = premiumMatrixValidationError(draft);
      if (err) {
        setMatrixError(err);
        return;
      }

      const originalMatrix = data || { coverageColumns: [], ageBands: [], cellRecordMap: {} };
      const draftAgeBands = draft?.ageBands || [];
      const originalCoverageColumns = originalMatrix.coverageColumns || [];
      const draftCoverageColumns = draft?.coverageColumns || [];

      const removedColumnsDeleted = await deleteRemovedCoverageColumns(
        originalCoverageColumns,
        draftCoverageColumns
      );
      if (!removedColumnsDeleted) return;

      const promises = [
        ...collectCoverageUpdatePromises(originalCoverageColumns, draftCoverageColumns),
        ...collectPremiumUpdatePromises(originalMatrix, draftAgeBands, draftCoverageColumns),
      ];

      try {
        await Promise.all(promises);
      } catch (error) {
        toast.error(error?.message || 'Failed to save premium matrix. Please try again.');
        return;
      }

      if (draft) {
        queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], draft);
      }
      setEditing(false);
      setEditingBandId(null);
      setBandDraft(null);
      setMatrixError('');
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const changeColumnLakh = (colId, lakh) => {
    if (!editing) return;
    const next = {
      ...draft,
      coverageColumns: coverageColumns.map((c) =>
        c.id === colId ? { ...c, lakh: Number(lakh) } : c
      ),
    };
    if (next.coverageColumns.filter((c) => Number(c.lakh) === Number(lakh)).length > 1) {
      setMatrixError(`Duplicate coverage column: ${coverageColumnLabel(lakh)}.`);
      return;
    }

    const col = coverageColumns.find((c) => c.id === colId);
    if (col) {
      const amount = Number(lakh) * 100000;
      updateSumInsuredMutation.mutate({
        sumInsuredId: colId,
        payload: {
          amount,
          name: `${lakh} Lakhs`,
          description: col.description || `Coverage of ${lakh} lakh rupees`,
          is_default: col.isDefault ?? false,
        },
      });
    }

    setDraftMatrix(next);
    setMatrixError('');
  };

  const addCoverageColumnMutation = useMutation({
    mutationFn: async ({ amount, premiums, handleSaveFlow = false } = {}) => {
      const actualAmount = amount || nextCoverageLakh(coverageColumns) * 100000;
      const actualLakh = actualAmount / 100000;

      // 1. Create sum insured
      const policyId = ageBands[0]?.policyId;
      const sumInsuredResponse = await apiClient.post(SUM_INSURED, {
        policy_id: policyId,
        amount: actualAmount,
        name: `${actualLakh} Lakhs`,
        description: `Coverage of ${actualLakh} lakh rupees`,
        is_default: false,
      });

      const sumInsuredData = sumInsuredResponse?.data ?? sumInsuredResponse;
      const sumInsuredId = sumInsuredData?.id || sumInsuredData?.sum_insured_id;
      if (!sumInsuredId) {
        throw new Error('Sum insured created but no ID returned');
      }

      // 2. Create premiums for each age band (use user-provided values)
      const newPremiums = {};
      const premiumPromises = ageBands.map((band) => {
        const providedPremium = premiums?.[band.id];
        const newPremium =
          providedPremium != null && providedPremium !== '' ? Number(providedPremium) : 0;

        newPremiums[band.id] = newPremium;

        return apiClient.post(PREMIUM_GRID, {
          age_group_id: band.id,
          sum_insured_id: sumInsuredId,
          premium_amount: newPremium,
          company_share: 0,
          employee_share: 0,
        });
      });

      await Promise.all(premiumPromises);
      return { sumInsuredId, lakh: actualLakh, newPremiums, handleSaveFlow };
    },
    onSuccess: (result, variables) => {
      const { sumInsuredId, lakh, newPremiums } = result;

      if (variables.handleSaveFlow) {
        setAddCoverageMode(false);
        setNewCoverage({ lakh: '', premiums: {} });

        // If a new band was being drafted with a premium for the new column,
        // migrate the __new__ key to the actual column id.
        setNewBand((prev) => {
          if (!prev || prev.premiums?.['__new__'] === undefined) return prev;
          const migrated = { ...prev.premiums };
          migrated[sumInsuredId] = migrated['__new__'];
          delete migrated['__new__'];
          return { ...prev, premiums: migrated };
        });

        return;
      }

      queryClient.invalidateQueries({ queryKey: [PREMIUM_MATRIX_QUERY_KEY] });
      refetch();

      // Sync draft so edit-mode UI reflects the new column immediately
      setDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          coverageColumns: [...prev.coverageColumns, { id: sumInsuredId, lakh }],
          ageBands: prev.ageBands.map((b) => ({
            ...b,
            premiums: {
              ...b.premiums,
              [sumInsuredId]: newPremiums[b.id] ?? 0,
            },
          })),
        };
      });

      setAddCoverageMode(false);
      setNewCoverage({ lakh: '', premiums: {} });

      // If a new band was being drafted with a premium for the new column,
      // migrate the __new__ key to the actual column id.
      setNewBand((prev) => {
        if (!prev || prev.premiums?.['__new__'] === undefined) return prev;
        const migrated = { ...prev.premiums };
        migrated[sumInsuredId] = migrated['__new__'];
        delete migrated['__new__'];
        return { ...prev, premiums: migrated };
      });
    },
    onError: (_err, variables) => {
      if (variables.handleSaveFlow) {
        setMatrixError('Failed to add sum insured column');
        return;
      }
    },
  });

  const addCoverageColumn = () => {
    addCoverageColumnMutation.mutate();
  };

  const saveAgeBandEdit = () => {
    if (editingAgeBandId == null || !bandDraft) return;

    const band = ageBands.find((b) => b.id === editingAgeBandId);
    if (!band) return;

    const ageFrom = +bandDraft.ageFrom;
    const ageTo = +bandDraft.ageTo;

    // Validate locally before calling API
    const next = {
      ...draft,
      ageBands: ageBands.map((b) => (b.id === editingAgeBandId ? { ...b, ageFrom, ageTo } : b)),
    };
    const ageErr = ageBandsValidationError(next.ageBands);
    if (ageErr) {
      setMatrixError(ageErr);
      return;
    }

    // If this is an API-backed band (has policyId), call PUT
    if (band.policyId) {
      updateAgeGroupMutation.mutate({
        ageGroupId: editingAgeBandId,
        payload: {
          policy_id: band.policyId,
          name: `${ageFrom}-${ageTo}`,
          min_age: ageFrom,
          max_age: ageTo,
        },
      });
    } else {
      // Locally added band, just update draft
      setDraftMatrix(next);
    }

    setEditingAgeBandId(null);
    setBandDraft(null);
    setMatrixError('');
  };

  const saveBandEdit = () => {
    if (editingBandId == null || !bandDraft) return;

    const band = ageBands.find((b) => b.id === editingBandId);
    if (!band) return;

    // Update changed premiums for this row (API only supports single-premium edits)
    for (const col of coverageColumns) {
      const originalValue = band.premiums?.[col.id];
      const draftValue = bandDraft.premiums?.[col.id];

      if (draftValue !== undefined && draftValue !== originalValue) {
        const key = `${editingBandId}|${col.id}`;
        const meta = cellRecordMap[key];

        if (meta?.recordId) {
          updatePremiumMutation.mutate({
            recordId: meta.recordId,
            payload: {
              age_group_id: editingBandId,
              sum_insured_id: col.id,
              premium_amount: Number(draftValue) || 0,
              company_share: meta.companyShare,
              employee_share: meta.employeeShare,
            },
          });
        } else {
          // Locally added premium, update draft
          setDraftMatrix((m) => ({
            ...m,
            ageBands: m.ageBands.map((b) =>
              b.id === editingBandId
                ? { ...b, premiums: { ...b.premiums, [col.id]: draftValue } }
                : b
            ),
          }));
        }
      }
    }

    setEditingBandId(null);
    setBandDraft(null);
    setMatrixError('');
  };

  const startAddCoverageMode = () => {
    if (editing || addBandMode) {
      setMatrixError('Please save or cancel the pending operation first.');
      return;
    }
    setAddCoverageMode(true);
    setNewCoverage({ lakh: '', premiums: {} });
    setMatrixError('');
  };

  const startAddBandMode = () => {
    if (editing || addCoverageMode) {
      setMatrixError('Please save or cancel the pending operation first.');
      return;
    }
    setNewBand(defaultNewAgeBand(ageBands, coverageColumns));
    setMatrixError('');
    setAddBandMode(true);
  };

  const cancelAddCoverageMode = () => {
    setAddCoverageMode(false);
    setNewCoverage({ lakh: '', premiums: {} });
    setMatrixError('');
  };

  const changeNewCoverage = (patch) => {
    setNewCoverage((d) => ({ ...d, ...patch }));
  };

  const onCoverageDraftChange = (colId, amount) => {
    const newAmount = Number(amount);
    if (Number.isNaN(newAmount) || newAmount <= 0) {
      setMatrixError('Invalid sum insured amount.');
      return;
    }

    const newLakh = newAmount / 100000;
    const duplicate = coverageColumns.find((c) => c.id !== colId && Number(c.lakh) === newLakh);
    if (duplicate) {
      setMatrixError(`Duplicate coverage column: ${coverageColumnLabel(newLakh)}.`);
      return;
    }

    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        coverageColumns: prev.coverageColumns.map((c) =>
          c.id === colId ? { ...c, lakh: newLakh } : c
        ),
      };
    });
    setMatrixError('');
  };

  const saveNewCoverageColumn = () => {
    const { lakh: rawAmount, premiums } = newCoverage;
    const amount = Number(rawAmount);
    if (!rawAmount || Number.isNaN(amount) || amount <= 0) {
      setMatrixError('Please enter a valid sum insured amount.');
      return;
    }

    // Validate all premium cells for the new column are positive numbers
    for (const band of ageBands) {
      const premium = premiums?.[band.id];
      const premiumNum = Number(premium);
      if (premium == null || premium === '' || Number.isNaN(premiumNum) || premiumNum <= 0) {
        setMatrixError(`Please enter a valid premium for age band ${band.ageFrom}–${band.ageTo}.`);
        return;
      }
    }

    const lakh = amount / 100000;
    const existingLakh = coverageColumns.find((c) => Number(c.lakh) === lakh);
    if (existingLakh) {
      setMatrixError(`Duplicate coverage column: ${coverageColumnLabel(lakh)}.`);
      return;
    }

    addCoverageColumnMutation.mutate({ amount, premiums });
  };

  const deleteSumInsuredMutation = useMutation({
    mutationFn: async ({ sumInsuredId }) => {
      // 1. Fetch latest premium data to find all records for this sum_insured_id
      const { data } = await apiClient.get(PREMIUM_GRID);
      const { premiums } = data || {};

      const recordIds = [];
      if (premiums?.length) {
        premiums.forEach((pre) => {
          if (pre.sum_insured_id === sumInsuredId && pre.id) {
            recordIds.push(pre.id);
          }
        });
      }

      // 2. Delete all premium records for this sum insured (sequentially to avoid race conditions)
      if (recordIds.length > 0) {
        for (const recordId of recordIds) {
          await apiClient.delete(`${PREMIUM_GRID}/${recordId}`);
        }
      }

      // 3. Delete the sum insured
      await apiClient.delete(`${SUM_INSURED}/${sumInsuredId}`);

      return { sumInsuredId };
    },
    onMutate: async ({ sumInsuredId }) => {
      const previousData = queryClient.getQueryData([PREMIUM_MATRIX_QUERY_KEY]);
      const previousDraft = draft;

      queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], (old) => {
        if (!old) return old;
        const nextCellRecordMap = { ...old.cellRecordMap };
        for (const key of Object.keys(nextCellRecordMap)) {
          if (key.endsWith(`|${sumInsuredId}`)) {
            delete nextCellRecordMap[key];
          }
        }
        return {
          ...old,
          coverageColumns: old.coverageColumns.filter((c) => c.id !== sumInsuredId),
          ageBands: old.ageBands.map((b) => {
            const premiums = { ...b.premiums };
            delete premiums[sumInsuredId];
            return { ...b, premiums };
          }),
          cellRecordMap: nextCellRecordMap,
        };
      });

      setDraft((prev) => {
        if (!prev) return prev;
        const nextCellRecordMap = { ...prev.cellRecordMap };
        for (const key of Object.keys(nextCellRecordMap)) {
          if (key.endsWith(`|${sumInsuredId}`)) {
            delete nextCellRecordMap[key];
          }
        }
        return {
          ...prev,
          coverageColumns: prev.coverageColumns.filter((c) => c.id !== sumInsuredId),
          ageBands: prev.ageBands.map((b) => {
            const premiums = { ...b.premiums };
            delete premiums[sumInsuredId];
            return { ...b, premiums };
          }),
          cellRecordMap: nextCellRecordMap,
        };
      });

      return { previousData, previousDraft };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], context.previousData);
      }
      if (context?.previousDraft) {
        setDraft(context.previousDraft);
      }
    },
    onSettled: () => {
      refetch();
    },
  });

  const removeCoverageColumn = (colId) => {
    if (coverageColumns.length <= 1) return;
    if (editing && draft) {
      setDraft((prev) => {
        if (!prev) return prev;
        const nextCellRecordMap = { ...prev.cellRecordMap };
        for (const key of Object.keys(nextCellRecordMap)) {
          if (key.endsWith(`|${colId}`)) {
            delete nextCellRecordMap[key];
          }
        }
        return {
          ...prev,
          coverageColumns: prev.coverageColumns.filter((c) => c.id !== colId),
          ageBands: prev.ageBands.map((b) => {
            const premiums = { ...b.premiums };
            delete premiums[colId];
            return { ...b, premiums };
          }),
          cellRecordMap: nextCellRecordMap,
        };
      });
    } else {
      deleteSumInsuredMutation.mutate({ sumInsuredId: colId });
    }
    setConfirmDeleteColumn(null);
  };

  const addAgeBandMutation = useMutation({
    mutationFn: async ({ ageFrom, ageTo, premiums }) => {
      const policyId = ageBands[0]?.policyId;

      // 1. Create age group
      const ageGroupResponse = await apiClient.post(AGE_GROUPS, {
        policy_id: policyId,
        name: `${ageFrom}-${ageTo}`,
        min_age: ageFrom,
        max_age: ageTo,
      });

      const ageGroupData = ageGroupResponse?.data ?? ageGroupResponse;
      const ageGroupId =
        ageGroupData?.age_group?.id || ageGroupData?.id || ageGroupData?.age_group_id;
      if (!ageGroupId) {
        throw new Error('Age group created but no ID returned');
      }

      // 2. Create premium records for each coverage column
      const premiumPromises = coverageColumns.map((col) => {
        const premiumAmount =
          premiums[col.id] === '' || premiums[col.id] == null ? 0 : Number(premiums[col.id]);
        return apiClient.post(PREMIUM_GRID, {
          age_group_id: ageGroupId,
          sum_insured_id: col.id,
          premium_amount: premiumAmount,
          company_share: 0,
          employee_share: 0,
        });
      });

      await Promise.all(premiumPromises);
      return ageGroupData;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PREMIUM_MATRIX_QUERY_KEY] });
      refetch();
      setDraft(null);
      setEditing(false);
      setEditingBandId(null);
      setBandDraft(null);
      setNewBand(defaultNewAgeBand(ageBands, coverageColumns));
      setAddBandMode(false);
      setMatrixError('');
    },
  });

  const addAgeBand = () => {
    const ageFrom = +newBand.ageFrom;
    const ageTo = +newBand.ageTo;
    const premiums = {};
    for (const col of coverageColumns) {
      premiums[col.id] = newBand.premiums[col.id] === '' ? '' : +newBand.premiums[col.id];
    }

    // Validate locally before calling API
    const candidate = {
      id: -1, // placeholder
      ageFrom,
      ageTo,
      premiums,
    };
    const next = { coverageColumns, ageBands: [...ageBands, candidate] };
    const ageErr = ageBandsValidationError(next.ageBands);
    if (ageErr) {
      setMatrixError(ageErr);
      return;
    }
    const fullErr = premiumMatrixValidationError(next);
    if (fullErr) {
      setMatrixError(fullErr);
      return;
    }

    addAgeBandMutation.mutate({ ageFrom, ageTo, premiums });
  };

  const deleteAgeBandMutation = useMutation({
    mutationFn: async ({ ageGroupId }) => {
      // 1. Fetch latest premium data to build an up-to-date cellRecordMap
      // (avoids stale-closure issues if user deletes before refetch completes)
      const { data } = await apiClient.get(PREMIUM_GRID);
      const { premiums } = data || {};

      const freshCellRecordMap = {};
      if (premiums?.length) {
        premiums.forEach((pre) => {
          const { id, age_group_id, sum_insured_id, company_share, employee_share } = pre;
          freshCellRecordMap[`${age_group_id}|${sum_insured_id}`] = {
            recordId: id,
            companyShare: company_share ?? 0,
            employeeShare: employee_share ?? 0,
          };
        });
      }

      const recordIds = [];
      for (const key of Object.keys(freshCellRecordMap)) {
        if (key.startsWith(`${ageGroupId}|`)) {
          const meta = freshCellRecordMap[key];
          if (meta?.recordId) {
            recordIds.push(meta.recordId);
          }
        }
      }

      // 2. Delete all premium records for this age group (sequentially to avoid race conditions)
      if (recordIds.length > 0) {
        for (const recordId of recordIds) {
          await apiClient.delete(`${PREMIUM_GRID}/${recordId}`);
        }
      }

      // 3. Delete the age group
      await apiClient.delete(`${AGE_GROUPS}/${ageGroupId}`);

      return { ageGroupId };
    },
    onMutate: async ({ ageGroupId }) => {
      const previousData = queryClient.getQueryData([PREMIUM_MATRIX_QUERY_KEY]);
      const previousDraft = draft;

      queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], (old) => {
        if (!old) return old;
        const nextCellRecordMap = { ...old.cellRecordMap };
        for (const key of Object.keys(nextCellRecordMap)) {
          if (key.startsWith(`${ageGroupId}|`)) {
            delete nextCellRecordMap[key];
          }
        }
        return {
          ...old,
          ageBands: old.ageBands.filter((b) => b.id !== ageGroupId),
          cellRecordMap: nextCellRecordMap,
        };
      });

      setDraft((prev) => {
        if (!prev) return prev;
        const nextCellRecordMap = { ...prev.cellRecordMap };
        for (const key of Object.keys(nextCellRecordMap)) {
          if (key.startsWith(`${ageGroupId}|`)) {
            delete nextCellRecordMap[key];
          }
        }
        return {
          ...prev,
          ageBands: prev.ageBands.filter((b) => b.id !== ageGroupId),
          cellRecordMap: nextCellRecordMap,
        };
      });

      return { previousData, previousDraft };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData([PREMIUM_MATRIX_QUERY_KEY], context.previousData);
      }
      if (context?.previousDraft) {
        setDraft(context.previousDraft);
      }
    },
    onSettled: () => {
      refetch();
    },
  });

  const removeAgeBand = (id) => {
    if (editingBandId === id) {
      setEditingBandId(null);
      setBandDraft(null);
    }
    if (editingAgeBandId === id) {
      setEditingAgeBandId(null);
      setBandDraft(null);
    }
    deleteAgeBandMutation.mutate({ ageGroupId: id });
    setConfirmDeleteBand(null);
  };

  const openImport = () => {
    if (!editing) startEdit();
    setImportText(premiumMatrixCsvTemplate(editing && draft ? draft : apiMatrix));
    setImportError('');
    setImportOpen(true);
  };

  const runImport = () => {
    const existingIds = coverageColumns.map((c) => c.id);
    const result = parsePremiumMatrixCsv(importText, existingIds);
    if (result.error) {
      setImportError(result.error);
      return;
    }
    const maxBand = Math.max(0, ...result.matrix.ageBands.map((b) => b.id));
    const maxCol = Math.max(0, ...result.matrix.coverageColumns.map((c) => c.id));
    nextBandId.current = maxBand;
    nextColId.current = maxCol + 1;
    setDraftMatrix(result.matrix);
    if (!editing) setEditing(true);
    setMatrixError('');
    setImportOpen(false);
  };

  return {
    // Data
    matrix,
    coverageColumns,
    ageBands,
    cellRecordMap,
    isLoading,
    isError,
    error,
    refetch,

    // State
    editing,
    draft,
    matrixError,
    addBandMode,
    newBand,
    confirmDeleteBand,
    confirmDeleteColumn,
    confirmCancel,
    importOpen,
    importText,
    importError,
    editingBandId,
    editingAgeBandId,
    bandDraft,
    savedFlash,
    manageCoveragesOpen,
    addCoverageMode,
    newCoverage,
    dirty,
    saving,

    // Setters
    setEditing,
    setDraft,
    setMatrixError,
    setAddBandMode,
    setNewBand,
    setConfirmDeleteBand,
    setConfirmDeleteColumn,
    setConfirmCancel,
    setImportOpen,
    setImportText,
    setImportError,
    setEditingBandId,
    setEditingAgeBandId,
    setBandDraft,
    setSavedFlash,
    setManageCoveragesOpen,
    setAddCoverageMode,
    setNewCoverage,

    // Handlers
    startEdit,
    discardEdit,
    requestCancel,
    handleSave,
    changeColumnLakh,
    addCoverageColumn,
    saveAgeBandEdit,
    saveBandEdit,
    removeCoverageColumn,
    addAgeBand,
    addAgeBandMutation,
    addCoverageColumnMutation,
    deleteAgeBandMutation,
    deleteSumInsuredMutation,
    removeAgeBand,
    openImport,
    runImport,
    setDraftMatrix,
    applyMatrix,
    startAddCoverageMode,
    cancelAddCoverageMode,
    changeNewCoverage,
    onCoverageDraftChange,
    saveNewCoverageColumn,
    startAddBandMode,
    PREMIUM_MATRIX_QUERY_KEY,
    getPremiumMatrix,
  };
}

export { PREMIUM_MATRIX_QUERY_KEY, getPremiumMatrix };
