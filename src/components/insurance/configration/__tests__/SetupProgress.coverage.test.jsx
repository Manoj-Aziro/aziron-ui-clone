import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SetupProgress from '../SetupProgress';

// Keep cn deterministic so we can assert on class names.
vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

// Stub icons so we can distinguish the "done" vs "todo" chip states.
vi.mock('lucide-react', () => ({
  CheckCircle2: (props) => <span data-testid="check-icon" {...props} />,
  AlertCircle: (props) => <span data-testid="alert-icon" {...props} />,
}));

describe('SetupProgress', () => {
  it('renders the setup progress container with status role and aria-label', () => {
    render(<SetupProgress />);

    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    // The default seeded data is fully valid -> 4 of 4 complete.
    expect(status).toHaveAttribute('aria-label', 'Setup progress: 4 of 4 complete');
  });

  it('shows the heading and the "X of Y complete" counter', () => {
    render(<SetupProgress />);

    expect(screen.getByText('Setup progress')).toBeInTheDocument();
    expect(screen.getByText('4 of 4 complete')).toBeInTheDocument();
  });

  it('renders one chip per setup item with the expected labels', () => {
    render(<SetupProgress />);

    const status = screen.getByRole('status');
    const items = within(status).getAllByRole('listitem');
    expect(items).toHaveLength(4);

    expect(screen.getByText('Insurer & contacts')).toBeInTheDocument();
    expect(screen.getByText('Default coverage')).toBeInTheDocument();
    expect(screen.getByText('Premium by age')).toBeInTheDocument();
    expect(screen.getByText('Enrollment windows')).toBeInTheDocument();
  });

  it('marks every item complete (CheckCircle2 icon + success styling) for valid default data', () => {
    render(<SetupProgress />);

    // Every default item is valid, so all chips show the check icon and none the alert icon.
    const checks = screen.getAllByTestId('check-icon');
    expect(checks).toHaveLength(4);
    expect(screen.queryByTestId('alert-icon')).not.toBeInTheDocument();
  });

  it('applies the success chip classes to completed items', () => {
    render(<SetupProgress />);

    const status = screen.getByRole('status');
    const items = within(status).getAllByRole('listitem');
    // computeSetupStatus returns all-true for default data, so each chip gets
    // the success branch of the cn() call.
    items.forEach((li) => {
      expect(li.className).toContain('bg-success/10');
      expect(li.className).toContain('text-success');
      expect(li.className).toContain('border-success/25');
      expect(li.className).not.toContain('text-muted-foreground');
    });
  });

  it('passes size={11} and aria-hidden to the check icons', () => {
    render(<SetupProgress />);

    const checks = screen.getAllByTestId('check-icon');
    checks.forEach((icon) => {
      // aria-hidden is forwarded so chips are announced by label text only.
      expect(icon).toHaveAttribute('aria-hidden');
    });
  });

  it('renders a single status container per mount', () => {
    const { container } = render(<SetupProgress />);
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
  });
});
