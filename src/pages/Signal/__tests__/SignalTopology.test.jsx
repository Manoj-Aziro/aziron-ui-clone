import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  useSignalTopology: vi.fn(),
  role: 'admin',
  topologyGraphProps: null,
  addEdgeFormProps: null,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/pages/Signal/hooks/useSignalTopology', () => ({
  useSignalTopology: () => mocks.useSignalTopology(),
}));

vi.mock('@/pages/Signal/SignalRuntimeContext', () => ({
  useSignalRuntime: () => ({ role: mocks.role }),
}));

// Both children have their own data/interaction surface (SVG graph rendering,
// controlled form state) — stub them and just capture what the page passes down.
vi.mock('@/components/signal/TopologyGraph', () => ({
  default: (props) => {
    mocks.topologyGraphProps = props;
    return <div data-testid="topology-graph" />;
  },
}));

vi.mock('@/components/signal/AddEdgeForm', () => ({
  default: (props) => {
    mocks.addEdgeFormProps = props;
    return <div data-testid="add-edge-form" />;
  },
}));

import SignalTopology from '../SignalTopology';

const TOPOLOGY = {
  environment: 'prod',
  nodes: [
    { name: 'orders-api', x: 10, y: 10, kind: 'service', health: 'root', incident_id: 'INC-1' },
    { name: 'orders-db', x: 200, y: 10, kind: 'database', health: 'healthy' },
  ],
  edges: [
    {
      service: 'orders-api',
      depends_on: 'orders-db',
      environment: 'prod',
      source: 'configured',
      observed: false,
      pinned: true,
      confidence: 1,
      impacted: false,
    },
  ],
  stats: { services: 2, edges: 1, topology_suppressions: 3 },
};

function setHook(overrides = {}) {
  mocks.useSignalTopology.mockReturnValue({
    topology: null,
    loading: false,
    error: null,
    addingEdge: false,
    lastUpdated: null,
    addEdge: vi.fn(),
    reload: vi.fn(),
    ...overrides,
  });
}

function renderPage() {
  return render(<SignalTopology />);
}

