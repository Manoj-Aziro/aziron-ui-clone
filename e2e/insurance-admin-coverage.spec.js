// @ts-check
/* global window */
import { Buffer } from 'node:buffer';
import { test, expect } from './fixtures/index.js';

const ACTIVE_MONTH = '2026-06-01T00:00:00Z';
const PREVIOUS_MONTH = '2026-05-01T00:00:00Z';
const FUTURE_MONTH = '2026-12-01T00:00:00Z';

const BATCHES = [
  { id: 'gmi-jun-b1', batch_name: 'batch_1', batch_month: ACTIVE_MONTH },
  { id: 'gmi-may-b1', batch_name: 'batch_1', batch_month: PREVIOUS_MONTH },
  { id: 'gmi-dec-b1', batch_name: 'batch_1', batch_month: FUTURE_MONTH },
  { id: 'gmi-jun-b2', batch_name: 'batch_2', batch_month: ACTIVE_MONTH },
];

const BATCH_ENROLLMENTS = {
  batch_1: [
    {
      employee_id: 'emp-101',
      employee_name: 'Neha Kulkarni',
      department: 'Finance',
      designation: 'Finance Lead',
      enrollment_status: 'submitted',
      total_premium: 96000,
      total_dependents: 1,
      dependents: ['husband'],
      email: 'neha.kulkarni@example.com',
      submitted_at: '2026-06-04T09:00:00Z',
    },
    {
      employee_id: 'emp-102',
      employee_name: 'Omar Khan',
      department: 'Operations',
      designation: 'Operations Manager',
      enrollment_status: 'pending',
      total_premium: 0,
      total_dependents: 0,
      dependents: [],
      email: 'omar.khan@example.com',
      submitted_at: '',
    },
    {
      employee_id: 'emp-103',
      employee_name: 'Isha Menon',
      department: 'Support',
      designation: 'Support Analyst',
      enrollment_status: 'pending',
      total_premium: 0,
      total_dependents: 2,
      dependents: ['father', 'mother'],
      email: 'isha.menon@example.com',
      submitted_at: '',
    },
  ],
  batch_2: [
    {
      employee_id: 'emp-201',
      employee_name: 'Anika Rao',
      department: 'Engineering',
      designation: 'Staff Engineer',
      enrollment_status: 'submitted',
      total_premium: 120000,
      total_dependents: 2,
      dependents: ['wife', 'daughter'],
      email: 'anika.rao@example.com',
      submitted_at: '2026-06-06T10:00:00Z',
    },
    {
      employee_id: 'emp-202',
      employee_name: 'Rahul Iyer',
      department: 'Product',
      designation: 'Product Manager',
      enrollment_status: 'pending',
      total_premium: 0,
      total_dependents: 0,
      dependents: [],
      email: 'rahul.iyer@example.com',
      submitted_at: '',
    },
    {
      employee_id: 'emp-203',
      employee_name: 'Maya Nair',
      department: 'People',
      designation: 'HR Manager',
      enrollment_status: 'submitted',
      total_premium: 180000,
      total_dependents: 4,
      dependents: ['husband', 'father', 'mother', 'son'],
      email: 'maya.nair@example.com',
      submitted_at: '2026-06-08T14:00:00Z',
    },
    {
      employee_id: 'emp-204',
      employee_name: 'Leela Das',
      department: 'Sales',
      designation: 'Account Executive',
      enrollment_status: 'pending',
      total_premium: 0,
      total_dependents: 1,
      dependents: ['mother'],
      email: 'leela.das@example.com',
      submitted_at: '',
    },
    {
      employee_id: 'emp-205',
      employee_name: 'Vikram Bose',
      department: 'Engineering',
      designation: 'Engineering Manager',
      enrollment_status: 'pending',
      total_premium: 0,
      total_dependents: 1,
      dependents: ['father'],
      email: 'vikram.bose@example.com',
      submitted_at: '',
    },
    {
      employee_id: 'emp-206',
      employee_name: 'Sara George',
      department: 'Quality',
      designation: 'QA Lead',
      enrollment_status: 'pending',
      total_premium: 0,
      total_dependents: 0,
      dependents: [],
      email: 'sara.george@example.com',
      submitted_at: '',
    },
  ],
};

