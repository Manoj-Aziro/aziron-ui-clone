import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FlowExecutionSidebar } from '../FlowExecutionSidebar';

describe('FlowExecutionSidebar', () => {
  const baseProps = {
    isOpen: true,
    executedNodes: [],
    currentExecutingNode: null,
    isDebugMode: false,
  };

  it('returns null when isOpen is false', () => {
    const { container } = render(<FlowExecutionSidebar {...baseProps} isOpen={false} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders sidebar when isOpen is true', () => {
    render(<FlowExecutionSidebar {...baseProps} />);
    expect(screen.getByText('Run activity')).toBeInTheDocument();
  });

  it('shows "Execution Trace" label by default', () => {
    render(<FlowExecutionSidebar {...baseProps} />);
    expect(screen.getByText('Execution Trace')).toBeInTheDocument();
  });

  it('shows "Debug Trace" label when isDebugMode is true', () => {
    render(<FlowExecutionSidebar {...baseProps} isDebugMode />);
    expect(screen.getByText('Debug Trace')).toBeInTheDocument();
  });

  // ── Executed nodes ─────────────────────────────────────────────────────────

  it('renders executed nodes with label and status', () => {
    const nodes = [
      { id: 'n1', data: { label: 'Node A', description: 'Desc A', status: 'Completed' } },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('Node A')).toBeInTheDocument();
    expect(screen.getByText('Desc A')).toBeInTheDocument();
    expect(screen.getByText('Status: Completed')).toBeInTheDocument();
  });

  it('shows "Executed Node N" labels in non-debug mode', () => {
    const nodes = [
      { id: 'n1', data: { label: 'A' } },
      { id: 'n2', data: { label: 'B' } },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('Executed Node 1')).toBeInTheDocument();
    expect(screen.getByText('Executed Node 2')).toBeInTheDocument();
  });

  it('shows "Debugged Node N" labels in debug mode', () => {
    const nodes = [{ id: 'n1', data: { label: 'A' } }];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} isDebugMode />);
    expect(screen.getByText('Debugged Node 1')).toBeInTheDocument();
  });

  it('defaults label to "Untitled" when data.label is missing', () => {
    const nodes = [{ id: 'n1', data: {} }];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('Untitled')).toBeInTheDocument();
  });

  it('defaults status to "Completed" when data.status is missing', () => {
    const nodes = [{ id: 'n1', data: {} }];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('Status: Completed')).toBeInTheDocument();
  });

  // ── Inputs ─────────────────────────────────────────────────────────────────

  it('renders inputs section with values', () => {
    const nodes = [
      {
        id: 'n1',
        data: {
          label: 'N',
          inputs: { age: { value: 25 } },
        },
      },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('Inputs:')).toBeInTheDocument();
    expect(screen.getByText('age:')).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();
  });

  it('shows source node label when input.source is "node"', () => {
    const nodes = [
      {
        id: 'n1',
        data: {
          label: 'N',
          inputs: { x: { value: 1, source: 'node', sourceNode: 'NodeA' } },
        },
      },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('(from NodeA)')).toBeInTheDocument();
  });

  it('renders input when source is "node" even if value is empty', () => {
    const nodes = [
      {
        id: 'n1',
        data: { label: 'N', inputs: { x: { value: '', source: 'node', sourceNode: 'A' } } },
      },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('x:')).toBeInTheDocument();
  });

  it('renders input when required is true even if value is empty', () => {
    const nodes = [
      {
        id: 'n1',
        data: { label: 'N', inputs: { y: { value: '', required: true } } },
      },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('y:')).toBeInTheDocument();
  });

  it('does not render input when value is empty and not required and source is not "node"', () => {
    const nodes = [
      {
        id: 'n1',
        data: { label: 'N', inputs: { hidden: { value: '' } } },
      },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.queryByText('hidden:')).not.toBeInTheDocument();
  });

  it('formatNodeValue shows "null" for null/undefined values', () => {
    const nodes = [
      {
        id: 'n1',
        data: { label: 'N', inputs: { x: { value: null, required: true } } },
      },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('null')).toBeInTheDocument();
  });

  // ── Formula ────────────────────────────────────────────────────────────────

  it('renders formula section when config.formula is set', () => {
    const nodes = [
      {
        id: 'n1',
        data: { label: 'N', config: { formula: 'x + y' } },
      },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('Formula:')).toBeInTheDocument();
    expect(screen.getByText('x + y')).toBeInTheDocument();
  });

  it('does not render formula section when config.formula is falsy', () => {
    const nodes = [{ id: 'n1', data: { label: 'N', config: {} } }];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.queryByText('Formula:')).not.toBeInTheDocument();
  });

  // ── Outputs ────────────────────────────────────────────────────────────────

  it('renders outputs section with values', () => {
    const nodes = [
      {
        id: 'n1',
        data: { label: 'N', outputs: { result: { value: 42 } } },
      },
    ];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.getByText('Outputs:')).toBeInTheDocument();
    expect(screen.getByText('result:')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('does not render outputs section when outputs is empty object', () => {
    const nodes = [{ id: 'n1', data: { label: 'N', outputs: {} } }];
    render(<FlowExecutionSidebar {...baseProps} executedNodes={nodes} />);
    expect(screen.queryByText('Outputs:')).not.toBeInTheDocument();
  });

  // ── Currently executing node ───────────────────────────────────────────────

  it('shows currently executing node when it differs from last executed', () => {
    const executing = { id: 'n2', data: { label: 'Running Node', description: 'Working...' } };
    const nodes = [{ id: 'n1', data: { label: 'Done' } }];
    render(
      <FlowExecutionSidebar
        {...baseProps}
        executedNodes={nodes}
        currentExecutingNode={executing}
      />
    );
    expect(screen.getByText('Currently Executing')).toBeInTheDocument();
    expect(screen.getByText('Running Node')).toBeInTheDocument();
    expect(screen.getByText('Status: Executing')).toBeInTheDocument();
  });

  it('shows "Debugging Node" label for executing node in debug mode', () => {
    const executing = { id: 'n2', data: { label: 'X' } };
    render(
      <FlowExecutionSidebar
        {...baseProps}
        executedNodes={[]}
        currentExecutingNode={executing}
        isDebugMode
      />
    );
    expect(screen.getByText('Debugging Node')).toBeInTheDocument();
  });

  it('does not show currently executing node when it is the same as last executed', () => {
    const executing = { id: 'n1', data: { label: 'Same' } };
    const nodes = [{ id: 'n1', data: { label: 'Same' } }];
    render(
      <FlowExecutionSidebar
        {...baseProps}
        executedNodes={nodes}
        currentExecutingNode={executing}
      />
    );
    expect(screen.queryByText('Currently Executing')).not.toBeInTheDocument();
  });

  it('does not show currently executing node when executedNodes is empty but currentExecutingNode is null', () => {
    render(<FlowExecutionSidebar {...baseProps} executedNodes={[]} currentExecutingNode={null} />);
    expect(screen.queryByText('Currently Executing')).not.toBeInTheDocument();
  });

  it('shows currently executing node defaults: "Untitled" and "Executing"', () => {
    const executing = { id: 'n2', data: {} };
    render(
      <FlowExecutionSidebar {...baseProps} executedNodes={[]} currentExecutingNode={executing} />
    );
    expect(screen.getByText('Status: Executing')).toBeInTheDocument();
  });

  // ── sidebarRef ─────────────────────────────────────────────────────────────

  it('attaches sidebarRef to the aside element', () => {
    const ref = { current: null };
    render(<FlowExecutionSidebar {...baseProps} sidebarRef={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLElement);
    expect(ref.current.tagName).toBe('ASIDE');
  });
});
