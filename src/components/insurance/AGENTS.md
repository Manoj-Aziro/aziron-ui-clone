# Insurance Pages — Data & State Management Roadmap

> This file tracks the migration of all insurance page components from static inline JS data to:
>
> 1. Mock data loaded from JSON files
> 2. TanStack Query (`useQuery` / `useMutation`) for fetching / mutating
> 3. Per-field skeleton loading states
> 4. Inline error states with retry
>
> When the real API is ready, swap `readJson` / `writeJson` in `api.js` modules for actual `apiClient` calls.

## Reference Implementation

**`InsurerSection.jsx`** is the canonical reference for every form-based component in this module. If you are migrating a component that contains input fields, selects, date pickers, or any editable form controls, copy the exact patterns used there:

- `useQuery` + `useMutation` from `@tanstack/react-query`
- `useForm` from `react-hook-form` (reset from query data via `useEffect`)
- Per-field `<Skeleton>` inside each `FormControl` during `isLoading`
- Inline error block with a **Retry** button when `isError`
- Action buttons (Edit / Save / Cancel) wired to `form.handleSubmit(...)`
- `disabled={!editing}` on every input

## Shared Utilities

### `src/utils/mockJsonApi.js`

Already created. Re-usable across the app.

- `readJson(path)` — reads from localStorage first, falls back to static JSON
- `writeJson(path, data)` — persists to localStorage
- `clearJson(path)` — removes persisted data

### `src/data/insurer-default.json`

Already created. Holds insurer configuration.

---

## Configuration Page (`src/pages/insurance/Configuration.jsx`)

### 1. `InsurerSection.jsx` — ✅ DONE

- [x] `fetchInsurerDetails()` + `updateInsurerDetails()` in `api.js`
- [x] `useQuery` for fetch
- [x] `useMutation` for save
- [x] Per-field `<Skeleton>` inside each `FormControl` when loading
- [x] Inline error UI with retry button
- [x] `InsurerStatusChips` still visible after load

### 2. `PremiumSlabsSection.jsx` — ✅ DONE

- [x] Extract `DEFAULT_SLABS` from `data.js` into `src/data/premium-slabs.json`
- [x] Create `src/components/insurance/configration/api-premium-slabs.js`
  - `fetchPremiumSlabs()` → `readJson('premium-slabs')`
  - `updatePremiumSlabs(data)` → `writeJson('premium-slabs', data)`
- [x] Refactor component to use `useQuery` + `useMutation`
- [x] Add per-field skeletons for table rows during load
- [x] Add inline error state with retry

### 3. `DocumentsSection.jsx` — ✅ DONE

- [x] Extract `DEFAULT_DOCS` from `data.js` into `src/data/documents.json`
- [x] Create `src/components/insurance/configration/api-documents.js`
  - `fetchDocuments()` → `readJson('documents')`
  - `addDocument(doc)` / `removeDocument(id)` → `writeJson('documents', updated)`
- [x] Refactor to use `useQuery` + `useMutation` for CRUD
- [x] Skeleton for document list items during load
- [x] Inline error state with retry

### 4. `BatchDurationSection.jsx` — ✅ DONE

- [x] Extract `DEFAULT_BATCH_CFG` from `data.js` into `src/data/batch-config.json`
- [x] Create `src/components/insurance/configration/api-batch-config.js`
  - `fetchBatchConfig()` → `readJson('batch-config')`
  - `updateBatchConfig(data)` → `writeJson('batch-config', data)`
- [x] Refactor to use `useQuery` + `useMutation`
- [x] Per-field skeletons inside each `FormField`
- [x] Inline error state with retry

### 5. `DefaultCoverageSection.jsx` — ✅ DONE

- [x] Extract `DEFAULT_FALLBACK_COVERAGE` from `data.js` into `src/data/default-coverage.json`
- [x] Create `src/components/insurance/configration/api-default-coverage.js`
  - `fetchDefaultCoverage()` → `readJson('default-coverage')`
  - `updateDefaultCoverage(data)` → `writeJson('default-coverage', data)`
- [x] Refactor to use `useQuery` + `useMutation`
- [x] Skeleton for the single input during load
- [x] Inline error state with retry

### 6. Cleanup `data.js` — ✅ DONE

- [x] After all above sections are migrated, remove `DEFAULT_INSURER`, `DEFAULT_DOCS`, `DEFAULT_BATCH_CFG`, `DEFAULT_SLABS`, `DEFAULT_FALLBACK_COVERAGE` from `src/components/insurance/common/data.js`
- [x] Remove `EMPLOYEES`, `BATCH_CONFIGS`, `BATCH_TREND`, `LOCATION_COST`, `EMPLOYEE_DEPENDENTS` once Overview & Financial pages are migrated

---

## Overview Page (`src/pages/insurance/Overview.jsx`)

### 7. `InsuranceHeader.jsx` — ✅ DONE

- [x] Extract `BATCH_CONFIGS` from `data.js` into `src/data/batch-configs.json`
- [x] Create `src/components/insurance/common/api-batches.js`
  - `fetchBatchConfigs()` → `readJson('batch-configs')`
- [x] Refactor header filters (batch selector / date picker) to load from `useQuery`
- [x] Skeleton for batch cards / date pickers during load
- [x] Inline error state with retry

### 8. `OverviewComp` (`overview/index.jsx`) — ✅ DONE

- [x] Extract `EMPLOYEES` and `EMPLOYEE_DEPENDENTS` from `data.js` into `src/data/employees.json`
- [x] Create `src/components/insurance/overview/api-employees.js`
  - `fetchEmployees()` → `readJson('employees')`