const EMPLOYEES = [
  {
    id: 'emp-101',
    name: 'Neha Kulkarni',
    dept: 'Finance',
    status: 'approved',
    cost: 96000,
    location: 'Bangalore',
    deadline: '2026-06-20',
    batch: 'batch_1',
    email: 'neha.kulkarni@example.com',
  },
  {
    id: 'emp-102',
    name: 'Omar Khan',
    dept: 'Operations',
    status: 'not_accessed',
    cost: 0,
    location: 'Hyderabad',
    deadline: '2026-06-20',
    batch: 'batch_1',
    email: 'omar.khan@example.com',
  },
  {
    id: 'emp-103',
    name: 'Isha Menon',
    dept: 'Support',
    status: 'closed',
    cost: 0,
    location: 'Pune',
    deadline: '2026-05-10',
    batch: 'batch_1',
    email: 'isha.menon@example.com',
  },
  {
    id: 'emp-201',
    name: 'Anika Rao',
    dept: 'Engineering',
    status: 'approved',
    cost: 120000,
    location: 'Hyderabad',
    deadline: '2026-06-24',
    batch: 'batch_2',
    email: 'anika.rao@example.com',
  },
  {
    id: 'emp-202',
    name: 'Rahul Iyer',
    dept: 'Product',
    status: 'not_accessed',
    cost: 0,
    location: 'Noida',
    deadline: '2026-06-24',
    batch: 'batch_2',
    email: 'rahul.iyer@example.com',
  },
  {
    id: 'emp-203',
    name: 'Maya Nair',
    dept: 'People',
    status: 'approved',
    cost: 180000,
    location: 'Chennai',
    deadline: '2026-06-18',
    batch: 'batch_2',
    email: 'maya.nair@example.com',
  },
  {
    id: 'emp-204',
    name: 'Leela Das',
    dept: 'Sales',
    status: 'not_accessed',
    cost: 0,
    deadline: '2026-07-05',
    batch: 'batch_2',
    email: 'leela.das@example.com',
  },
  {
    id: 'emp-205',
    name: 'Vikram Bose',
    dept: 'Engineering',
    status: 'not_accessed',
    cost: 0,
    location: 'Kolkata',
    deadline: '2026-06-26',
    batch: 'batch_2',
    email: 'vikram.bose@example.com',
  },
  {
    id: 'emp-206',
    name: 'Sara George',
    dept: 'Quality',
    status: 'not_accessed',
    cost: 0,
    location: 'Hyderabad',
    deadline: '2026-06-28',
    batch: 'batch_2',
    email: 'sara.george@example.com',
  },
];

const EMPLOYEE_DEPENDENTS = {
  'emp-101': { spouse: 1, father: 0, mother: 0, children: 0 },
  'emp-102': { spouse: 0, father: 0, mother: 0, children: 0 },
  'emp-103': { spouse: 0, father: 1, mother: 1, children: 0 },
  'emp-201': { spouse: 1, father: 0, mother: 0, children: 1 },
  'emp-202': { spouse: 0, father: 0, mother: 0, children: 0 },
  'emp-203': { spouse: 1, father: 1, mother: 1, children: 1 },
  'emp-204': { spouse: 0, father: 0, mother: 1, children: 0 },
  'emp-205': { spouse: 0, father: 1, mother: 0, children: 0 },
  'emp-206': { spouse: 0, father: 0, mother: 0, children: 0 },
};

const LOCATION_COST = [
  { location: 'Hyderabad', employees: 2, enrolled: 1, cost: 120000, prev: 100000 },
  { location: 'Chennai', employees: 1, enrolled: 1, cost: 180000, prev: 190000 },
  { location: 'Noida', employees: 1, enrolled: 0, cost: 0, prev: 0 },
  { location: 'Bangalore', employees: 1, enrolled: 1, cost: 96000, prev: 88000 },
  { location: 'Kolkata', employees: 1, enrolled: 0, cost: 0, prev: 0 },
];

const BATCH_TREND = [
  { label: 'May B1', cost: 96 },
  { label: 'Jun B2', cost: 300 },
];

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

