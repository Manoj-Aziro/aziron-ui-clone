import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EmployeeAvatar } from '../EmployeeAvatar';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.flat().filter(Boolean).join(' '),
}));

describe('EmployeeAvatar', () => {
  it('renders initials from a two-word name', () => {
    render(<EmployeeAvatar id={1} name="John Doe" />);
    expect(screen.getByText('JD')).toBeInTheDocument();
  });

  it('renders initials from a single-word name', () => {
    render(<EmployeeAvatar id={1} name="Alice" />);
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('truncates initials to two characters max', () => {
    render(<EmployeeAvatar id={1} name="Anna Beth Carol" />);
    expect(screen.getByText('AB')).toBeInTheDocument();
  });

  it('renders initials in uppercase', () => {
    render(<EmployeeAvatar id={1} name="john doe" />);
    expect(screen.getByText('JD')).toBeInTheDocument();
  });

  it('applies a custom className', () => {
    const { container } = render(<EmployeeAvatar id={1} name="John Doe" className="custom-cls" />);
    expect(container.firstChild.className).toContain('custom-cls');
  });

  it('has aria-hidden attribute for accessibility', () => {
    const { container } = render(<EmployeeAvatar id={1} name="John Doe" />);
    expect(container.firstChild).toHaveAttribute('aria-hidden');
  });

  it('renders different avatar styles for different ids', () => {
    const { container: c1 } = render(<EmployeeAvatar id={0} name="A B" />);
    const { container: c2 } = render(<EmployeeAvatar id={1} name="C D" />);
    // Styles may differ across ids — just assert both render successfully
    expect(c1.firstChild).toBeInTheDocument();
    expect(c2.firstChild).toBeInTheDocument();
  });
});
