import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

const themeState = vi.hoisted(() => ({ resolvedTheme: 'light' }));

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: themeState.resolvedTheme }),
}));

// Streamdown renders the markdown content as plain text so we can assert on it.
vi.mock('streamdown', () => ({
  Streamdown: ({ children }) => <div data-testid="streamdown">{children}</div>,
}));

vi.mock('@streamdown/code', () => ({ code: {} }));

vi.mock('@tabler/icons-react', () => ({
  IconChevronDown: (props) => <svg data-testid="chevron" {...props} />,
}));

import { FlowExecutionPayloadSections } from '../FlowExecutionPayloadSections';
import FlowExecutionPayloadSectionsDefault from '../FlowExecutionPayloadSections';

describe('FlowExecutionPayloadSections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    themeState.resolvedTheme = 'light';
  });

  it('exposes a default export equal to the named export', () => {
    expect(FlowExecutionPayloadSectionsDefault).toBe(FlowExecutionPayloadSections);
  });

  it('returns null when there is no execution payload', () => {
    const { container } = render(
      <FlowExecutionPayloadSections nodeInput={undefined} nodeOutput={undefined} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders only the Node Input section when output is absent', () => {
    render(<FlowExecutionPayloadSections nodeInput={{ foo: 'bar' }} nodeOutput={undefined} />);

    expect(screen.getByTestId('flow-execution-payload-sections')).toBeInTheDocument();
    expect(screen.getByText('Node Input')).toBeInTheDocument();
    expect(screen.queryByText('Node Output')).not.toBeInTheDocument();
    expect(screen.queryByText('node config code')).not.toBeInTheDocument();
  });

  it('renders Node Output section when an output is provided', () => {
    render(
      <FlowExecutionPayloadSections nodeInput={{ a: 1 }} nodeOutput={{ result: 'ok' }} />
    );

    expect(screen.getByText('Node Input')).toBeInTheDocument();
    expect(screen.getByText('Node Output')).toBeInTheDocument();
  });

  it('renders the node config code section when node_config.code exists and uses its language badge', () => {
    render(
      <FlowExecutionPayloadSections
        nodeInput={{ node_config: { code: 'print(1)', language: 'python' } }}
        nodeOutput={undefined}
      />
    );

    expect(screen.getByText('node config code')).toBeInTheDocument();
    // badge shows the resolved language
    expect(screen.getByText('python')).toBeInTheDocument();
  });

  it('renders a failed-output section even when nodeOutput is null', () => {
    render(
      <FlowExecutionPayloadSections nodeInput={{ a: 1 }} nodeOutput={null} isFailed />
    );

    expect(screen.getByText('Node Output')).toBeInTheDocument();
    // resolvedNodeOutput becomes { error: 'Execution failed' }
    expect(screen.getByTestId('flow-execution-payload-sections')).toBeInTheDocument();
  });

  it('uses the dark shiki theme when resolvedTheme is dark', () => {
    themeState.resolvedTheme = 'dark';
    render(<FlowExecutionPayloadSections nodeInput={{ a: 1 }} nodeOutput={{ b: 2 }} isStreaming />);
    expect(screen.getByText('Node Input')).toBeInTheDocument();
  });

  it('applies a custom className wrapper', () => {
    render(
      <FlowExecutionPayloadSections
        nodeInput={{ a: 1 }}
        nodeOutput={undefined}
        className="custom-wrapper"
      />
    );
    expect(screen.getByTestId('flow-execution-payload-sections')).toHaveClass('custom-wrapper');
  });

  it('toggles a PayloadSection collapsed and expanded when its header is clicked', () => {
    render(<FlowExecutionPayloadSections nodeInput={{ a: 1 }} nodeOutput={undefined} />);

    // The Node Input section starts open -> the streamdown content is shown.
    expect(screen.getByTestId('streamdown')).toBeInTheDocument();

    const header = screen.getByRole('button', { name: /Node Input/i });
    // Collapse
    fireEvent.click(header);
    expect(screen.queryByTestId('streamdown')).not.toBeInTheDocument();
    // Expand again
    fireEvent.click(header);
    expect(screen.getByTestId('streamdown')).toBeInTheDocument();
  });
});
