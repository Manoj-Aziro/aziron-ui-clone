import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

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

describe('ChatStatusAccordion', () => {
  it('returns null for empty or missing steps', () => {
    const { container, rerender } = render(<ChatStatusAccordion steps={[]} />);
    expect(container.firstChild).toBeNull();

    rerender(<ChatStatusAccordion steps={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders reasoning label/title/content with light shiki theme', () => {
    render(
      <ChatStatusAccordion
        steps={[{ id: 's1', title: 'Step title', content: 'Step body' }]}
        defaultOpen={false}
      />
    );

    expect(screen.getByText('Reasoning')).toBeInTheDocument();
    expect(screen.getByText('Step title')).toBeInTheDocument();
    expect(screen.getByText('Step body')).toBeInTheDocument();
    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-theme', 'github-light');
    expect(screen.getByTestId('accordion-root')).toHaveAttribute('data-default', '');
  });

  it('uses tool-call config, dark theme, and opens when streaming', () => {
    themeState.resolvedTheme = 'dark';

    render(
      <ChatStatusAccordion
        steps={[{ content: 'Streaming content' }]}
        eventType="TOOL_CALL"
        isStreaming
      />
    );

    expect(screen.getByText('Tool Call')).toBeInTheDocument();
    expect(screen.getByLabelText('tool-icon')).toBeInTheDocument();
    expect(screen.getByTestId('streamdown')).toHaveAttribute('data-theme', 'dracula');
    expect(screen.getByTestId('accordion-root')).toHaveAttribute('data-default', 'event-accordion');

    themeState.resolvedTheme = 'light';
  });

  it('falls back to reasoning config for unknown event types', () => {
    render(<ChatStatusAccordion steps={[{ content: 'x' }]} eventType="UNKNOWN_EVENT" />);
    expect(screen.getByText('Reasoning')).toBeInTheDocument();
    expect(screen.getByLabelText('reasoning-icon')).toBeInTheDocument();
  });
});
