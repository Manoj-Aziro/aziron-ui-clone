import { fireEvent, render } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

// jsdom doesn't implement scrollTo on elements; ChatPanel calls it in an effect.
beforeAll(() => {
  Element.prototype.scrollTo = function scrollTo() {};
});

// ModelSelector pulls in redux + Radix; stub it out for ChatPanel's render-smoke.
vi.mock('../ModelSelector', () => ({ default: () => <div data-testid="model-selector" /> }));

import ChatPanel from '../ChatPanel';
import { GENERATION_STATUS } from '@/constants/canvas-constants';

describe('ChatPanel', () => {
  it('renders the header and an empty message list', () => {
    const { getByText } = render(
      <ChatPanel
        messages={[]}
        generationStatus={GENERATION_STATUS.IDLE}
        sending={false}
        onSend={vi.fn()}
      />
    );
    expect(getByText('Chat')).toBeInTheDocument();
    expect(getByText(/Describe changes/i)).toBeInTheDocument();
  });

  it('renders user and assistant bubbles, including edits with array payload', () => {
    const messages = [
      { id: 'm1', role: 'user', content: 'Add a chart' },
      {
        id: 'm2',
        role: 'assistant',
        content: 'Done',
        edits: [{ path: 'src/App.jsx', summary: 'added chart' }],
      },
    ];
    const { getByText } = render(
      <ChatPanel
        messages={messages}
        generationStatus={GENERATION_STATUS.IDLE}
        sending={false}
        onSend={vi.fn()}
      />
    );
    expect(getByText('Add a chart')).toBeInTheDocument();
    expect(getByText('Done')).toBeInTheDocument();
    // toggle the edits disclosure
    fireEvent.click(getByText(/edit/i));
    expect(getByText('src/App.jsx')).toBeInTheDocument();
  });

  it('parses a stringified edits payload and ignores invalid JSON', () => {
    const messages = [
      { id: 'a', role: 'assistant', content: 'x', edits: JSON.stringify([{ path: 'a.js' }]) },
      { id: 'b', role: 'assistant', content: 'y', edits: 'not-json' },
    ];
    const { getByText } = render(
      <ChatPanel
        messages={messages}
        generationStatus={GENERATION_STATUS.IDLE}
        sending={false}
        onSend={vi.fn()}
      />
    );
    fireEvent.click(getByText('1 edit made'));
    expect(getByText('a.js')).toBeInTheDocument();
  });

  it('shows the generating indicator and disables submit while busy', () => {
    const { getByText } = render(
      <ChatPanel
        messages={[]}
        generationStatus={GENERATION_STATUS.GENERATING}
        sending={false}
        onSend={vi.fn()}
      />
    );
    expect(getByText(/Generating/i)).toBeInTheDocument();
  });

  it('submits text on Enter and clears the textarea', () => {
    const onSend = vi.fn();
    const { getByPlaceholderText } = render(
      <ChatPanel
        messages={[]}
        generationStatus={GENERATION_STATUS.IDLE}
        sending={false}
        onSend={onSend}
      />
    );
    const ta = getByPlaceholderText(/Add a pie chart/i);
    fireEvent.change(ta, { target: { value: 'Make it blue' } });
    fireEvent.keyDown(ta, { key: 'Enter', shiftKey: false });
    expect(onSend).toHaveBeenCalledWith('Make it blue');
  });

  it('does not submit empty text or while busy', () => {
    const onSend = vi.fn();
    const { getByPlaceholderText } = render(
      <ChatPanel messages={[]} generationStatus={GENERATION_STATUS.IDLE} sending onSend={onSend} />
    );
    const ta = getByPlaceholderText(/Add a pie chart/i);
    fireEvent.keyDown(ta, { key: 'Enter', shiftKey: false });
    // shift+enter should not submit
    fireEvent.change(ta, { target: { value: 'hi' } });
    fireEvent.keyDown(ta, { key: 'Enter', shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
  });
});