- [x] Refactor `getFilteredEmployees` and metrics to consume `useQuery` data
- [x] Skeleton for metric cards, table, donut chart during load
- [x] Inline error state with retry

### 9. `EmpBreakDownTable` — ✅ DONE

- [x] Already consumes filtered employees; just needs loading skeleton rows
- [x] `DEMO_EMPLOYEES` in `demoData.js` removed once `employees.json` is wired
- [x] `employeeDependents` wired through columns via props

### 10. `DependentDonutChart` — ✅ DONE

- [x] Currently uses hardcoded `depChartData`; compute from `employees.json` + `EMPLOYEE_DEPENDENTS`
- [x] Skeleton for chart area during load (handled by parent `OverviewComp`)

### 11. `SummaryCard` & `LocationOverviewPanel` — ✅ DONE

- [x] Ensure they gracefully handle `isLoading` / `isError` from parent
- [x] Add skeleton states for summary stats and location bars

---

## Financial Insights Page (`src/pages/insurance/FinancialInsights.jsx`)

### 12. `FinancialTab` (`financial-insights/index.jsx`) — ✅ DONE

- [x] Extract `BATCH_TREND` from `data.js` into `src/data/batch-trend.json`
- [x] Extract `LOCATION_COST` from `data.js` into `src/data/location-cost.json`
- [x] Create `src/components/insurance/financial-insights/api-financials.js`
  - `fetchBatchTrend()` → `readJson('batch-trend')`
  - `fetchLocationCost()` → `readJson('location-cost')`
- [x] Refactor to use `useQuery` for each data source
- [x] Skeleton for stats row, chart, tables during load
- [x] Inline error state with retry

### 13. `FinancialStats.jsx` — ✅ DONE

- [x] Skeleton for stat cards during load

### 14. `PremiumTrendChart.jsx` — ✅ DONE

- [x] Skeleton for chart area during load

### 15. `DependentCostTable.jsx` — ✅ DONE

- [x] Skeleton for table rows during load

### 16. `LocationCostTable.jsx` — ✅ DONE

- [x] Skeleton for table rows during load

### 17. `ReportDownloadsPanel.jsx` — ✅ DONE

- [x] Skeleton for report cards during load

---

## Common Components to Update

### 18. `SectionCard.jsx` — N/A

- [ ] File does not exist in the project; no action needed.

### 19. `MetricCard.jsx` — ✅ DONE

- [x] Skeleton variant for loading state already exists (`isLoading` prop handled)

### 20. `StateRenderer` — ALREADY EXISTS

- [x] Re-use `src/components/state-renderer.jsx` where appropriate (it handles loading / error / empty / children)

---

## JSON Files to Create

1. `src/data/premium-slabs.json`
2. `src/data/documents.json`
3. `src/data/batch-config.json`
4. `src/data/default-coverage.json`
5. `src/data/batch-configs.json`
6. `src/data/employees.json`
7. `src/data/batch-trend.json`
8. `src/data/location-cost.json`

---

## Migration Pattern (for each component)

1. **Extract JSON** — move the static JS object from `data.js` into a `.json` file under `src/data/`
2. **Create API module** — in the component's directory, create `api-{resource}.js`:
   ```js
   import { readJson, writeJson } from '@/utils/mockJsonApi';
   const PATH = 'resource-name';
   export const fetchResource = () => readJson(PATH);
   export const updateResource = (data) => writeJson(PATH, data);
   ```
3. **Refactor component** (see `InsurerSection.jsx` for the canonical form implementation):
   - Replace `useState(DEFAULT_X)` with `useQuery({ queryKey: ['resource'], queryFn: fetchResource })`
   - Replace manual setters with `useMutation({ mutationFn: updateResource, onSuccess: invalidate })`
   - Keep local `editing` / `draft` state for UX, but source-of-truth becomes the query cache
4. **Add skeleton** — inside each `FormField` or table cell, conditionally render `<Skeleton className="h-9 w-full rounded-xl bg-secondary" />` when `isLoading`
5. **Add error** — conditionally render a small retry block when `isError`
6. **Lint & format** — run `prettier` and `eslint`
7. **Tick the box** in this file ✅

---

## Current Status Summary

| Section   | Component              | JSON | API | TanStack | Skeleton | Error | Status   |
| --------- | ---------------------- | ---- | --- | -------- | -------- | ----- | -------- |
| Config    | InsurerSection         | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Config    | PremiumSlabsSection    | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Config    | DocumentsSection       | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Config    | BatchDurationSection   | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Config    | DefaultCoverageSection | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Overview  | InsuranceHeader        | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Overview  | OverviewComp           | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Overview  | EmpBreakDownTable      | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Overview  | DependentDonutChart    | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Overview  | SummaryCard            | ✅   | —   | —        | ✅       | —     | **Done** |
| Overview  | LocationOverviewPanel  | ✅   | —   | —        | ✅       | —     | **Done** |
| Financial | FinancialTab           | ✅   | ✅  | ✅       | ✅       | ✅    | **Done** |
| Financial | FinancialStats         | —    | —   | —        | ✅       | —     | **Done** |
| Financial | PremiumTrendChart      | —    | —   | —        | ✅       | —     | **Done** |
| Financial | DependentCostTable     | —    | —   | —        | ✅       | —     | **Done** |
| Financial | LocationCostTable      | —    | —   | —        | ✅       | —     | **Done** |
| Financial | ReportDownloadsPanel   | —    | —   | —        | ✅       | —     | **Done** |
