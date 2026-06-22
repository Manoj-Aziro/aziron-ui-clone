import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { InvoicePageHeader } from '../InvoicePageHeader';
import { InvoiceFilterCard } from '../InvoiceFilterCard';
import { ReportMetricCards } from '../reports/ReportMetricCards';

describe('invoice primitives', () => {
  it('renders invoice page header content and actions', () => {
    render(
      <MemoryRouter>
        <InvoicePageHeader
          title="Invoices"
          description="Manage invoices"
          actions={<button type="button">New Invoice</button>}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Invoices' })).toBeInTheDocument();
    expect(screen.getByText('Manage invoices')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New Invoice' })).toBeInTheDocument();
  });

  it('renders invoice page header back link when provided', () => {
    render(
      <MemoryRouter>
        <InvoicePageHeader
          title="Revenue"
          backHref="/invoice-reports"
          backLabel="Back to Reports"
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /back to reports/i })).toHaveAttribute(
      'href',
      '/invoice-reports'
    );
  });

  it('renders filter card content and actions', () => {
    render(
      <InvoiceFilterCard actions={<button type="button">Apply</button>}>
        <div>Filter body</div>
      </InvoiceFilterCard>
    );

    expect(screen.getByText('Filter body')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument();
  });

  it('hides filter card when visible is false', () => {
    render(
      <InvoiceFilterCard visible={false}>
        <div>Hidden filter</div>
      </InvoiceFilterCard>
    );

    expect(screen.queryByText('Hidden filter')).not.toBeInTheDocument();
  });

  it('renders filter card without actions block when actions are not provided', () => {
    render(
      <InvoiceFilterCard>
        <div>Body only</div>
      </InvoiceFilterCard>
    );

    expect(screen.getByText('Body only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
  });

  it('renders report metric cards', () => {
    render(
      <ReportMetricCards
        items={[
          { label: 'Total Revenue', value: '₹10,000' },
          { label: 'Data Points', value: 5, helperText: 'Selected period' },
        ]}
      />
    );

    expect(screen.getByText('Total Revenue')).toBeInTheDocument();
    expect(screen.getByText('₹10,000')).toBeInTheDocument();
    expect(screen.getByText('Selected period')).toBeInTheDocument();
  });
});
