import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { FlowGenerationProgress } from '../FlowGenerationProgress';

vi.mock('@radix-ui/react-accordion', () => ({
  Root: ({ children }) => <div>{children}</div>,
  Item: ({ children }) => <div>{children}</div>,
  Header: ({ children }) => <div>{children}</div>,
  Trigger: ({ children }) => <button type="button">{children}</button>,
  Content: ({ children }) => <div>{children}</div>,
}));

vi.mock('../ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

describe('FlowGenerationProgress', () => {
  it('returns null when there are no events', () => {
    const { container } = render(<FlowGenerationProgress events={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows streaming placeholder when events exist but no milestones', () => {
    render(<FlowGenerationProgress events={[{ event: { type: 'progress' } }]} isStreaming />);
    expect(screen.getByText('Generating flow...')).toBeInTheDocument();
    expect(screen.getByText('Starting flow generation...')).toBeInTheDocument();
  });

  it('renders completed flow state and executes on button click', () => {
    const onExecute = vi.fn();
    const events = [
      { event: { action: 'candidate_nodes_selected', details: { types: ['llm', 'db'] } } },
      {
        event: {
          action: 'builder_output_nodes_summarized',
          details: { count: 2, nodes: [{ name: 'A' }, { name: 'B' }] },
        },
      },
      { event: { action: 'flow_normalized', details: { nodes: 7 } } },
      {
        event: {
          action: 'create_flow_completed',
          details: { name: 'My Flow', flow_id: 'flow-1' },
          type: 'done',
        },
        status: { flow_status: 'completed' },
      },
    ];

    render(<FlowGenerationProgress events={events} onExecute={onExecute} />);

    expect(screen.getByText('Flow generated')).toBeInTheDocument();
    expect(screen.getByText('llm, db')).toBeInTheDocument();
    expect(screen.getByText('2 nodes: A, B')).toBeInTheDocument();
    expect(screen.getByText('7 nodes')).toBeInTheDocument();
    expect(screen.getAllByText('My Flow').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /execute/i }));
    expect(onExecute).toHaveBeenCalledTimes(1);
  });

  it('renders mapped error details for known error code', () => {
    const events = [
      {
        event: {
          type: 'error',
          error: {
            code: 'PROMPT_INJECTION_DETECTED',
            message: 'bad prompt',
            retryable: false,
          },
        },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getByText('Flow generation failed')).toBeInTheDocument();
    expect(screen.getByText('Prompt rejected')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Your prompt was flagged as a prompt injection attempt. Please rephrase it and try again.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('Rephrase the prompt and retry.')).toBeInTheDocument();
  });

  it('uses fallback error messaging and retry hint for retryable unknown errors', () => {
    const events = [
      {
        event: {
          type: 'error',
          error: { message: 'Unexpected provider error', retryable: true },
        },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getAllByText('Flow generation failed').length).toBeGreaterThan(0);
    expect(screen.getByText('Unexpected provider error')).toBeInTheDocument();
    expect(screen.getByText('Please try again.')).toBeInTheDocument();
  });

  it('uses failed status fallback with message content when event type is not explicit error', () => {
    const events = [
      {
        event: { action: 'request_validated' },
        status: { flow_status: 'failed' },
        message: { content: 'Server rejected workflow creation' },
      },
    ];

    render(<FlowGenerationProgress events={events} />);

    expect(screen.getAllByText('Flow generation failed').length).toBeGreaterThan(0);
    expect(screen.getByText('Server rejected workflow creation')).toBeInTheDocument();
  });

  it('shows spinner icon for last in-progress step while streaming', () => {
    const events = [{ event: { action: 'request_validated', details: {} } }];
    const { container } = render(<FlowGenerationProgress events={events} isStreaming />);

    expect(screen.getByText('Validating request')).toBeInTheDocument();
    expect(container.querySelector('img.h-4.w-4')).toBeInTheDocument();
  });

  it('shows pending circle icon for last step when not done and not streaming', () => {
    const events = [{ event: { action: 'request_validated', details: {} } }];
    const { container } = render(<FlowGenerationProgress events={events} isStreaming={false} />);

    expect(screen.getByText('Validating request')).toBeInTheDocument();
    expect(container.querySelector('.lucide-circle')).toBeInTheDocument();
  });
});