describe('SignalTopology', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role = 'admin';
    mocks.topologyGraphProps = null;
    mocks.addEdgeFormProps = null;
  });

  it('shows the topology skeleton while loading with no data yet', () => {
    setHook({ loading: true, topology: null });
    renderPage();
    expect(screen.getByLabelText('Loading topology')).toBeInTheDocument();
    expect(screen.queryByTestId('topology-graph')).not.toBeInTheDocument();
  });

  it('shows an error state with retry when loading fails with no topology yet', () => {
    const reload = vi.fn();
    setHook({ error: new Error('graph unavailable'), topology: null, reload });
    renderPage();
    expect(screen.getByText('graph unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic error message when the error has none', () => {
    setHook({ error: {}, topology: null });
    renderPage();
    expect(screen.getByText('Failed to load Signal topology')).toBeInTheDocument();
  });

  it('shows the empty-topology state and hides the stats footer when there are no nodes', () => {
    setHook({ topology: { nodes: [], edges: [], stats: {} } });
    renderPage();
    expect(screen.getByText('No services in the graph yet')).toBeInTheDocument();
    expect(screen.queryByTestId('topology-graph')).not.toBeInTheDocument();
    expect(screen.queryByText(/suppressions on open incidents/)).not.toBeInTheDocument();
  });

  it('renders the topology graph with nodes/edges and wires node clicks to navigation', () => {
    setHook({ topology: TOPOLOGY });
    renderPage();
    expect(screen.getByTestId('topology-graph')).toBeInTheDocument();
    expect(mocks.topologyGraphProps.nodes).toEqual(TOPOLOGY.nodes);
    expect(mocks.topologyGraphProps.edges).toEqual(TOPOLOGY.edges);
    mocks.topologyGraphProps.onNodeClick('INC-1');
    expect(mocks.navigate).toHaveBeenCalledWith('/signal/incidents/INC-1');
  });

  it('shows the topology environment name, or a fallback label when absent', () => {
    setHook({ topology: TOPOLOGY });
    renderPage();
    expect(screen.getByText('prod')).toBeInTheDocument();
  });

  it('falls back to the literal "topology" label when environment is absent', () => {
    setHook({ topology: { nodes: [], edges: [] } });
    renderPage();
    expect(screen.getByText('topology')).toBeInTheDocument();
  });

  it('shows the stats footer computed from topology.stats', () => {
    setHook({ topology: TOPOLOGY });
    renderPage();
    const statsFooter = screen.getByText(/suppressions on open incidents/).closest('div');
    expect(statsFooter.textContent).toContain('2');
    expect(statsFooter.textContent).toContain('services');
    expect(statsFooter.textContent).toContain('1');
    expect(statsFooter.textContent).toContain('edges');
    expect(statsFooter.textContent).toContain('3');
  });

  it('renders edge source, observed and pinned truth, confidence, and a clear provenance legend', () => {
    setHook({
      topology: {
        ...TOPOLOGY,
        edges: [
          ...TOPOLOGY.edges,
          {
            service: 'checkout',
            depends_on: 'orders-api',
            environment: 'prod',
            source: 'tempo',
            observed: true,
            pinned: false,
            confidence: 0.82,
          },
          {
            service: 'worker',
            depends_on: 'cache',
            environment: 'prod',
            source: 'kubernetes',
            observed: false,
            pinned: false,
            confidence: 0.63,
          },
        ],
      },
    });
    renderPage();

    expect(screen.getByLabelText('Topology provenance legend')).toHaveTextContent(
      'Observed = provider evidence'
    );
    expect(screen.getByText(/orders-api → orders-db/).closest('li')).toHaveTextContent(
      'source configured'
    );
    expect(screen.getByText(/checkout → orders-api/).closest('li')).toHaveTextContent(
      'observed yes'
    );
    expect(screen.getByText(/checkout → orders-api/).closest('li')).toHaveTextContent(
      'confidence 82%'
    );
    expect(screen.getByText(/worker → cache/).closest('li')).toHaveTextContent(
      'inferred · confidence 63%'
    );
  });

  it('renders the freshness cell only when the engine serializes it (G2)', () => {
    setHook({
      topology: {
        ...TOPOLOGY,
        edges: [
          {
            service: 'checkout',
            depends_on: 'orders-api',
            environment: 'prod',
            source: 'atlas',
            observed: true,
            pinned: false,
            confidence: 0.82,
            freshness: 0.43,
          },
          {
            service: 'worker',
            depends_on: 'cache',
            environment: 'prod',
            source: 'kubernetes',
            observed: true,
            pinned: false,
            confidence: 0.7,
            // no freshness field — engines predating G2
          },
        ],
      },
    });
    renderPage();
    expect(screen.getByText(/checkout → orders-api/).closest('li')).toHaveTextContent(
      'freshness 43%'
    );
    expect(screen.getByText(/worker → cache/).closest('li')).not.toHaveTextContent('freshness');
  });

  it('falls back to nodes/edges length and zero suppressions when stats fields are missing', () => {
    setHook({ topology: { nodes: TOPOLOGY.nodes, edges: TOPOLOGY.edges } });
    renderPage();
    const statsFooter = screen.getByText(/suppressions on open incidents/).closest('div');
    expect(statsFooter.textContent).toContain('2'); // nodes.length fallback
    expect(statsFooter.textContent).toContain('1'); // edges.length fallback
    expect(statsFooter.textContent).toContain('0'); // topology_suppressions fallback
  });

  it('wires the add-edge form to addEdge and the addingEdge busy flag', () => {
    const addEdge = vi.fn();
    setHook({ topology: TOPOLOGY, addEdge, addingEdge: true });
    renderPage();
    expect(mocks.addEdgeFormProps.onSubmit).toBe(addEdge);
    expect(mocks.addEdgeFormProps.submitting).toBe(true);
  });

  it('renders the add-edge form even when the graph is empty', () => {
    setHook({ topology: { nodes: [], edges: [] } });
    renderPage();
    expect(screen.getByTestId('add-edge-form')).toBeInTheDocument();
  });

  it('hides topology mutation controls from non-admin roles', () => {
    mocks.role = 'responder';
    setHook({ topology: TOPOLOGY });
    renderPage();
    expect(screen.queryByTestId('add-edge-form')).not.toBeInTheDocument();
  });

  it('calls reload when the Refresh button is clicked', () => {
    const reload = vi.fn();
    setHook({ topology: TOPOLOGY, reload });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('keeps showing the graph despite a poll error once topology had already loaded', () => {
    setHook({ topology: TOPOLOGY, error: new Error('poll blip') });
    renderPage();
    expect(screen.getByTestId('topology-graph')).toBeInTheDocument();
    expect(screen.queryByText('poll blip')).not.toBeInTheDocument();
  });
});
