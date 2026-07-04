import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ScenarioGrid from '../ScenarioGrid';

describe('ScenarioGrid', () => {
  it('shows the empty state when there are no scenarios', () => {
    render(<ScenarioGrid scenarios={[]} onRun={vi.fn()} />);
    expect(screen.getByText('No scenario fixtures')).toBeInTheDocument();
  });

  it('treats a missing scenarios prop the same as empty', () => {
    render(<ScenarioGrid onRun={vi.fn()} />);
    expect(screen.getByText('No scenario fixtures')).toBeInTheDocument();
  });

  it('renders a card per scenario with title, description, event count, and duration', () => {
    render(
      <ScenarioGrid
        scenarios={[
          {
            name: 'db-saturation',
            title: 'DB saturation',
            description: 'connection pool exhaustion storm',
            events: 108,
            duration_sec: 21.75,
          },
        ]}
        onRun={vi.fn()}
      />
    );
    expect(screen.getByText('DB saturation')).toBeInTheDocument();
    expect(screen.getByText(/connection pool exhaustion storm/)).toBeInTheDocument();
    expect(screen.getByText(/108 events · 22s/)).toBeInTheDocument();
  });

  it('falls back to the scenario name when no title is given', () => {
    render(
      <ScenarioGrid scenarios={[{ name: 'noise', events: 10, duration_sec: 5 }]} onRun={vi.fn()} />
    );
    // Renders twice: once as the title fallback, once in the card's own name tag.
    expect(screen.getAllByText('noise')).toHaveLength(2);
  });

  it('runs at 2x and 6x speed from the two run buttons', () => {
    const onRun = vi.fn();
    render(
      <ScenarioGrid
        scenarios={[{ name: 'db-saturation', events: 108, duration_sec: 20 }]}
        onRun={onRun}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /run 2×/i }));
    expect(onRun).toHaveBeenCalledWith('db-saturation', 2);
    fireEvent.click(screen.getByRole('button', { name: '6×' }));
    expect(onRun).toHaveBeenCalledWith('db-saturation', 6);
  });

  it('shows a live running state with sent/total instead of the run buttons', () => {
    render(
      <ScenarioGrid
        scenarios={[
          { name: 'db-saturation', events: 108, duration_sec: 20, running: true, sent: 42 },
        ]}
        onRun={vi.fn()}
      />
    );
    expect(screen.getByText(/running · 42\/108/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /run 2×/i })).not.toBeInTheDocument();
  });

  it("disables only the busy card's run buttons, leaving other cards usable", () => {
    render(
      <ScenarioGrid
        scenarios={[
          { name: 'db-saturation', title: 'DB Saturation', events: 108, duration_sec: 20 },
          { name: 'memory-leak', title: 'Memory Leak', events: 50, duration_sec: 10 },
        ]}
        onRun={vi.fn()}
        busyName="db-saturation"
      />
    );
    // Title text is a unique, direct sibling of the button row within the card's
    // own root <div> — its parentElement IS that card container.
    const busyCard = screen.getByText('DB Saturation').parentElement;
    const idleCard = screen.getByText('Memory Leak').parentElement;
    expect(within(busyCard).getByRole('button', { name: /run 2×/i })).toBeDisabled();
    expect(within(idleCard).getByRole('button', { name: /run 2×/i })).not.toBeDisabled();
  });
});
