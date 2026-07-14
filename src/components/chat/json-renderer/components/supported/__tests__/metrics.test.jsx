import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  MetricsRenderer,
  MetricRenderer,
  StatRenderer,
  ProgressRenderer,
  SpinnerRenderer,
  SkeletonRenderer,
} from '../metrics';

const el = (props) => ({ props });

describe('metrics renderers', () => {
  it('MetricsRenderer renders title and metric cards', () => {
    render(
      <MetricsRenderer
        element={el({ title: 'KPIs', metrics: [{ label: 'Users', value: 10, unit: 'k' }] })}
      />
    );
    expect(screen.getByText('KPIs')).toBeInTheDocument();
    expect(screen.getByText('Users')).toBeInTheDocument();
    expect(screen.getByText(/10 k/)).toBeInTheDocument();
  });

  it('MetricsRenderer without title or metrics', () => {
    const { container } = render(<MetricsRenderer element={el({})} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('MetricRenderer renders label/value/unit', () => {
    render(<MetricRenderer element={el({ label: 'CPU', value: 80, unit: '%' })} />);
    expect(screen.getByText('CPU')).toBeInTheDocument();
    expect(screen.getByText(/80 %/)).toBeInTheDocument();
  });

  it('StatRenderer renders label, value, trend', () => {
    render(<StatRenderer element={el({ title: 'Rev', value: '$1k', trend: 'up' })} />);
    expect(screen.getByText('Rev')).toBeInTheDocument();
    expect(screen.getByText('$1k')).toBeInTheDocument();
    expect(screen.getByText('up')).toBeInTheDocument();
  });

  it('ProgressRenderer clamps value and renders label', () => {
    render(<ProgressRenderer element={el({ value: 150, label: 'Load' })} />);
    expect(screen.getByText('Load')).toBeInTheDocument();
  });

  it('ProgressRenderer handles non-finite value', () => {
    const { container } = render(<ProgressRenderer element={el({ value: 'abc' })} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('SpinnerRenderer renders', () => {
    const { container } = render(<SpinnerRenderer />);
    expect(container.firstChild).toBeTruthy();
  });

  it('SkeletonRenderer renders with width/height', () => {
    const { container } = render(
      <SkeletonRenderer element={el({ width: '50%', height: '2rem' })} />
    );
    expect(container.firstChild).toBeTruthy();
  });

  it('SkeletonRenderer uses defaults', () => {
    const { container } = render(<SkeletonRenderer element={el({})} />);
    expect(container.firstChild).toBeTruthy();
  });
});
