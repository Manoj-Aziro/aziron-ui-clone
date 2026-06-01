import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Configuration from '../Configuration';

const mocks = vi.hoisted(() => ({
  insuranceConfigProps: null,
}));

vi.mock('@/components/layout', () => ({
  default: ({ children }) => <div data-testid="layout">{children}</div>,
}));

vi.mock('@/components/insurance/configration', () => ({
  default: (props) => {
    mocks.insuranceConfigProps = props;
    return <div data-testid="insurance-config-page" />;
  },
}));

describe('Configuration page', () => {
  it('renders InsuranceConfigPage inside Layout', () => {
    render(<Configuration />);

    expect(screen.getByTestId('layout')).toBeInTheDocument();
    expect(screen.getByTestId('insurance-config-page')).toBeInTheDocument();
  });

  it('InsuranceConfigPage is a child of Layout', () => {
    render(<Configuration />);

    const layout = screen.getByTestId('layout');
    const configPage = screen.getByTestId('insurance-config-page');

    expect(layout).toContainElement(configPage);
  });

  it('renders without crashing', () => {
    expect(() => render(<Configuration />)).not.toThrow();
  });
});
