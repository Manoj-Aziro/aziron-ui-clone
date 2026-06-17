import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';

// --- Mocks for heavy / external dependencies -------------------------------

const navMock = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => navMock,
}));

vi.mock('lucide-react', () => ({
  ArrowLeft: (props) => <span data-testid="arrow-left" {...props} />,
}));

// Child sections are heavy and tested separately — stub them out.
vi.mock('../InsurerSection', () => ({
  InsurerSection: () => <div data-testid="insurer-section" />,
}));
vi.mock('../PremiumSlabsSection', () => ({
  PremiumSlabsSection: () => <div data-testid="premium-slabs-section" />,
}));
vi.mock('../DocumentsSection', () => ({
  DocumentsSection: () => <div data-testid="documents-section" />,
}));
vi.mock('../BatchDurationSection', () => ({
  BatchDurationSection: () => <div data-testid="batch-duration-section" />,
}));
vi.mock('../DefaultCoverageSection', () => ({
  DefaultCoverageSection: () => <div data-testid="default-coverage-section" />,
}));
vi.mock('../SetupProgress', () => ({
  default: () => <div data-testid="setup-progress" />,
}));
vi.mock('../SectionJump', () => ({
  default: () => <div data-testid="section-jump" />,
}));
vi.mock('../premium-matrix/PremiumMatrix', () => ({
  default: () => <div data-testid="premium-matrix-section" />,
}));
vi.mock('../premium-matrix/utils', () => ({
  DEFAULT_PREMIUM_MATRIX: { coverageColumns: [], ageBands: [] },
}));

// The batch API module — control fetch + getBatchList behaviour per test.
const fetchBatchConfigsMock = vi.fn();
const getBatchListMock = vi.fn();
vi.mock('../../common/api-batches', () => ({
  fetchBatchConfigs: (...args) => fetchBatchConfigsMock(...args),
  getBatchList: (...args) => getBatchListMock(...args),
}));

import InsuranceConfigPage from '../index';

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <InsuranceConfigPage />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchBatchConfigsMock.mockResolvedValue({ data: {} });
});

describe('InsuranceConfigPage', () => {
  it('renders the page header and all visible sections', async () => {
    getBatchListMock.mockReturnValue([]);
    renderPage();

    expect(screen.getByText('Insurance setup')).toBeInTheDocument();
    expect(
      screen.getByText(/Set your insurer, age-based premiums/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Back to dashboard')).toBeInTheDocument();

    // Composed child sections render.
    expect(screen.getByTestId('section-jump')).toBeInTheDocument();
    expect(screen.getByTestId('setup-progress')).toBeInTheDocument();
    expect(screen.getByTestId('insurer-section')).toBeInTheDocument();
    expect(screen.getByTestId('default-coverage-section')).toBeInTheDocument();
    expect(screen.getByTestId('premium-matrix-section')).toBeInTheDocument();
  });

  it('wraps the default coverage section in a scroll target container', () => {
    getBatchListMock.mockReturnValue([]);
    const { container } = renderPage();
    const wrapper = container.querySelector('#section-default-coverage');
    expect(wrapper).toBeInTheDocument();
    expect(wrapper).toContainElement(screen.getByTestId('default-coverage-section'));
  });

  it('navigates back to the dashboard when the back button is clicked', () => {
    getBatchListMock.mockReturnValue([]);
    renderPage();
    fireEvent.click(screen.getByText('Back to dashboard'));
    expect(navMock).toHaveBeenCalledWith(-1);
  });

  it('does not show a plan-year badge when there is no batch month', async () => {
    // getBatchList returns empty -> firstBatchMonth undefined -> usePlanYear null.
    getBatchListMock.mockReturnValue([]);
    renderPage();

    await waitFor(() => expect(fetchBatchConfigsMock).toHaveBeenCalled());
    expect(screen.queryByText(/Plan year/i)).not.toBeInTheDocument();
  });

  it('extracts and displays the plan year from the first batch month', async () => {
    getBatchListMock.mockReturnValue([{ batchMonth: '2027-04-01' }]);
    renderPage();

    expect(await screen.findByText('Plan year 2027')).toBeInTheDocument();
    // getBatchList was given the resolved query data.
    await waitFor(() =>
      expect(getBatchListMock).toHaveBeenCalledWith({ data: {} })
    );
  });

  it('does not show a plan-year badge when batch month has no leading 4-digit year', async () => {
    getBatchListMock.mockReturnValue([{ batchMonth: 'April-2027' }]);
    renderPage();

    await waitFor(() => expect(getBatchListMock).toHaveBeenCalled());
    // Regex /^(\d{4})/ does not match -> match is null -> no badge.
    expect(screen.queryByText(/Plan year/i)).not.toBeInTheDocument();
  });

  it('handles a numeric batch month value when deriving the plan year', async () => {
    // firstBatchMonth is truthy but not a string — String() coercion path.
    getBatchListMock.mockReturnValue([{ batchMonth: 20250101 }]);
    renderPage();

    expect(await screen.findByText('Plan year 2025')).toBeInTheDocument();
  });
});