function fakeJwt() {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    exp,
    user_id: 'insurance-admin',
  })}.e2e`;
}

function normalizeMockMonth(batchMonth) {
  if (!batchMonth) return ACTIVE_MONTH;
  if (/^\d{4}-\d{2}$/.test(batchMonth)) return `${batchMonth}-01T00:00:00Z`;
  return batchMonth;
}

function buildBatchSummary(batchName = 'batch_2', batchMonth = ACTIVE_MONTH) {
  const enrollments = BATCH_ENROLLMENTS[batchName] ?? BATCH_ENROLLMENTS.batch_2;
  const dependentStatistics = {
    husband: 0,
    wife: 0,
    father: 0,
    mother: 0,
    son: 0,
    daughter: 0,
  };

  enrollments.forEach((employee) => {
    employee.dependents.forEach((dependent) => {
      dependentStatistics[dependent] = (dependentStatistics[dependent] ?? 0) + 1;
    });
  });

  const submittedCount = enrollments.filter((e) => e.enrollment_status === 'submitted').length;
  const totalPremium = enrollments.reduce((sum, e) => sum + (e.total_premium || 0), 0);

  return {
    batch_name: batchName,
    batch_month: normalizeMockMonth(batchMonth),
    total_count: enrollments.length,
    submitted_count: submittedCount,
    pending_count: enrollments.length - submittedCount,
    total_premium: totalPremium,
    enrollment_coverage: enrollments.length ? (submittedCount / enrollments.length) * 100 : 0,
    dependent_statistics: dependentStatistics,
    enrollments,
  };
}

async function seedInsuranceState(page) {
  const authState = {
    token: fakeJwt(),
    refreshToken: null,
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    user: {
      id: 'insurance-admin',
      email: 'insurance.admin@example.com',
      name: 'Insurance Admin',
      role: 'admin',
      groups: [],
    },
  };

  await page.addInitScript(
    ({ authState, employees, employeeDependents, locationCost, batchTrend }) => {
      window.localStorage.setItem('aziron-auth', JSON.stringify(authState));
      window.localStorage.setItem('mock_json_employees', JSON.stringify(employees));
      window.localStorage.setItem(
        'mock_json_employee-dependents',
        JSON.stringify(employeeDependents)
      );
      window.localStorage.setItem('mock_json_location-cost', JSON.stringify(locationCost));
      window.localStorage.setItem('mock_json_batch-trend', JSON.stringify(batchTrend));
    },
    {
      authState,
      employees: EMPLOYEES,
      employeeDependents: EMPLOYEE_DEPENDENTS,
      locationCost: LOCATION_COST,
      batchTrend: BATCH_TREND,
    }
  );
}

async function mockInsuranceApis(page) {
  await page.route('**/api/**', (route) => json(route, { data: {} }));

  await page.route('**/api/v1/gmi/admin/enrollments/batches', (route) =>
    json(route, { batches: BATCHES })
  );

  await page.route('**/api/v1/gmi/admin/enrollments/batch-summary**', (route) => {
    const url = new URL(route.request().url());
    const batchName = url.searchParams.get('batch_name') || 'batch_2';
    const batchMonth = url.searchParams.get('batch_month') || ACTIVE_MONTH;
    return json(route, buildBatchSummary(batchName, batchMonth));
  });
}

test.describe('Insurance admin coverage', () => {
  test.beforeEach(async ({ page }) => {
    await seedInsuranceState(page);
    await mockInsuranceApis(page);
  });

  test('overview shows batch controls, metrics, tables, and location rollups', async ({ page }) => {
    await page.goto('/insurance/overview');

    await expect(page.getByRole('heading', { name: 'Insurance Management' })).toBeVisible();
    await expect(page.getByText('Open Enrollment 2026')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Overview' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Batch 1, Jun 2026/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Batch 2, Jun 2026/ })).toBeVisible();

    await expect(page.getByText('Total employees')).toBeVisible();
    await expect(page.getByText('Pending').first()).toBeVisible();
    await expect(page.getByText('Enrolled').first()).toBeVisible();
    await expect(page.getByText('Enrollments')).toBeVisible();
    await expect(page.getByText('Dependents by type')).toBeVisible();
    await expect(page.getByText('Location overview')).toBeVisible();
    await expect(page.getByText('Anika Rao')).toBeVisible();

    const searchInput = page.getByPlaceholder(/Search employees/);
    await searchInput.fill('Engineering');
    await expect(page.getByText('Anika Rao')).toBeVisible();
    await searchInput.fill('');
    await page.getByLabel('Go to next page').click();
    await expect(page.getByText('Sara George')).toBeVisible();
    await page.getByLabel('Go to previous page').click();
    await expect(page.getByText('Anika Rao')).toBeVisible();

    await page.getByText('Enrolled').first().click();
    await expect(page.getByText('Maya Nair')).toBeVisible();

    await page.getByText('Pending').first().click();
    await expect(page.getByText('Rahul Iyer')).toBeVisible();

    await page.getByText('Total employees').first().click();
    await page.getByRole('button', { name: /Batch 1, Jun 2026/ }).click();
    await expect(page.getByText('Neha Kulkarni')).toBeVisible();

    await page.getByRole('button', { name: /Batch 2, Jun 2026/ }).click();
    await expect(page.getByText('Anika Rao')).toBeVisible();
  });

  test('financial insights derives stats, trends, and premium tables from mocked data', async ({
    page,
  }) => {
    await page.goto('/insurance/financial-insights');

    await expect(page.getByRole('heading', { name: 'Insurance Management' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Financials' })).toBeVisible();
    await expect(page.getByText('Total Premium')).toBeVisible();
    await expect(page.getByText('Average premium per enrolled employee')).toBeVisible();
    await expect(page.getByText(/2 of 6 employees enrolled/).first()).toBeVisible();
    await expect(page.getByText('Premium trend by batch')).toBeVisible();
    await expect(page.getByText('Premium by dependent type')).toBeVisible();
    await expect(page.getByText('Premium by location')).toBeVisible();
    await expect(page.getByText('Employee (Self)')).toBeVisible();

    await page.getByRole('button', { name: /Batch 1, Jun 2026/ }).click();
    await expect(page.getByText(/1 of 3 employees enrolled/).first()).toBeVisible();

    await page.getByRole('button', { name: /Batch 2, Jun 2026/ }).click();
    await expect(page.getByText(/2 of 6 employees enrolled/).first()).toBeVisible();
  });

  test('browser-side insurance helpers cover success and edge cases', async ({ page }) => {
    await page.goto('/insurance/overview');
    await expect(page.getByText('Insurance Management')).toBeVisible();

    const helperResult = await page.evaluate(
      async ({ activeMonth, employees, employeeDependents, locationCost, activeSummary }) => {
        const common = await import('/src/components/insurance/common/utils.js');
        const apiBatches = await import('/src/components/insurance/common/api-batches.js');
        const batchSummaryApi =
          await import('/src/components/insurance/overview/api-batch-summary.js');
        const employeeApi = await import('/src/components/insurance/overview/api-employees.js');
        const financial = await import('/src/components/insurance/financial-insights/utils.js');
        const financialApi =
          await import('/src/components/insurance/financial-insights/api-financials.js');
        const tableUtils =
          await import('/src/components/insurance/overview/emp-breakdown-table/utils.js');

        const batchConfigs = await apiBatches.fetchBatchConfigs();
        const batchList = apiBatches.getBatchList(batchConfigs);
        const rawList = apiBatches.getBatchList([{ id: 'raw-batch' }]);
        const activeBatch = apiBatches.getActiveBatchConfig(
          batchConfigs,
          'batch_2',
          new Date(activeMonth)
        );
        const completedBatch = apiBatches.buildBatchConfig(
          { batch_month: '2026-01-01T00:00:00Z', batch_1: 'batch_1' },
          'batch_1'
        );
        const upcomingBatch = apiBatches.buildBatchConfig(
          { batch_month: '2026-12-01T00:00:00Z', batch_1: 'batch_1' },
          'batch_1'
        );
        const invalidDateBatch = apiBatches.buildBatchConfig(
          { batch_month: 'not-a-date', batch_1: 'batch_1' },
          'batch_1'
        );
        const missingBuild = apiBatches.buildBatchConfig(null, 'batch_1');
        const missingMonth = apiBatches.getMonthConfig(batchConfigs, new Date('1999-01-01'));
        const invalidMonth = apiBatches.getMonthConfig(batchConfigs, new Date('not-a-date'));
        const updatedConfigs = await apiBatches.updateBatchConfigs({ saved: true });

        const transformed = batchSummaryApi.transformBatchSummary(activeSummary, activeBatch);
        const transformedEmpty = batchSummaryApi.transformBatchSummary({}, null);
        const normalized = [
          batchSummaryApi.normalizeBatchMonth('2026-06'),
          batchSummaryApi.normalizeBatchMonth(activeMonth),
          batchSummaryApi.normalizeBatchMonth('custom-month'),
          batchSummaryApi.normalizeBatchMonth(''),
        ];
        const fetchedSummary = await batchSummaryApi.fetchBatchSummary('batch_2', activeMonth);
        let missingFetchMessage = '';
        try {
          await batchSummaryApi.fetchBatchSummary('', activeMonth);
        } catch (error) {
          missingFetchMessage = error.message;
        }

        const storedEmployees = await employeeApi.fetchEmployees();
        const storedDependents = await employeeApi.fetchEmployeeDependents();
        const updatedEmployees = await employeeApi.updateEmployees({ ok: true });
        const trendSeed = await financialApi.fetchBatchTrend();
        const locationSeed = await financialApi.fetchLocationCost();

        const batchFiltered = common.getFilteredEmployees({
          filterMode: 'batch',
          activeBatch: 'batch_2',
          employees,
        });
        const rangeFiltered = common.getFilteredEmployees({
          filterMode: 'range',
          fromDate: new Date('2026-06-01'),
          toDate: new Date('2026-06-30'),
          employees,
        });
        const locationOpen = common.buildLocationOverviewData(rangeFiltered, {
          batch: null,
          filterMode: 'range',
        });
        const locationClosed = common.buildLocationOverviewData(employees, {
          batch: { status: 'completed', endDate: '2026-01-31' },
          filterMode: 'batch',
        });
        const tripletFound = common.getBatchTriplet('batch_2', batchList);
        const tripletFallback = common.getBatchTriplet('missing', batchList);
        const tripletEmpty = common.getBatchTriplet('missing', []);
        const pastChecks = [
          common.isPastEnrollmentDeadline(''),
          common.isPastEnrollmentDeadline('2000-01-01'),
          common.isPastEnrollmentDeadline('2999-01-01'),
        ];
        const enrollmentClosed = [
          common.isEnrollmentClosed({ deadline: '2000-01-01' }, null),
          common.isEnrollmentClosed({ deadline: '2999-01-01' }, null),
          common.isEnrollmentClosed({}, { status: 'completed' }),
          common.isEnrollmentClosed({}, { status: 'active', endDate: '2999-01-01' }),
        ];
        const statuses = [
          common.getOverviewStatus('approved', false),
          common.getOverviewStatus('not_accessed', true),
          common.getOverviewStatus('closed', true),
          common.getOverviewStatus('not_accessed', false),
        ];
        const currency = [
          common.fmtCurrency(50),
          common.fmtCurrency(5000),
          common.fmtCurrency(500000),
          common.fmtCurrency(50000000),
          common.fmtCurrency(1234, { exact: true }),
        ];

        const financialBatchFiltered = financial.getFilteredEmployees({
          filterMode: 'batch',
          activeBatch: 'batch_2',
          employees,
        });
        const financialRangeFiltered = financial.getFilteredEmployees({
          filterMode: 'range',
          fromDate: new Date('2026-06-01'),
          toDate: new Date('2026-06-30'),
          employees,
        });
        const dependentCosts = financial.buildDependentCostDistribution(
          employees,
          employeeDependents
        );
        const emptyDependentCosts = financial.buildDependentCostDistribution([], {});
        const locationCosts = financial.buildLocationCostFromEmployees(employees, locationCost);
        const fallbackLocationCosts = financial.buildLocationCostFromEmployees(
          [{ id: 'fallback', status: 'approved', cost: 1000, deadline: '2026-06-01' }],
          []
        );
        const trend = financial.buildPremiumTrendFromBatchSummary(activeSummary);
        const emptyTrend = financial.buildPremiumTrendFromBatchSummary({});
        const batchScope = financial.buildReportScope('batch', {
          filterMode: 'batch',
          batch: activeBatch,
          activeBatch: 'batch_2',
          fromDate: new Date('2026-06-01'),
          toDate: new Date('2026-06-30'),
          filteredCount: financialBatchFiltered.length,
          batchConfigs,
          employees,
          selectedMonth: new Date(activeMonth),
        });
        const rangeScope = financial.buildReportScope('batch', {
          filterMode: 'range',
          batch: null,
          activeBatch: 'batch_2',
          fromDate: new Date('bad-date'),
          toDate: '2026-06-30',
          filteredCount: financialRangeFiltered.length,
          batchConfigs,
          employees,
          selectedMonth: new Date(activeMonth),
        });
        const invalidBatchScope = financial.buildReportScope('batch', {
          filterMode: 'batch',
          batch: { label: 'Odd Batch', batchMonth: 'not-a-date' },
          activeBatch: 'batch_1',
          filteredCount: 0,
          batchConfigs,
          employees,
          selectedMonth: new Date(activeMonth),
        });
        const consolidatedBatchScope = financial.buildReportScope('consolidated', {
          filterMode: 'batch',
          batch: activeBatch,
          activeBatch: 'batch_2',
          fromDate: new Date('2026-06-01'),
          toDate: new Date('2026-06-30'),
          filteredCount: financialBatchFiltered.length,
          batchConfigs,
          employees,
          selectedMonth: new Date(activeMonth),
        });
        const consolidatedRangeScope = financial.buildReportScope('consolidated', {
          filterMode: 'range',
          batch: null,
          activeBatch: 'batch_2',
          fromDate: '2026-06-01',
          toDate: '2026-06-30',
          filteredCount: financialRangeFiltered.length,
          batchConfigs,
          employees,
          selectedMonth: null,
        });
        const fullCurrency = financial.fmtCurrencyFull(123456);

        const emptyMessages = [
          tableUtils.getEmptyMessage({
            search: '  Anika  ',
            employees,
            statusFilter: null,
            filterMode: 'batch',
          }),
          tableUtils.getEmptyMessage({
            search: '',
            employees: [],
            statusFilter: null,
            filterMode: 'range',
          }),
          tableUtils.getEmptyMessage({
            search: '',
            employees,
            statusFilter: 'pending',
            filterMode: 'batch',
          }),
          tableUtils.getEmptyMessage({
            search: '',
            employees,
            statusFilter: 'completed',
            filterMode: 'range',
          }),
          tableUtils.getEmptyMessage({
            search: '',
            employees,
            statusFilter: 'missed',
            filterMode: 'batch',
          }),
        ];
        const subtitles = [
          tableUtils.getSubtitle({
            filterMode: 'batch',
            batch: activeBatch,
            statusFilterLabel: 'Pending',
          }),
          tableUtils.getSubtitle({
            filterMode: 'batch',
            batch: { label: 'Odd Batch', batchMonth: 'not-a-date' },
          }),
          tableUtils.getSubtitle({
            filterMode: 'range',
            fromDate: '2026-06-01',
            toDate: '2026-06-30',
          }),
        ];

        return {
          batchListLength: batchList.length,
          rawListLength: rawList.length,
          activeStatus: activeBatch.status,
          completedStatus: completedBatch.status,
          upcomingStatus: upcomingBatch.status,
          invalidDateRange: invalidDateBatch.dateRange,
          missingBuild,
          missingMonth,
          invalidMonth,
          updatedConfigs,
          transformedTotal: transformed.metrics.total,
          transformedPending: transformed.metrics.pending,
          transformedEmptyTotal: transformedEmpty.metrics.total,
          normalized,
          fetchedSummaryTotal: fetchedSummary.data.total_count,
          missingFetchMessage,
          storedEmployees: storedEmployees.length,
          storedDependents: Object.keys(storedDependents).length,
          updatedEmployees,
          trendSeedLength: trendSeed.length,
          locationSeedLength: locationSeed.length,
          batchFilteredCount: batchFiltered.length,
          rangeFilteredCount: rangeFiltered.length,
          locationOpenCount: locationOpen.length,
          closedUnknownShort: locationClosed.find((row) => row.location === 'Unknown')?.short,
          tripletCurrent: tripletFound.current?.id,
          tripletFallbackIndex: tripletFallback.index,
          tripletEmptyCurrent: tripletEmpty.current,
          pastChecks,
          enrollmentClosed,
          statuses,
          currencyCount: currency.length,
          dependentTotalCount: dependentCosts.totals.count,
          emptyDependentTotalCount: emptyDependentCosts.totals.count,
          locationCostFirst: locationCosts[0]?.location,
          fallbackLocation: fallbackLocationCosts[0]?.location,
          trendLabel: trend[0]?.label,
          emptyTrendLength: emptyTrend.length,
          scopeFilenames: [
            batchScope.filename,
            rangeScope.filename,
            invalidBatchScope.filename,
            consolidatedBatchScope.filename,
            consolidatedRangeScope.filename,
          ],
          scopeSubtitles: [
            batchScope.subtitle,
            rangeScope.subtitle,
            invalidBatchScope.subtitle,
            consolidatedBatchScope.subtitle,
            consolidatedRangeScope.subtitle,
          ],
          fullCurrency,
          emptyMessages,
          subtitles,
        };
      },
      {
        activeMonth: ACTIVE_MONTH,
        employees: EMPLOYEES,
        employeeDependents: EMPLOYEE_DEPENDENTS,
        locationCost: LOCATION_COST,
        activeSummary: buildBatchSummary('batch_2', ACTIVE_MONTH),
      }
    );

    expect(helperResult).toMatchObject({
      batchListLength: 4,
      rawListLength: 1,
      activeStatus: 'active',
      completedStatus: 'completed',
      upcomingStatus: 'upcoming',
      invalidDateRange: 'not-a-date',
      missingBuild: null,
      missingMonth: null,
      invalidMonth: null,
      updatedConfigs: { saved: true },
      transformedTotal: 6,
      transformedPending: 4,
      transformedEmptyTotal: 0,
      fetchedSummaryTotal: 6,
      storedEmployees: EMPLOYEES.length,
      storedDependents: Object.keys(EMPLOYEE_DEPENDENTS).length,
      updatedEmployees: { ok: true },
      trendSeedLength: BATCH_TREND.length,
      locationSeedLength: LOCATION_COST.length,
      batchFilteredCount: 6,
      rangeFilteredCount: 7,
      locationOpenCount: 5,
      closedUnknownShort: 'UNK',
      tripletCurrent: 'batch_2',
      tripletFallbackIndex: 3,
      tripletEmptyCurrent: null,
      pastChecks: [false, true, false],
      enrollmentClosed: [true, false, true, false],
      statuses: ['completed', 'missed', 'missed', 'pending'],
      currencyCount: 5,
      emptyDependentTotalCount: 0,
      fallbackLocation: 'Unknown',
      trendLabel: 'Jun B2',
      emptyTrendLength: 0,
    });
    expect(helperResult.normalized).toEqual(['2026-06', '2026-06', 'custom-', '']);
    expect(helperResult.missingFetchMessage).toContain('batch_name and batch_month');
    expect(helperResult.dependentTotalCount).toBeGreaterThan(0);
    expect(helperResult.locationCostFirst).toBe('Chennai');
    expect(helperResult.scopeFilenames).toEqual(
      expect.arrayContaining([
        'insurance-batch-2',
        'insurance-range--2026-06-30',
        'insurance-consolidated-2026',
      ])
    );
    expect(helperResult.scopeSubtitles).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Odd Batch'),
        expect.stringContaining('2026-06-01'),
      ])
    );
    expect(helperResult.fullCurrency).toContain('1,23,456');
    expect(helperResult.emptyMessages[0]).toContain('No employees match "Anika".');
    expect(helperResult.emptyMessages[1]).toContain('date range');
    expect(helperResult.subtitles[0]).toContain('Filter: Pending');
  });
});
