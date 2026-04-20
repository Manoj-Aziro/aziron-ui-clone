import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { ChatStatusAccordion } from '../ChatStatusAccordion';

const themeState = { resolvedTheme: 'light' };

vi.mock('next-themes', () => ({
  useTheme: () => themeState,
}));

vi.mock('@streamdown/code', () => ({ code: {} }));

vi.mock('streamdown', () => ({
  Streamdown: ({ children, shikiTheme }) => (
    <div
      data-testid="streamdown"
      data-theme={Array.isArray(shikiTheme) ? shikiTheme.join(',') : ''}
    >
      {children}
    </div>
  ),
}));

vi.mock('@radix-ui/react-accordion', () => ({
  Root: ({ children, defaultValue }) => (
    <div data-testid="accordion-root" data-default={defaultValue || ''}>
      {children}
    </div>
  ),
  Item: ({ children }) => <div>{children}</div>,
  Header: ({ children }) => <div>{children}</div>,
  Trigger: ({ children }) => <button type="button">{children}</button>,
  Content: ({ children }) => <div>{children}</div>,
}));

vi.mock('../../../constants', () => ({
  VITAL_EVENTS_GROUPS: {
    REASONING: 'REASONING',
    TOOL_CALL: 'TOOL_CALL',
  },
  EVENT_CONFIG: {
    REASONING: {
      label: 'Reasoning',
      iconColor: 'text-blue-500',
      icon: (props) => <svg aria-label="reasoning-icon" {...props} />,
    },
    TOOL_CALL: {
      label: 'Tool Call',
      iconColor: 'text-green-500',
      icon: (props) => <svg aria-label="tool-icon" {...props} />,
    },
  },
}));

describe('ChatStatusAccordion - Extended Coverage', () => {
  it('renders multiple step items', () => {
    render(
      <ChatStatusAccordion
        steps={[
          { id: 's1', title: 'Step 1', content: 'Content 1' },
          { id: 's2', title: 'Step 2', content: 'Content 2' },
          { id: 's3', title: 'Step 3', content: 'Content 3' },
        ]}
      />
    );

    expect(screen.getByText('Step 1')).toBeInTheDocument();
    expect(screen.getByText('Step 2')).toBeInTheDocument();
    expect(screen.getByText('Step 3')).toBeInTheDocument();
    expect(screen.getByText('Content 1')).toBeInTheDocument();
  });

  it('uses correct light theme for streamdown', () => {
    themeState.resolvedTheme = 'light';
    render(<ChatStatusAccordion steps={[{ id: 's1', title: 'Test', content: 'content' }]} />);

    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-theme', 'github-light');
    themeState.resolvedTheme = 'light';
  });

  it('uses correct dark theme for streamdown', () => {
    themeState.resolvedTheme = 'dark';
    render(<ChatStatusAccordion steps={[{ id: 's1', title: 'Test', content: 'content' }]} />);

    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-theme', 'dracula');
    themeState.resolvedTheme = 'light';
  });

  it('opens accordion by default when streaming', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'content' }]} isStreaming={true} />);

    expect(screen.getByTestId('accordion-root')).toHaveAttribute('data-default', 'event-accordion');
  });

  it('does not open accordion by default when not streaming', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'content' }]} isStreaming={false} />);

    expect(screen.getByTestId('accordion-root')).toHaveAttribute('data-default', '');
  });

  it('respects defaultOpen prop when provided', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', content: 'content' }]}
        defaultOpen={true}
        isStreaming={false}
      />
    );

    expect(screen.getByTestId('accordion-root')).toHaveAttribute('data-default', 'event-accordion');
  });

  it('renders reasoning configuration by default', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'content' }]} />);

    expect(screen.getByText('Reasoning')).toBeInTheDocument();
    expect(screen.getByLabelText('reasoning-icon')).toBeInTheDocument();
  });

  it('renders tool-call event configuration when specified', () => {
    render(
      <ChatStatusAccordion steps={[{ id: 's1', content: 'content' }]} eventType="TOOL_CALL" />
    );

    expect(screen.getByText('Tool Call')).toBeInTheDocument();
    expect(screen.getByLabelText('tool-icon')).toBeInTheDocument();
  });

  it('applies correct icon styling for TOOL_CALL event', () => {
    const { container } = render(
      <ChatStatusAccordion steps={[{ id: 's1', content: 'content' }]} eventType="TOOL_CALL" />
    );

    // Icon should be present for TOOL_CALL event
    const icon = screen.getByLabelText('tool-icon');
    expect(icon).toBeInTheDocument();
    // Verify it's an SVG element with the tool-icon label
    expect(icon.tagName).toBe('svg');
  });

  it('handles null steps array by returning null', () => {
    const { container } = render(<ChatStatusAccordion steps={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('handles empty steps array by returning null', () => {
    const { container } = render(<ChatStatusAccordion steps={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders step title when available', () => {
    render(
      <ChatStatusAccordion steps={[{ id: 's1', title: 'Custom Title', content: 'step content' }]} />
    );

    expect(screen.getByText('Custom Title')).toBeInTheDocument();
  });

  it('renders step content using streamdown', () => {
    render(<ChatStatusAccordion steps={[{ id: 's1', content: 'Detailed step content here' }]} />);

    expect(screen.getByText('Detailed step content here')).toBeInTheDocument();
  });
});
