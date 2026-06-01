import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, beforeEach, expect, it, vi } from 'vitest';

import { MetricCard } from '../MetricCard';

const mocks = vi.hoisted(() => ({
  cardProps: null,
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, onClick, className, style }) => (
    <div data-testid="metric-card" onClick={onClick} className={className} style={style}>
      {children}
    </div>
  ),
}));

vi.mock('lucide-react', () => ({
  TrendingUp: () => <span data-testid="trending-up" />,
  TrendingDown: () => <span data-testid="trending-down" />,
}));

function MockIcon() {
  return <svg data-testid="metric-icon" />;
}

const defaultProps = {
  icon: MockIcon,
  label: 'Total Employees',
  value: '120',
  variant: 'primary',
};

describe('MetricCard', () => {
  it('renders skeleton cards when isLoading is true', () => {
    render(<MetricCard {...defaultProps} isLoading />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByText('Total Employees')).not.toBeInTheDocument();
  });

  it('renders label and value when not loading', () => {
    render(<MetricCard {...defaultProps} />);
    expect(screen.getByText('Total Employees')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
  });

  it('renders the icon', () => {
    render(<MetricCard {...defaultProps} />);
    expect(screen.getByTestId('metric-icon')).toBeInTheDocument();
  });

  it('renders error text when isError is true', () => {
    render(<MetricCard {...defaultProps} isError />);
    expect(screen.getByText('error')).toBeInTheDocument();
    expect(screen.queryByText('120')).not.toBeInTheDocument();
  });

  it('renders sub text when provided', () => {
    render(<MetricCard {...defaultProps} sub="of 150 total" />);
    expect(screen.getByText('of 150 total')).toBeInTheDocument();
  });

  it('does not render sub text when not provided', () => {
    render(<MetricCard {...defaultProps} />);
    expect(screen.queryByText('of 150 total')).not.toBeInTheDocument();
  });

  it('shows TrendingUp icon for positive trend', () => {
    render(<MetricCard {...defaultProps} trend={5} />);
    expect(screen.getByTestId('trending-up')).toBeInTheDocument();
    expect(screen.getByText('5%')).toBeInTheDocument();
  });

  it('shows TrendingDown icon for negative trend', () => {
    render(<MetricCard {...defaultProps} trend={-3} />);
    expect(screen.getByTestId('trending-down')).toBeInTheDocument();
    expect(screen.getByText('3%')).toBeInTheDocument();
  });

  it('does not render trend section when trend is null', () => {
    render(<MetricCard {...defaultProps} trend={null} />);
    expect(screen.queryByTestId('trending-up')).not.toBeInTheDocument();
    expect(screen.queryByTestId('trending-down')).not.toBeInTheDocument();
  });

  it('calls onClick when the card is clicked', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<MetricCard {...defaultProps} onClick={onClick} />);
    await user.click(screen.getByTestId('metric-card'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('applies ring class when active is true', () => {
    render(<MetricCard {...defaultProps} active />);
    expect(screen.getByTestId('metric-card').className).toContain('ring-primary');
  });

  it('falls back to primary variant styles for unknown variant', () => {
    render(<MetricCard {...defaultProps} variant="unknown-variant" />);
    expect(screen.getByText('Total Employees')).toBeInTheDocument();
  });
});
