import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ProfileInsuranceEnrollment from '../ProfileInsuranceEnrollment';

vi.mock('@/components/profile/InsuranceEnrollment', () => ({
  default: () => <div data-testid="insurance-enrollment">Enrollment</div>,
}));

describe('ProfileInsuranceEnrollment page', () => {
  it('renders the insurance enrollment component inside a wrapper', () => {
    render(<ProfileInsuranceEnrollment />);
    expect(screen.getByTestId('insurance-enrollment')).toBeInTheDocument();
  });
});
