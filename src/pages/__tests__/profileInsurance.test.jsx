import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProfileInsurance from '../ProfileInsurance';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  policySheetProps: null,
  outletProps: null,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  Outlet: (props) => {
    mocks.outletProps = props;
    return <div data-testid="outlet" />;
  },
}));

vi.mock('@/components/profile/PolicyPreviewSheet', () => ({
  default: (props) => {
    mocks.policySheetProps = props;
    return <div data-testid="policy-preview-sheet" />;
  },
}));

describe('ProfileInsurance page', () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.policySheetProps = null;
    mocks.outletProps = null;
  });

  it('renders outlet and policy preview sheet', () => {
    render(<ProfileInsurance />);
    expect(screen.getByTestId('outlet')).toBeInTheDocument();
    expect(screen.getByTestId('policy-preview-sheet')).toBeInTheDocument();
    expect(mocks.policySheetProps.policyOpen).toBe(false);
  });

  it('handleProceed closes the sheet and navigates to enrollment', () => {
    render(<ProfileInsurance />);
    mocks.policySheetProps.handleProceed();
    expect(mocks.policySheetProps.setPolicyOpen).toBeTypeOf('function');
    expect(mocks.navigate).toHaveBeenCalledWith('/profile/insurance/enrollment');
  });

  it('passes setPolicyOpen down via outlet context', () => {
    render(<ProfileInsurance />);
    expect(mocks.outletProps.context.setPolicyOpen).toBeTypeOf('function');
  });
});
