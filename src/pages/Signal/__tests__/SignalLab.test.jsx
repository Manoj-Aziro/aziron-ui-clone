import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  runtime: { meta: null, loading: false },
  scenarios: vi.fn(),
  runScenario: vi.fn(),
}));

vi.mock('@/pages/Signal/SignalRuntimeContext', () => ({
  useSignalRuntime: () => mocks.runtime,
  signalScenariosEnabled: (meta) => Boolean(meta?.scenarios_enabled),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    scenarios: (...args) => mocks.scenarios(...args),
    runScenario: (...args) => mocks.runScenario(...args),
  },
}));

vi.mock('@/components/signal/ScenarioGrid', () => ({
  default: ({ scenarios, onRun }) => (
    <div>
      {scenarios.map((scenario) => (
        <button key={scenario.name} type="button" onClick={() => onRun(scenario.name, 2)}>
          Run {scenario.name}
        </button>
      ))}
    </div>
  ),
}));

import SignalLab from '../SignalLab';

describe('SignalLab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.runtime = { meta: null, loading: false };
    mocks.scenarios.mockResolvedValue([{ name: 'db-saturation' }]);
    mocks.runScenario.mockResolvedValue({});
  });

  it('never exposes scenarios on a live profile even if a capability is misconfigured', () => {
    mocks.runtime = {
      meta: { profile: 'live', scenarios_enabled: true },
      loading: false,
    };
    render(<SignalLab />);
    expect(screen.getByText(/live profile never exposes fixture execution/i)).toBeInTheDocument();
    expect(mocks.scenarios).not.toHaveBeenCalled();
  });

  it('loads and runs scenarios only on an enabled isolated lab', async () => {
    mocks.runtime = {
      meta: { profile: 'lab', scenarios_enabled: true, scenario_tenant: 'signal-lab' },
      loading: false,
    };
    render(<SignalLab />);
    fireEvent.click(await screen.findByRole('button', { name: 'Run db-saturation' }));
    await waitFor(() => expect(mocks.runScenario).toHaveBeenCalledWith('db-saturation', 2));
    expect(screen.getByText(/Target tenant:/)).toBeInTheDocument();
  });
});
