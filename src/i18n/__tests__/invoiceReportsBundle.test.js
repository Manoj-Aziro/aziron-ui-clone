import { describe, expect, it } from 'vitest';

import enIR_aging from '../locales/en/invoice-reports/aging.json';
import enIR_common from '../locales/en/invoice-reports/common.json';
import enIR_divisionRevenue from '../locales/en/invoice-reports/divisionRevenue.json';
import enIR_monthlyMatrix from '../locales/en/invoice-reports/monthlyMatrix.json';
import enIR_overdue from '../locales/en/invoice-reports/overdue.json';
import enIR_paymentTrends from '../locales/en/invoice-reports/paymentTrends.json';
import enIR_receivables from '../locales/en/invoice-reports/receivables.json';
import enIR_reports from '../locales/en/invoice-reports/reports.json';
import enIR_revenue from '../locales/en/invoice-reports/revenue.json';
import jaIR_aging from '../locales/ja/invoice-reports/aging.json';
import jaIR_common from '../locales/ja/invoice-reports/common.json';
import jaIR_divisionRevenue from '../locales/ja/invoice-reports/divisionRevenue.json';
import jaIR_monthlyMatrix from '../locales/ja/invoice-reports/monthlyMatrix.json';
import jaIR_overdue from '../locales/ja/invoice-reports/overdue.json';
import jaIR_paymentTrends from '../locales/ja/invoice-reports/paymentTrends.json';
import jaIR_receivables from '../locales/ja/invoice-reports/receivables.json';
import jaIR_reports from '../locales/ja/invoice-reports/reports.json';
import jaIR_revenue from '../locales/ja/invoice-reports/revenue.json';
import { enInvoiceReportsBundle, jaInvoiceReportsBundle } from '../invoiceReportsBundle';

describe('invoiceReportsBundle', () => {
  it('builds English bundle from source fragments with compatibility key', () => {
    expect(enInvoiceReportsBundle).toMatchObject({
      reports: enIR_reports.reports,
      viewReport: enIR_reports.reports.viewReport,
      common: enIR_common,
      receivables: enIR_receivables,
      divisionRevenue: enIR_divisionRevenue,
      revenue: enIR_revenue,
      paymentTrends: enIR_paymentTrends,
      monthlyMatrix: enIR_monthlyMatrix,
      aging: enIR_aging,
      overdue: enIR_overdue,
    });
  });

  it('builds Japanese bundle from source fragments with compatibility key', () => {
    expect(jaInvoiceReportsBundle).toMatchObject({
      reports: jaIR_reports.reports,
      viewReport: jaIR_reports.reports.viewReport,
      common: jaIR_common,
      receivables: jaIR_receivables,
      divisionRevenue: jaIR_divisionRevenue,
      revenue: jaIR_revenue,
      paymentTrends: jaIR_paymentTrends,
      monthlyMatrix: jaIR_monthlyMatrix,
      aging: jaIR_aging,
      overdue: jaIR_overdue,
    });
  });

  it('keeps viewReport synchronized with reports.viewReport in both locales', () => {
    expect(enInvoiceReportsBundle.viewReport).toBe(enInvoiceReportsBundle.reports.viewReport);
    expect(jaInvoiceReportsBundle.viewReport).toBe(jaInvoiceReportsBundle.reports.viewReport);
  });
});
