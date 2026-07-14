import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const qMocks = vi.hoisted(() => ({ data: undefined }));
const navMock = vi.hoisted(() => vi.fn());

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: qMocks.data }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => navMock,
}));

vi.mock('lucide-react', () => ({
  ArrowLeft: () => <span data-testid="back-icon" />,
}));

vi.mock('../InsurerSection', () => ({ InsurerSection: () => <div data-testid="insurer" /> }));
vi.mock('../PremiumSlabsSection', () => ({
  PremiumSlabsSection: () => <div data-testid="slabs" />,
}));
vi.mock('../DocumentsSection', () => ({ DocumentsSection: () => <div data-testid="docs" /> }));
vi.mock('../BatchDurationSection', () => ({
  BatchDurationSection: () => <div data-testid="batch" />,
}));
vi.mock('../DefaultCoverageSection', () => ({
  DefaultCoverageSection: () => <div data-testid="default-cov" />,
}));
vi.mock('../SetupProgress', () => ({ default: () => <div data-testid="setup-progress" /> }));
vi.mock('../SectionJump', () => ({ default: () => <div data-testid="section-jump" /> }));
vi.mock('../premium-matrix/PremiumMatrix', () => ({
  default: () => <div data-testid="premium-matrix" />,
}));
vi.mock('../premium-matrix/utils', () => ({ DEFAULT_PREMIUM_MATRIX: {} }));

vi.mock('../../common/Container', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('@/components/ui/title', () => ({ Title: ({ children }) => <h1>{children}</h1> }));
vi.mock('@/components/ui/text', () => ({ default: ({ children }) => <p>{children}</p> }));

vi.mock('../../common/api-batches', () => ({
  fetchBatchConfigs: vi.fn(),
  getBatchList: (configs) => configs?.list ?? [],
}));

import InsuranceConfigPage from '../index';

describe('InsuranceConfigPage', () => {
  beforeEach(() => {
    qMocks.data = undefined;
  });

  it('renders the page header, sections and child panels', () => {
    render(<InsuranceConfigPage />);
    expect(screen.getByText('Insurance setup')).toBeInTheDocument();
    expect(screen.getByTestId('setup-progress')).toBeInTheDocument();
    expect(screen.getByTestId('section-jump')).toBeInTheDocument();
    expect(screen.getByTestId('insurer')).toBeInTheDocument();
    expect(screen.getByTestId('default-cov')).toBeInTheDocument();
    expect(screen.getByTestId('premium-matrix')).toBeInTheDocument();
  });

  it('navigates back when the back button is clicked', () => {
    render(<InsuranceConfigPage />);
    fireEvent.click(screen.getByText('Back to dashboard'));
    expect(navMock).toHaveBeenCalledWith(-1);
  });

  it('hides the plan-year badge when no batch month is available', () => {
    qMocks.data = { list: [] };
    render(<InsuranceConfigPage />);
    expect(screen.queryByText(/Plan year/)).not.toBeInTheDocument();
  });

  it('renders the plan-year badge derived from the first batch month', () => {
    qMocks.data = { list: [{ batchMonth: '2026-05' }] };
    render(<InsuranceConfigPage />);
    expect(screen.getByText('Plan year 2026')).toBeInTheDocument();
  });

  it('hides the plan-year badge when the batch month has no year prefix', () => {
    qMocks.data = { list: [{ batchMonth: 'May' }] };
    render(<InsuranceConfigPage />);
    expect(screen.queryByText(/Plan year/)).not.toBeInTheDocument();
  });
});
