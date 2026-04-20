import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Reports from '../Reports';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  t: vi.fn((key) => `translated:${key}`),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

describe('Invoice Reports page', () => {
  it('renders translated header and all report cards', () => {
    render(<Reports />);

    expect(screen.getByRole('heading', { name: 'translated:reports.title' })).toBeInTheDocument();
    expect(screen.getByText('translated:reports.subtitle')).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { name: 'translated:reports.receivables.title' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'translated:reports.customerRevenue.title' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'translated:reports.projectRevenue.title' })
    ).toBeInTheDocument();

    expect(screen.getByText('translated:reports.receivables.description')).toBeInTheDocument();
    expect(screen.getByText('translated:reports.customerRevenue.description')).toBeInTheDocument();
    expect(screen.getByText('translated:reports.projectRevenue.description')).toBeInTheDocument();
    expect(screen.getAllByText('translated:reports.viewReport')).toHaveLength(3);
  });

  it('navigates to the expected route when report cards are clicked', () => {
    render(<Reports />);

    const receivables = screen
      .getByRole('heading', { name: 'translated:reports.receivables.title' })
      .closest('button');
    const customer = screen
      .getByRole('heading', { name: 'translated:reports.customerRevenue.title' })
      .closest('button');
    const project = screen
      .getByRole('heading', { name: 'translated:reports.projectRevenue.title' })
      .closest('button');

    fireEvent.click(receivables);
    fireEvent.click(customer);
    fireEvent.click(project);

    expect(mocks.navigate).toHaveBeenNthCalledWith(1, '/invoice-reports/receivables');
    expect(mocks.navigate).toHaveBeenNthCalledWith(2, '/invoice-reports/customer-revenue');
    expect(mocks.navigate).toHaveBeenNthCalledWith(3, '/invoice-reports/project-revenue');
  });
});
