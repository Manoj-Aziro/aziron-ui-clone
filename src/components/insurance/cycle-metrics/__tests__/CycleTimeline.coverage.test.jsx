import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// Stub lucide icons so we can assert which icon a given status renders.
vi.mock('lucide-react', () => ({
  CheckCircle2: (props) => <svg data-testid="icon-check" {...props} />,
  Circle: (props) => <svg data-testid="icon-circle" {...props} />,
  Play: (props) => <svg data-testid="icon-play" {...props} />,
}));

import CycleTimeline from '../CycleTimeline';

const baseStep = (overrides = {}) => ({
  id: 'step-1',
  date: 'Jun 1',
  title: 'Intake',
  primarySub: 'primary sub text',
  secondarySub: 'secondary sub text',
  status: 'upcoming',
  ...overrides,
});

describe('CycleTimeline', () => {
  it('renders the month label header with the processing timeline suffix', () => {
    render(<CycleTimeline monthLabel="June 2026" steps={[baseStep()]} />);
    expect(
      screen.getByRole('heading', { name: 'June 2026 - Processing Timeline' }),
    ).toBeInTheDocument();
  });

  it('renders step text content (date, title, primary and secondary subs)', () => {
    render(
      <CycleTimeline
        monthLabel="June"
        steps={[
          baseStep({
            date: 'Jun 5',
            title: 'Adjudication',
            primarySub: 'Primary detail',
            secondarySub: 'Secondary detail',
          }),
        ]}
      />,
    );
    expect(screen.getByText('Jun 5')).toBeInTheDocument();
    expect(screen.getByText('Adjudication')).toBeInTheDocument();
    expect(screen.getByText('Primary detail')).toBeInTheDocument();
    expect(screen.getByText('Secondary detail')).toBeInTheDocument();
  });

  it('renders the correct icon for each known status', () => {
    render(
      <CycleTimeline
        monthLabel="June"
        steps={[
          baseStep({ id: 'a', status: 'complete', title: 'Complete' }),
          baseStep({ id: 'b', status: 'current', title: 'Current' }),
          baseStep({ id: 'c', status: 'warning', title: 'Warning' }),
          baseStep({ id: 'd', status: 'upcoming', title: 'Upcoming' }),
        ]}
      />,
    );
    // complete -> CheckCircle2, current -> Play, warning + upcoming -> Circle
    expect(screen.getByTestId('icon-check')).toBeInTheDocument();
    expect(screen.getByTestId('icon-play')).toBeInTheDocument();
    // warning + upcoming both use Circle
    expect(screen.getAllByTestId('icon-circle')).toHaveLength(2);
  });

  it('falls back to the upcoming style/icon for an unknown status', () => {
    render(
      <CycleTimeline
        monthLabel="June"
        steps={[baseStep({ status: 'bogus-status', title: 'Unknown' })]}
      />,
    );
    // unknown status falls back to upcoming -> Circle icon
    expect(screen.getByTestId('icon-circle')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-check')).not.toBeInTheDocument();
    expect(screen.queryByTestId('icon-play')).not.toBeInTheDocument();
  });

  it('applies first/last/middle text alignment classes based on position', () => {
    render(
      <CycleTimeline
        monthLabel="June"
        steps={[
          baseStep({ id: 'first', title: 'First step' }),
          baseStep({ id: 'middle', title: 'Middle step' }),
          baseStep({ id: 'last', title: 'Last step' }),
        ]}
      />,
    );
    // Each title's containing node wrapper carries the alignment class.
    const firstWrap = screen.getByText('First step').parentElement;
    const middleWrap = screen.getByText('Middle step').parentElement;
    const lastWrap = screen.getByText('Last step').parentElement;

    expect(firstWrap).toHaveClass('text-left');
    expect(middleWrap).toHaveClass('text-center');
    expect(lastWrap).toHaveClass('text-right');
  });

  it('computes timeline min width and grid columns from the number of steps', () => {
    // With many steps the min width should scale with steps.length * 160.
    const manySteps = Array.from({ length: 8 }, (_, i) =>
      baseStep({ id: `s-${i}`, title: `Step ${i}` }),
    );
    const { container } = render(<CycleTimeline monthLabel="June" steps={manySteps} />);

    // 8 * 160 = 1280 which is > 960 floor
    const widthEl = container.querySelector('[style*="min-width"]');
    expect(widthEl).not.toBeNull();
    expect(widthEl.getAttribute('style')).toContain('1280px');

    const gridEls = container.querySelectorAll('[style*="grid-template-columns"]');
    expect(gridEls.length).toBeGreaterThan(0);
    expect(gridEls[0].getAttribute('style')).toContain('repeat(8,');
  });

  it('enforces the 960px minimum width floor for few steps', () => {
    const { container } = render(
      <CycleTimeline monthLabel="June" steps={[baseStep(), baseStep({ id: 'two' })]} />,
    );
    // 2 * 160 = 320 -> floored to 960
    const widthEl = container.querySelector('[style*="min-width"]');
    expect(widthEl.getAttribute('style')).toContain('960px');
  });

  it('renders one dot and one node per step', () => {
    const steps = [
      baseStep({ id: 'x', status: 'complete', title: 'X' }),
      baseStep({ id: 'y', status: 'current', title: 'Y' }),
    ];
    render(<CycleTimeline monthLabel="June" steps={steps} />);
    // 2 steps -> 2 icons total (one per dot)
    const allIcons = [
      ...screen.queryAllByTestId('icon-check'),
      ...screen.queryAllByTestId('icon-circle'),
      ...screen.queryAllByTestId('icon-play'),
    ];
    expect(allIcons).toHaveLength(2);
    expect(screen.getByText('X')).toBeInTheDocument();
    expect(screen.getByText('Y')).toBeInTheDocument();
  });
});
