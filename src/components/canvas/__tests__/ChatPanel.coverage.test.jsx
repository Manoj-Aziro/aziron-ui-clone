import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import ChatPanel from '@/components/canvas/ChatPanel';
import { GENERATION_STATUS } from '@/constants/canvas-constants';

// ModelSelector pulls in redux + Select machinery; we only care that ChatPanel
// mounts it, so stub it with a tiny identifiable element.
vi.mock('@/components/canvas/ModelSelector', () => ({
  default: () => <div data-testid="model-selector">ModelSelector</div>,
}));

// lucide-react icons -> simple stubs so we can assert presence by testid.
vi.mock('lucide-react', () => ({
  Sparkles: (props) => <svg data-testid="icon-sparkles" {...props} />,
  FileEdit: (props) => <svg data-testid="icon-fileedit" {...props} />,
  Send: (props) => <svg data-testid="icon-send" {...props} />,
  Loader2: (props) => <svg data-testid="icon-loader" {...props} />,
}));

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom doesn't implement scrollTo on elements; stub it so the effect runs cleanly.
  if (!HTMLElement.prototype.scrollTo) {
    HTMLElement.prototype.scrollTo = vi.fn();
  }
});

const baseProps = {
  messages: [],
  generationStatus: GENERATION_STATUS.IDLE,
  sending: false,
  onSend: vi.fn(),
};

