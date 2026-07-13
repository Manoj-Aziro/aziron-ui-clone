import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FlowNotificationCard from '../FlowNotificationCard';

// -- Mocks --------------------------------------------------------------------

const themeState = { resolvedTheme: 'light' };
vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: themeState.resolvedTheme }),
}));

vi.mock('streamdown', () => ({
  Streamdown: ({ children }) => <div data-testid="streamdown">{children}</div>,
}));

vi.mock('@streamdown/code', () => ({
  code: {},
}));

vi.mock('lucide-react', () => ({
  Bell: () => <span data-testid="icon-bell" />,
  CheckCircle2: () => <span data-testid="icon-check" />,
  ChevronDown: () => <span data-testid="icon-chevron-down" />,
  ChevronUp: () => <span data-testid="icon-chevron-up" />,
  CornerDownRight: () => <span data-testid="icon-corner-down-right" />,
  ShieldAlert: () => <span data-testid="icon-shield" />,
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

// -- Helpers ------------------------------------------------------------------

const makeMsg = (eventType, data = 'Hello world', nodeName = 'Node A') => ({
  data,
  metadata: { eventType, nodeName },
});

// -----------------------------------------------------------------------------

describe('FlowNotificationCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // -- execution_resumed (early-return path) ------------------------------------

  it('renders inline pill for execution_resumed', () => {
    render(<FlowNotificationCard message={makeMsg('execution_resumed', 'Resuming now')} />);
    expect(screen.getByText('Resuming now')).toBeInTheDocument();
    expect(screen.getByTestId('icon-corner-down-right')).toBeInTheDocument();
  });

  it('falls back to "Resuming: <nodeName>" when data is empty for execution_resumed', () => {
    render(<FlowNotificationCard message={makeMsg('execution_resumed', '', 'My Node')} />);
    expect(screen.getByText('Resuming: My Node')).toBeInTheDocument();
  });

  it('does not render a card container for execution_resumed', () => {
    const { container } = render(<FlowNotificationCard message={makeMsg('execution_resumed')} />);
    expect(container.querySelector('.rounded-xl')).toBeNull();
  });

  // -- Hook-order safety: re-render between shapes ----------------------------
  // These tests will FAIL (throw) if useState is called after the early return,
  // because React enforces the same hook call order across renders.

  it('survives re-render from execution_resumed to flow_completed without hook error', () => {
    const { rerender } = render(<FlowNotificationCard message={makeMsg('execution_resumed')} />);
    expect(() =>
      rerender(<FlowNotificationCard message={makeMsg('flow_completed', 'Done')} />)
    ).not.toThrow();
    expect(screen.getByText('Node A')).toBeInTheDocument();
  });

  it('survives re-render from flow_completed to execution_resumed without hook error', () => {
    const { rerender } = render(
      <FlowNotificationCard message={makeMsg('flow_completed', 'Done')} />
    );
    expect(() =>
      rerender(<FlowNotificationCard message={makeMsg('execution_resumed', 'Resuming')} />)
    ).not.toThrow();
    expect(screen.getByText('Resuming')).toBeInTheDocument();
  });

  it('survives re-render from notification to execution_resumed without hook error', () => {
    const { rerender } = render(
      <FlowNotificationCard message={makeMsg('notification', 'Some message')} />
    );
    expect(() =>
      rerender(<FlowNotificationCard message={makeMsg('execution_resumed', 'Resuming')} />)
    ).not.toThrow();
  });

  // -- Normal card rendering ----------------------------------------------------

  it('renders nodeName in header', () => {
    render(<FlowNotificationCard message={makeMsg('flow_completed', 'Done', 'My Node')} />);
    expect(screen.getByText('My Node')).toBeInTheDocument();
  });

  it('does not render nodeName when missing', () => {
    render(<FlowNotificationCard message={makeMsg('flow_completed', 'Done', '')} />);
    expect(screen.queryByText('Node A')).not.toBeInTheDocument();
  });

  it('renders text content', () => {
    render(<FlowNotificationCard message={makeMsg('notification', 'Hello world')} />);
    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });

  // -- getEventConfig icon mapping ----------------------------------------------

  it('renders bell icon for notification event type', () => {
    render(<FlowNotificationCard message={makeMsg('notification')} />);
    expect(screen.getByTestId('icon-bell')).toBeInTheDocument();
  });

  it('renders check icon for flow_completed event type', () => {
    render(<FlowNotificationCard message={makeMsg('flow_completed')} />);
    expect(screen.getByTestId('icon-check')).toBeInTheDocument();
  });

  it('renders shield icon for approval_requested event type', () => {
    render(<FlowNotificationCard message={makeMsg('approval_requested')} />);
    expect(screen.getByTestId('icon-shield')).toBeInTheDocument();
  });

  it('renders bell icon for unknown event type (default case)', () => {
    render(<FlowNotificationCard message={makeMsg('some_unknown_type')} />);
    expect(screen.getByTestId('icon-bell')).toBeInTheDocument();
  });

  // -- JSON expand/collapse ----------------------------------------------------

  it('shows "Show details" button when content contains valid JSON', () => {
    const data = 'Result: {"key":"value"}';
    render(<FlowNotificationCard message={makeMsg('notification', data)} />);
    expect(screen.getByText('Show details')).toBeInTheDocument();
  });

  it('expands JSON section when "Show details" is clicked', () => {
    const data = 'Result: {"key":"value"}';
    render(<FlowNotificationCard message={makeMsg('notification', data)} />);
    fireEvent.click(screen.getByText('Show details'));
    expect(screen.getByText('Hide details')).toBeInTheDocument();
    expect(screen.getByTestId('streamdown')).toBeInTheDocument();
  });

  it('collapses JSON section when "Hide details" is clicked', () => {
    const data = 'Result: {"key":"value"}';
    render(<FlowNotificationCard message={makeMsg('notification', data)} />);
    fireEvent.click(screen.getByText('Show details'));
    fireEvent.click(screen.getByText('Hide details'));
    expect(screen.getByText('Show details')).toBeInTheDocument();
    expect(screen.queryByTestId('streamdown')).not.toBeInTheDocument();
  });

  it('does not show "Show details" button when content has no JSON', () => {
    render(<FlowNotificationCard message={makeMsg('notification', 'Plain text only')} />);
    expect(screen.queryByText('Show details')).not.toBeInTheDocument();
  });

  // -- Malformed JSON fallback -------------------------------------------------

  it('shows raw JSON text when JSON is malformed (unparseable)', () => {
    // splitContentAtJson only returns a jsonPart when JSON.parse succeeds,
    // so a string starting with { but invalid will NOT produce a jsonPart.
    // This test ensures plain text is still rendered.
    render(<FlowNotificationCard message={makeMsg('notification', '{invalid json')} />);
    expect(screen.getByText('{invalid json')).toBeInTheDocument();
    expect(screen.queryByText('Show details')).not.toBeInTheDocument();
  });

  // -- Null / missing message --------------------------------------------------

  it('renders without crashing when message is undefined', () => {
    expect(() => render(<FlowNotificationCard />)).not.toThrow();
  });

  it('renders without crashing when message.data is null', () => {
    expect(() =>
      render(
        <FlowNotificationCard message={{ data: null, metadata: { eventType: 'notification' } }} />
      )
    ).not.toThrow();
  });

  // -- getEventConfig payment_* branches ---------------------------------------

  it('renders bell icon for payment_triage_started event type', () => {
    render(<FlowNotificationCard message={makeMsg('payment_triage_started')} />);
    expect(screen.getByTestId('icon-bell')).toBeInTheDocument();
  });

  it('renders bell icon for payment_l1_guidance event type', () => {
    render(<FlowNotificationCard message={makeMsg('payment_l1_guidance')} />);
    expect(screen.getByTestId('icon-bell')).toBeInTheDocument();
  });

  it('renders bell icon for payment_l2_escalation event type', () => {
    render(<FlowNotificationCard message={makeMsg('payment_l2_escalation')} />);
    expect(screen.getByTestId('icon-bell')).toBeInTheDocument();
  });

  // -- renderContent list + blank-line handling --------------------------------

  it('renders list items from "- " prefixed lines', () => {
    const data = 'Heading line\n- item one\n- item two';
    render(<FlowNotificationCard message={makeMsg('notification', data)} />);
    expect(screen.getByText('Heading line')).toBeInTheDocument();
    expect(screen.getByText('item one')).toBeInTheDocument();
    expect(screen.getByText('item two')).toBeInTheDocument();
  });

  it('renders blank-line spacers between paragraphs', () => {
    const data = 'First para\n\nSecond para';
    const { container } = render(
      <FlowNotificationCard message={makeMsg('notification', data)} />
    );
    expect(screen.getByText('First para')).toBeInTheDocument();
    expect(screen.getByText('Second para')).toBeInTheDocument();
    // the blank line in between produces a spacer div with class h-1
    expect(container.querySelector('.h-1')).toBeTruthy();
  });

  // -- dark theme branch (shikiTheme dracula) ----------------------------------

  it('uses dark shiki theme when resolvedTheme is dark', () => {
    themeState.resolvedTheme = 'dark';
    const data = 'Result: {"key":"value"}';
    render(<FlowNotificationCard message={makeMsg('notification', data)} />);
    fireEvent.click(screen.getByText('Show details'));
    expect(screen.getByTestId('streamdown')).toBeInTheDocument();
    themeState.resolvedTheme = 'light';
  });

  it('handles undefined resolvedTheme without crashing', () => {
    themeState.resolvedTheme = undefined;
    expect(() =>
      render(<FlowNotificationCard message={makeMsg('notification', 'plain')} />)
    ).not.toThrow();
    themeState.resolvedTheme = 'light';
  });
});
