import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../components/insurance/InsuranceCycleMetricsSection', () => ({
  default: () => <div data-testid="cycle-metrics-section" />,
}));

import Cycle from '../Cycle';

describe('Cycle page', () => {
  it('renders without crashing', () => {
    expect(() => render(<Cycle />)).not.toThrow();
  });

  it('renders the InsuranceCycleMetricsSection', () => {
    render(<Cycle />);

    expect(screen.getByTestId('cycle-metrics-section')).toBeInTheDocument();
  });

  it('wraps the section inside a main element', () => {
    const { container } = render(<Cycle />);

    const main = container.querySelector('main');
    const section = screen.getByTestId('cycle-metrics-section');

    expect(main).toBeInTheDocument();
    expect(main).toContainElement(section);
  });
});