describe('ChatPanel', () => {
  it('renders the header, ModelSelector and an empty message list', () => {
    render(<ChatPanel {...baseProps} />);
    expect(screen.getByRole('heading', { name: 'Chat' })).toBeInTheDocument();
    expect(
      screen.getByText('Describe changes and Canvas regenerates the dashboard.')
    ).toBeInTheDocument();
    expect(screen.getByTestId('model-selector')).toBeInTheDocument();
    // No "Generating…" indicator when idle and not sending.
    expect(screen.queryByText('Generating…')).not.toBeInTheDocument();
  });

  it('renders user and assistant bubbles with their content', () => {
    const messages = [
      { id: '1', role: 'user', content: 'Hello there' },
      { id: '2', role: 'assistant', content: 'Hi from Canvas' },
    ];
    render(<ChatPanel {...baseProps} messages={messages} />);
    expect(screen.getByText('Hello there')).toBeInTheDocument();
    expect(screen.getByText('Hi from Canvas')).toBeInTheDocument();
    // Assistant bubble shows the "Canvas" label + sparkles icon; user bubble does not.
    expect(screen.getByText('Canvas')).toBeInTheDocument();
    expect(screen.getByTestId('icon-sparkles')).toBeInTheDocument();
  });

  it('shows the generating indicator when generationStatus is GENERATING', () => {
    render(<ChatPanel {...baseProps} generationStatus={GENERATION_STATUS.GENERATING} />);
    expect(screen.getByText('Generating…')).toBeInTheDocument();
    expect(screen.getByTestId('icon-loader')).toBeInTheDocument();
  });

  it('shows the generating indicator when sending is true', () => {
    render(<ChatPanel {...baseProps} sending />);
    expect(screen.getByText('Generating…')).toBeInTheDocument();
  });

  it('disables the textarea and send button while busy', () => {
    render(<ChatPanel {...baseProps} sending />);
    const textarea = screen.getByPlaceholderText(/Add a pie chart/);
    expect(textarea).toBeDisabled();
    const sendBtn = screen.getByRole('button');
    expect(sendBtn).toBeDisabled();
  });

  it('keeps send disabled when input is empty/whitespace and enables it with text', () => {
    render(<ChatPanel {...baseProps} />);
    const sendBtn = screen.getByRole('button');
    expect(sendBtn).toBeDisabled();

    const textarea = screen.getByPlaceholderText(/Add a pie chart/);
    fireEvent.change(textarea, { target: { value: '   ' } });
    expect(sendBtn).toBeDisabled();

    fireEvent.change(textarea, { target: { value: 'Add a chart' } });
    expect(sendBtn).not.toBeDisabled();
  });

  it('calls onSend with trimmed text and clears the input on button click', () => {
    const onSend = vi.fn();
    render(<ChatPanel {...baseProps} onSend={onSend} />);
    const textarea = screen.getByPlaceholderText(/Add a pie chart/);
    fireEvent.change(textarea, { target: { value: '  Make it blue  ' } });
    fireEvent.click(screen.getByRole('button'));
    expect(onSend).toHaveBeenCalledWith('Make it blue');
    expect(textarea).toHaveValue('');
  });

  it('does not call onSend when submitting empty/whitespace text', () => {
    const onSend = vi.fn();
    render(<ChatPanel {...baseProps} onSend={onSend} />);
    const textarea = screen.getByPlaceholderText(/Add a pie chart/);
    fireEvent.change(textarea, { target: { value: '   ' } });
    // Button is disabled so submit() guard via !text also covered through Enter key.
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('submits on Enter (no shift) and prevents default newline', () => {
    const onSend = vi.fn();
    render(<ChatPanel {...baseProps} onSend={onSend} />);
    const textarea = screen.getByPlaceholderText(/Add a pie chart/);
    fireEvent.change(textarea, { target: { value: 'Send me' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(onSend).toHaveBeenCalledWith('Send me');
    expect(textarea).toHaveValue('');
  });

  it('does NOT submit on Shift+Enter (allows newline)', () => {
    const onSend = vi.fn();
    render(<ChatPanel {...baseProps} onSend={onSend} />);
    const textarea = screen.getByPlaceholderText(/Add a pie chart/);
    fireEvent.change(textarea, { target: { value: 'Line one' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('Line one');
  });

  it('does not submit on non-Enter keys', () => {
    const onSend = vi.fn();
    render(<ChatPanel {...baseProps} onSend={onSend} />);
    const textarea = screen.getByPlaceholderText(/Add a pie chart/);
    fireEvent.change(textarea, { target: { value: 'Typing' } });
    fireEvent.keyDown(textarea, { key: 'a', shiftKey: false });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('guards submit while busy (Enter does nothing when generating)', () => {
    const onSend = vi.fn();
    // generating => busy; textarea is disabled but the keyDown guard still runs.
    render(
      <ChatPanel
        {...baseProps}
        onSend={onSend}
        generationStatus={GENERATION_STATUS.GENERATING}
      />
    );
    const textarea = screen.getByPlaceholderText(/Add a pie chart/);
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe('ChatPanel Edits (assistant message edits)', () => {
  it('does not render an edits toggle when edits is missing/empty', () => {
    const messages = [{ id: '1', role: 'assistant', content: 'No edits here', edits: [] }];
    render(<ChatPanel {...baseProps} messages={messages} />);
    expect(screen.queryByText(/edit.* made/)).not.toBeInTheDocument();
  });

  it('renders a singular "1 edit made" toggle and expands to show the edit', () => {
    const messages = [
      {
        id: '1',
        role: 'assistant',
        content: 'Made a change',
        edits: [{ path: 'src/App.jsx', summary: 'added chart' }],
      },
    ];
    render(<ChatPanel {...baseProps} messages={messages} />);
    const toggle = screen.getByRole('button', { name: /1 edit made/ });
    expect(toggle).toBeInTheDocument();
    // Collapsed initially: edit path not shown.
    expect(screen.queryByText('src/App.jsx')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByText('src/App.jsx')).toBeInTheDocument();
    expect(screen.getByText('— added chart')).toBeInTheDocument();

    // Collapse again.
    fireEvent.click(toggle);
    expect(screen.queryByText('src/App.jsx')).not.toBeInTheDocument();
  });

  it('renders plural "edits made" and an edit without a summary', () => {
    const messages = [
      {
        id: '1',
        role: 'assistant',
        content: 'Multiple changes',
        edits: [{ path: 'a.js' }, { path: 'b.js', summary: 'tweaked' }],
      },
    ];
    render(<ChatPanel {...baseProps} messages={messages} />);
    const toggle = screen.getByRole('button', { name: /2 edits made/ });
    fireEvent.click(toggle);
    expect(screen.getByText('a.js')).toBeInTheDocument();
    expect(screen.getByText('b.js')).toBeInTheDocument();
    expect(screen.getByText('— tweaked')).toBeInTheDocument();
  });

  it('parses edits provided as a JSON string', () => {
    const messages = [
      {
        id: '1',
        role: 'assistant',
        content: 'String edits',
        edits: JSON.stringify([{ path: 'parsed.js', summary: 'from json' }]),
      },
    ];
    render(<ChatPanel {...baseProps} messages={messages} />);
    fireEvent.click(screen.getByRole('button', { name: /1 edit made/ }));
    expect(screen.getByText('parsed.js')).toBeInTheDocument();
    expect(screen.getByText('— from json')).toBeInTheDocument();
  });

  it('treats invalid JSON edits string as no edits', () => {
    const messages = [
      { id: '1', role: 'assistant', content: 'Bad edits', edits: 'not-valid-json{' },
    ];
    render(<ChatPanel {...baseProps} messages={messages} />);
    expect(screen.queryByText(/edit.* made/)).not.toBeInTheDocument();
  });

  it('does not render edits on user messages even if present', () => {
    const messages = [
      {
        id: '1',
        role: 'user',
        content: 'User with edits field',
        edits: [{ path: 'ignored.js' }],
      },
    ];
    render(<ChatPanel {...baseProps} messages={messages} />);
    expect(screen.queryByText(/edit.* made/)).not.toBeInTheDocument();
  });
});
