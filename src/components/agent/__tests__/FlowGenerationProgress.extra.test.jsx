import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { FlowGenerationProgress } from '../FlowGenerationProgress';

vi.mock('@radix-ui/react-accordion', () => ({
  Root: ({ children }) => <div data-testid="accordion">{children}</div>,
  Item: ({ children }) => <div>{children}</div>,
  Header: ({ children }) => <div>{children}</div>,
  Trigger: ({ children }) => (
    <button type="button" data-testid="accordion-trigger">
      {children}
    </button>
  ),
  Content: ({ children }) => <div data-testid="accordion-content">{children}</div>,
}));

vi.mock('../ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

describe('FlowGenerationProgress - Extended Coverage', () => {
  it('renders header showing "Generating flow..." during active streaming', () => {
    const events = [{ event: { action: 'request_validated', details: {} } }];
    render(<FlowGenerationProgress events={events} isStreaming={true} />);

    expect(screen.getByText('Generating flow...')).toBeInTheDocument();
  });

  it('displays "Flow generated" in header on successful completion', () => {
    const events = [
      { event: { action: 'request_validated', details: {} } },
      {
        status: { flow_status: 'completed' },
        event: { action: 'create_flow_completed', details: { flow_id: '123' } },
      },
    ];
    render(<FlowGenerationProgress events={events} />);

    // The header should say "Flow generated" when flow is completed
    expect(screen.getByText('Flow generated')).toBeInTheDocument();
  });

  it('displays "Flow generation failed" in header on error', () => {
    const events = [{ event: { type: 'error', error: { code: 'FLOW_GENERATION_FAILED' } } }];
    render(<FlowGenerationProgress events={events} />);

    expect(screen.getAllByText('Flow generation failed').length).toBeGreaterThan(0);
  });

  it('renders all milestone actions with correct labels', () => {
    const milestones = [
      'request_validated',
      'prompt_rewrite_completed',
      'candidate_nodes_selected',
      'builder_attempt_started',
      'builder_output_nodes_summarized',
      'flow_validated',
      'flow_normalized',
      'create_flow_completed',
    ];

    const events = milestones.map((action) => ({
      event: { action, details: {} },
    }));

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('Validating request')).toBeInTheDocument();
    expect(screen.getByText('Prompt rewrite complete')).toBeInTheDocument();
    expect(screen.getByText('Selecting node types')).toBeInTheDocument();
  });

  it('includes node type details in candidate_nodes_selected step', () => {
    const events = [
      {
        event: {
          action: 'candidate_nodes_selected',
          details: { types: ['API', 'Database', 'Transform'] },
        },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('API, Database, Transform')).toBeInTheDocument();
  });

  it('includes node count and names in builder_output_nodes_summarized step', () => {
    const events = [
      {
        event: {
          action: 'builder_output_nodes_summarized',
          details: {
            count: 3,
            nodes: [{ name: 'GetData' }, { name: 'ProcessData' }, { name: 'SaveData' }],
          },
        },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('3 nodes: GetData, ProcessData, SaveData')).toBeInTheDocument();
  });

  it('includes node count for flow_normalized step', () => {
    const events = [{ event: { action: 'flow_normalized', details: { nodes: 15 } } }];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('15 nodes')).toBeInTheDocument();
  });

  it('shows create_flow_completed with flow name', () => {
    const events = [
      {
        event: {
          action: 'create_flow_completed',
          details: { flow_id: 'flow-123', name: 'User Onboarding' },
          type: 'done',
        },
        status: { flow_status: 'completed' },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getAllByText('User Onboarding').length).toBeGreaterThan(0);
  });

  it('calls onExecute callback when Execute button is clicked', () => {
    const onExecute = vi.fn();
    const events = [
      {
        event: {
          action: 'create_flow_completed',
          details: { flow_id: 'flow-1', name: 'TestFlow' },
          type: 'done',
        },
        status: { flow_status: 'completed' },
      },
    ];

    render(<FlowGenerationProgress events={events} onExecute={onExecute} />);

    fireEvent.click(screen.getByRole('button', { name: /Execute/i }));
    expect(onExecute).toHaveBeenCalledTimes(1);
  });

  it('does not render Execute button when onExecute is not provided', () => {
    const events = [
      {
        event: {
          action: 'create_flow_completed',
          details: { flow_id: 'flow-1' },
          type: 'done',
        },
        status: { flow_status: 'completed' },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.queryByRole('button', { name: /Execute/i })).not.toBeInTheDocument();
  });

  it('renders "Rendered on canvas" subtitle for completed flows', () => {
    const events = [
      {
        event: {
          action: 'create_flow_completed',
          details: { flow_id: 'flow-1', name: 'MyFlow' },
          type: 'done',
        },
        status: { flow_status: 'completed' },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('Rendered on canvas')).toBeInTheDocument();
  });

  it('handles mixed event types with only milestone actions extracted', () => {
    const events = [
      { event: { type: 'progress', message: 'Processing' } },
      { event: { action: 'request_validated', details: {} } },
      { event: { type: 'info', data: 'some info' } },
      { event: { action: 'prompt_rewrite_completed', details: {} } },
      { event: { type: 'debug' } },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('Validating request')).toBeInTheDocument();
    expect(screen.getByText('Prompt rewrite complete')).toBeInTheDocument();
    expect(screen.queryByText('Processing')).not.toBeInTheDocument();
  });

  it('recovers from malformed event structure gracefully', () => {
    const events = [
      { event: { action: 'request_validated' } }, // missing details
      { event: null },
      undefined,
      { event: { action: 'candidate_nodes_selected', details: null } },
      { event: { action: 'unknown_action', details: {} } },
    ];

    render(<FlowGenerationProgress events={events} />);

    // Should render without crashing
    expect(screen.getByText('Validating request')).toBeInTheDocument();
  });

  it('detects failure and shows error indicators', () => {
    const events = [
      {
        event: { action: 'builder_attempt_started', details: {} },
        status: { flow_status: 'failed' },
        message: { content: 'Build failed' },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    // With failed status, should show error header
    const failedHeaders = screen.getAllByText('Flow generation failed');
    expect(failedHeaders.length).toBeGreaterThan(0);
  });

  it('processes FLOW_CREATION_ESCALATED error mapping', () => {
    const events = [
      {
        event: {
          type: 'error',
          error: { code: 'FLOW_CREATION_ESCALATED', message: 'escalation required' },
        },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('Flow creation failed')).toBeInTheDocument();
    expect(
      screen.getByText('Flow creation could not be completed after multiple internal attempts.')
    ).toBeInTheDocument();
  });

  it('processes FLOW_GENERATION_FAILED error mapping', () => {
    const events = [
      {
        event: {
          type: 'error',
          error: { code: 'FLOW_GENERATION_FAILED', message: 'generation error' },
        },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    const failedHeaders = screen.getAllByText('Flow generation failed');
    expect(failedHeaders.length).toBeGreaterThan(0);
    expect(
      screen.getByText('The workflow draft could not be generated successfully.')
    ).toBeInTheDocument();
  });

  it('shows retryable error hint when error.retryable is true', () => {
    const events = [
      {
        event: {
          type: 'error',
          error: {
            message: 'temporary failure',
            retryable: true,
          },
        },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('Please try again.')).toBeInTheDocument();
  });

  it('uses message.metadata fallback for error code extraction', () => {
    const events = [
      {
        event: { type: 'progress' },
        message: { metadata: { error_code: 'PROMPT_INJECTION_DETECTED' }, content: 'Injection' },
        status: { flow_status: 'failed' },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('Prompt rejected')).toBeInTheDocument();
  });
});
