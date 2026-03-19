import { describe, expect, it } from 'vitest';

import {
  aggregateDivisionRevenue,
  buildDivisionRevenueCsvData,
  formatDivisionRevenueContributionPercentage,
  isDivisionRevenueInvoiceIncluded,
  resolveDivisionRevenueMonthRange,
} from '../divisionRevenue';

const customers = [
  { id: 'cust-1', name: 'Acme Corp' },
  { id: 'cust-2', name: 'Globex' },
];

const projects = [
  { id: 'proj-1', name: 'Platform Revamp' },
  { id: 'proj-2', name: 'Data Migration' },
];

const invoices = [
  {
    id: 'inv-1',
    customer_id: 'cust-1',
    project_id: 'proj-1',
    month: 'March',
    year: 2026,
    division: 'Aziro India',
    status: 'submitted',
    gross_revenue: 1000,
  },
  {
    id: 'inv-2',
    customer_id: 'cust-1',
    project_id: 'proj-2',
    month: 'March',
    year: 2026,
    division: 'Aziro India',
    status: 'paid',
    gross_revenue: '500.5',
  },
  {
    id: 'inv-3',
    customer_id: 'cust-2',
    project_id: 'proj-2',
    month: 'April',
    year: 2026,
    division: 'Aziro US',
    status: 'finalized',
    gross_revenue: 900,
  },
  {
    id: 'inv-4',
    customer_id: 'cust-2',
    project_id: 'proj-2',
    month: 'March',
    year: 2026,
    division: 'Aziro India',
    status: 'draft',
    gross_revenue: 700,
  },
  {
    id: 'inv-5',
    customer_id: 'cust-2',
    project_id: 'proj-2',
    month: 'March',
    year: 2026,
    division: 'Aziro India',
    status: 'voided',
    gross_revenue: 800,
  },
  {
    id: 'inv-6',
    customer_id: null,
    project_id: null,
    customer: { name: '' },
    project: { name: '' },
    month: 'March',
    year: 2026,
    division: 'Aziro India',
    status: 'approved',
    gross_revenue: 'abc',
  },
];

describe('divisionRevenue helpers', () => {
  it('filters invoices by month range and supported statuses', () => {
    expect(
      invoices.filter((invoice) =>
        isDivisionRevenueInvoiceIncluded(invoice, {
          start_month: '2026-03',
          end_month: '2026-03',
        })
      )
    ).toHaveLength(3);
  });

  it('aggregates gross revenue by customer and project', () => {
    expect(
      aggregateDivisionRevenue({
        invoices,
        customers,
        projects,
        filters: { start_month: '2026-03', end_month: '2026-03' },
      })
    ).toEqual([
      {
        customerId: 'cust-1',
        customerName: 'Acme Corp',
        totalRevenue: 1500.5,
        invoiceCount: 2,
        projectCount: 2,
        projects: [
          {
            projectId: 'proj-1',
            projectName: 'Platform Revamp',
            revenue: 1000,
            invoiceCount: 1,
          },
          {
            projectId: 'proj-2',
            projectName: 'Data Migration',
            revenue: 500.5,
            invoiceCount: 1,
          },
        ],
      },
      {
        customerId: '__unknown_customer__',
        customerName: 'Unknown Customer',
        totalRevenue: 0,
        invoiceCount: 1,
        projectCount: 1,
        projects: [
          {
            projectId: '__unknown_project__',
            projectName: 'Unknown Project',
            revenue: 0,
            invoiceCount: 1,
          },
        ],
      },
    ]);
  });

  it('returns other matching periods when month range changes', () => {
    expect(
      aggregateDivisionRevenue({
        invoices,
        customers,
        projects,
        filters: { start_month: '2026-04', end_month: '2026-04' },
      })
    ).toEqual([
      {
        customerId: 'cust-2',
        customerName: 'Globex',
        totalRevenue: 900,
        invoiceCount: 1,
        projectCount: 1,
        projects: [
          {
            projectId: 'proj-2',
            projectName: 'Data Migration',
            revenue: 900,
            invoiceCount: 1,
          },
        ],
      },
    ]);
  });

  it('normalizes reversed month ranges', () => {
    expect(
      resolveDivisionRevenueMonthRange({
        start_month: '2026-05',
        end_month: '2026-03',
      })
    ).toEqual({
      startMonth: '2026-03',
      endMonth: '2026-05',
    });
  });

  it('builds csv rows that match the customer summary table', () => {
    const customerRows = aggregateDivisionRevenue({
      invoices,
      customers,
      projects,
      filters: { start_month: '2026-03', end_month: '2026-03' },
    });

    expect(
      buildDivisionRevenueCsvData({
        customerRows,
        grandTotalRevenue: 1500.5,
        formatRevenue: (amount) => `revenue:${amount}`,
      })
    ).toEqual([
      {
        Customer: 'Acme Corp',
        'Project Count': 2,
        'Invoice Count': 2,
        'Contribution %': '100.0%',
        'Total Revenue': 'revenue:1500.5',
      },
      {
        Customer: 'Unknown Customer',
        'Project Count': 1,
        'Invoice Count': 1,
        'Contribution %': '0.0%',
        'Total Revenue': 'revenue:0',
      },
    ]);
  });

  it('returns a placeholder contribution when the total is zero', () => {
    expect(formatDivisionRevenueContributionPercentage(100, 0)).toBe('-');
  });
});
