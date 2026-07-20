import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSignalCorrelation: vi.fn(),
  dimensionCardsProps: null,
  chainListProps: null,
  chainDesignerProps: null,
  thresholdTunerProps: null,
}));

// ConfirmDialog (rendered for real below) pulls in useTranslation — stub it the
// same way the repo's own ConfirmDialog.test.jsx does.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k) => k,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

vi.mock('@/pages/Signal/hooks/useSignalCorrelation', () => ({
  useSignalCorrelation: () => mocks.useSignalCorrelation(),
}));

// Stub every @/components/signal/* child — each is owned by another agent's
// batch of component tests. Capture props on the shared `mocks` object so we
// can assert the page wired the right data/callbacks down, exactly like the
// DeclareIncidentDialog stub in SignalIncidents.test.jsx.
vi.mock('@/components/signal/DimensionCards', () => ({
  default: (props) => {
    mocks.dimensionCardsProps = props;
    return <div data-testid="dimension-cards">dimension-cards-stub</div>;
  },
}));

vi.mock('@/components/signal/ChainList', () => ({
  default: (props) => {
    mocks.chainListProps = props;
    return <div data-testid="chain-list">chain-list-stub</div>;
  },
}));

vi.mock('@/components/signal/ChainDesigner', () => ({
  default: (props) => {
    mocks.chainDesignerProps = props;
    return props.open ? <div data-testid="chain-designer-open">chain-designer-open</div> : null;
  },
}));

vi.mock('@/components/signal/ThresholdTuner', () => ({
  default: (props) => {
    mocks.thresholdTunerProps = props;
    return props.open ? <div data-testid="threshold-tuner-open">threshold-tuner-open</div> : null;
  },
}));

vi.mock('@/components/signal/RuleProposalQueue', () => ({
  default: () => <div data-testid="rule-proposal-queue">rule-proposal-queue-stub</div>,
}));

import SignalCorrelation from '../SignalCorrelation';

function setHook(overrides = {}) {
  mocks.useSignalCorrelation.mockReturnValue({
    config: null,
    chains: null,
    incidents: [],
    loading: false,
    error: null,
    saving: false,
    lastUpdated: null,
    putConfig: vi.fn(),
    upsertChain: vi.fn(),
    toggleChain: vi.fn(),
    deleteChain: vi.fn(),
    reload: vi.fn(),
    ...overrides,
  });
}

describe('SignalCorrelation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dimensionCardsProps = null;
    mocks.chainListProps = null;
    mocks.chainDesignerProps = null;
    mocks.thresholdTunerProps = null;
  });

  it('shows the skeleton while loading with no prior config', () => {
    setHook({ loading: true, config: null });
    render(<SignalCorrelation />);
    expect(screen.getByLabelText('Loading correlation engine')).toBeInTheDocument();
  });

  it('shows an error panel with a retry action when loading failed with no config yet', () => {
    const reload = vi.fn();
    setHook({ error: new Error('engine unreachable'), config: null, reload });
    render(<SignalCorrelation />);
    expect(screen.getByText('engine unreachable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic error message when the error has none', () => {
    setHook({ error: {}, config: null });
    render(<SignalCorrelation />);
    expect(screen.getByText('Failed to load correlation engine')).toBeInTheDocument();
  });

  it('renders the dimensions and chain summary, forwarding config/chains/useCounts once loaded', () => {
    setHook({
      config: { attach_threshold: 0.62 },
      chains: {
        chains: [
          { name: 'db-cascade', enabled: true },
          { name: 'deploy-blip', enabled: false },
        ],
        classes: ['restart', 'deploy'],
      },
      incidents: [
        { id: 'INC-1', chain_name: 'db-cascade' },
        { id: 'INC-2', chain_name: 'db-cascade' },
        { id: 'INC-3', chain_name: 'deploy-blip' },
        { id: 'INC-4' },
      ],
    });
    render(<SignalCorrelation />);

    expect(screen.getByText('0.62')).toBeInTheDocument();
    expect(screen.getByText(/2 rules \(1 enabled\)/)).toBeInTheDocument();
    expect(mocks.dimensionCardsProps.config).toEqual({ attach_threshold: 0.62 });
    expect(mocks.chainListProps.chains).toEqual([
      { name: 'db-cascade', enabled: true },
      { name: 'deploy-blip', enabled: false },
    ]);
    expect(mocks.chainListProps.useCounts).toEqual({ 'db-cascade': 2, 'deploy-blip': 1 });
  });

  it('falls back to an em dash and zero counts when config/chains have no data yet', () => {
    setHook({ config: {}, chains: null });
    render(<SignalCorrelation />);
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText(/0 rules \(0 enabled\)/)).toBeInTheDocument();
    expect(mocks.chainListProps.chains).toEqual([]);
    expect(mocks.chainListProps.useCounts).toEqual({});
  });

  it('calls reload when the Refresh button is clicked', () => {
    const reload = vi.fn();
    setHook({ config: {}, reload });
    render(<SignalCorrelation />);
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('toggles the threshold tuner open and closed from the header action', () => {
    setHook({ config: {} });
    render(<SignalCorrelation />);
    expect(mocks.thresholdTunerProps.open).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /tune thresholds/i }));
    expect(mocks.thresholdTunerProps.open).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /tune thresholds/i }));
    expect(mocks.thresholdTunerProps.open).toBe(false);
  });

  it('passes the saving flag to the tuner and designer, and applies threshold changes through putConfig', () => {
    const putConfig = vi.fn();
    setHook({ config: {}, putConfig, saving: true });
    render(<SignalCorrelation />);
    expect(mocks.thresholdTunerProps.saving).toBe(true);
    expect(mocks.chainDesignerProps.saving).toBe(true);
    mocks.thresholdTunerProps.onApply({ attach_threshold: 0.7 });
    expect(putConfig).toHaveBeenCalledWith({ attach_threshold: 0.7 });
  });

  it('opens the chain designer for a new chain with no preset chain', () => {
    setHook({ config: {}, chains: { chains: [{ name: 'a', enabled: true }], classes: [] } });
    render(<SignalCorrelation />);
    fireEvent.click(screen.getByRole('button', { name: /new causal chain/i }));
    expect(mocks.chainDesignerProps.open).toBe(true);
    expect(mocks.chainDesignerProps.chain).toBeNull();
  });

  it('opens the chain designer pre-filled and with the step vocabulary when editing an existing chain', () => {
    const chainRules = [
      { name: 'db-cascade', enabled: true },
      { name: 'deploy-blip', enabled: false },
    ];
    setHook({ config: {}, chains: { chains: chainRules, classes: ['restart', 'deploy'] } });
    render(<SignalCorrelation />);
    act(() => {
      mocks.chainListProps.onEdit('deploy-blip');
    });
    expect(mocks.chainDesignerProps.open).toBe(true);
    expect(mocks.chainDesignerProps.chain).toEqual({ name: 'deploy-blip', enabled: false });
    expect(mocks.chainDesignerProps.classes).toEqual(['restart', 'deploy']);
  });

  it('wires chain enable/disable straight to the hook', () => {
    const toggleChain = vi.fn();
    setHook({ config: {}, toggleChain });
    render(<SignalCorrelation />);
    mocks.chainListProps.onToggle('db-cascade', false);
    expect(toggleChain).toHaveBeenCalledWith('db-cascade', false);
  });

  it('saves a new or edited chain through upsertChain', () => {
    const upsertChain = vi.fn();
    setHook({ config: {}, upsertChain });
    render(<SignalCorrelation />);
    mocks.chainDesignerProps.onSave({ name: 'new-chain' });
    expect(upsertChain).toHaveBeenCalledWith({ name: 'new-chain' });
  });

  it('confirms and deletes a chain through the delete dialog', async () => {
    const deleteChain = vi.fn().mockResolvedValue(true);
    setHook({
      config: {},
      chains: { chains: [{ name: 'db-cascade', enabled: true }], classes: [] },
      deleteChain,
    });
    render(<SignalCorrelation />);
    act(() => {
      mocks.chainListProps.onDelete('db-cascade');
    });
    expect(screen.getByText('Delete custom chain "db-cascade"?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    await waitFor(() => expect(deleteChain).toHaveBeenCalledWith('db-cascade'));
    await waitFor(() =>
      expect(screen.queryByText('Delete custom chain "db-cascade"?')).not.toBeInTheDocument()
    );
  });

  it('closes the delete dialog on cancel without deleting', () => {
    const deleteChain = vi.fn();
    setHook({ config: {}, deleteChain });
    render(<SignalCorrelation />);
    act(() => {
      mocks.chainListProps.onDelete('db-cascade');
    });
    expect(screen.getByText('Delete custom chain "db-cascade"?')).toBeInTheDocument();

    fireEvent.click(screen.getByText('buttons.cancel'));
    expect(screen.queryByText('Delete custom chain "db-cascade"?')).not.toBeInTheDocument();
    expect(deleteChain).not.toHaveBeenCalled();
  });
});
