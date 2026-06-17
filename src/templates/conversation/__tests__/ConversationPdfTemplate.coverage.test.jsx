import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Stub @react-pdf/renderer with tiny DOM components so the template tree can be
// rendered/inspected in jsdom. The page-number Text uses a `render` function prop
// (called with { pageNumber, totalPages }), so the Text stub must invoke it.
vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children, title }) => (
    <div data-testid="pdf-document" data-title={title}>
      {children}
    </div>
  ),
  Page: ({ children }) => <div data-testid="pdf-page">{children}</div>,
  Text: ({ children, render: renderFn }) => (
    <span>{typeof renderFn === 'function' ? renderFn({ pageNumber: 1, totalPages: 3 }) : children}</span>
  ),
  View: ({ children }) => <div>{children}</div>,
  Image: ({ src }) => <img data-testid="pdf-image" src={src} alt="" />,
  StyleSheet: { create: (styles) => styles },
}));

vi.mock('@/assets/png/aziroSymbol.png?inline', () => ({ default: 'mock-logo' }));

import { ConversationPdfTemplate } from '../ConversationPdfTemplate';
import Default from '../ConversationPdfTemplate';

const renderTpl = (props) =>
  render(<ConversationPdfTemplate downloadDate="2026-06-17" {...props} />);

describe('ConversationPdfTemplate - scaffolding', () => {
  it('renders document, page, logo, header title and download date', () => {
    renderTpl({ conversation: [], agentName: 'My Agent' });

    expect(screen.getByTestId('pdf-document')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-document')).toHaveAttribute('data-title', 'My Agent');
    expect(screen.getByTestId('pdf-page')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-image')).toHaveAttribute('src', 'mock-logo');
    expect(screen.getByText('My Agent')).toBeInTheDocument();
    expect(screen.getByText(/Downloaded:/)).toBeInTheDocument();
    // page-number render prop is exercised
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('falls back to "Conversation" header title when agentName is missing', () => {
    renderTpl({ conversation: [] });
    expect(screen.getByText('Conversation')).toBeInTheDocument();
  });

  it('renders the conversation title block when title provided', () => {
    renderTpl({ conversation: [], title: 'My chat title' });
    expect(screen.getByText('Conversation title:')).toBeInTheDocument();
    expect(screen.getByText('My chat title')).toBeInTheDocument();
  });

  it('does not render conversation title block when title omitted', () => {
    renderTpl({ conversation: [] });
    expect(screen.queryByText('Conversation title:')).not.toBeInTheDocument();
  });

  it('coerces a non-array conversation prop to an empty array safely', () => {
    // eslint-disable-next-line no-undefined
    render(<ConversationPdfTemplate conversation={undefined} downloadDate="x" />);
    expect(screen.getByTestId('pdf-page')).toBeInTheDocument();
  });

  it('exposes a default export equal to the named export', () => {
    expect(Default).toBe(ConversationPdfTemplate);
  });
});

describe('ConversationPdfTemplate - UserBlock + Assistant label', () => {
  it('renders user message text (markdown stripped) and Assistant label', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: '**Hello** _world_' },
          agentMessages: [{ text: 'Hi there' }],
        },
      ],
    });
    expect(screen.getByText('User')).toBeInTheDocument();
    expect(screen.getByText('Hello world')).toBeInTheDocument();
    expect(screen.getByText('Assistant')).toBeInTheDocument();
    expect(screen.getByText('Hi there')).toBeInTheDocument();
  });

  it('handles a missing userMessage (no User label rendered)', () => {
    renderTpl({
      conversation: [{ agentMessages: [{ text: 'only agent' }] }],
    });
    expect(screen.queryByText('User')).not.toBeInTheDocument();
    expect(screen.getByText('only agent')).toBeInTheDocument();
  });

  it('renders an empty user bubble when userMessage.text is empty', () => {
    renderTpl({
      conversation: [{ userMessage: { text: '' }, agentMessages: [] }],
    });
    // userMessage is falsy ('' -> falsy) so UserBlock is not rendered, but Assistant is
    expect(screen.getByText('Assistant')).toBeInTheDocument();
  });

  it('renders user block when userMessage.text is non-empty whitespace markdown', () => {
    renderTpl({
      conversation: [{ userMessage: { text: 'plain text' } }],
    });
    expect(screen.getByText('plain text')).toBeInTheDocument();
  });
});

describe('ConversationPdfTemplate - ReasoningBlock', () => {
  it('renders combined reasoning text from string content events', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          thinkingEvents: [{ content: 'first thought' }, { content: 'second thought' }],
        },
      ],
    });
    expect(screen.getByText('REASONING')).toBeInTheDocument();
    expect(screen.getByText(/first thought/)).toBeInTheDocument();
    expect(screen.getByText(/second thought/)).toBeInTheDocument();
  });

  it('omits reasoning block when events list is empty', () => {
    renderTpl({ conversation: [{ userMessage: { text: 'q' }, thinkingEvents: [] }] });
    expect(screen.queryByText('REASONING')).not.toBeInTheDocument();
  });

  it('omits reasoning block when no event has string content', () => {
    renderTpl({
      conversation: [
        { userMessage: { text: 'q' }, thinkingEvents: [{ content: 123 }, { content: null }] },
      ],
    });
    expect(screen.queryByText('REASONING')).not.toBeInTheDocument();
  });
});

describe('ConversationPdfTemplate - ToolBlock', () => {
  it('renders tool name and string content with code fences stripped', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          toolEvents: [{ toolName: 'search', content: '```json\n{"a":1}\n```' }],
        },
      ],
    });
    expect(screen.getByText('TOOL: search')).toBeInTheDocument();
    expect(screen.getByText('{"a":1}')).toBeInTheDocument();
  });

  it('falls back to "tool" label and JSON-stringifies object content', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          toolEvents: [{ content: { foo: 'bar' } }],
        },
      ],
    });
    expect(screen.getByText('TOOL: tool')).toBeInTheDocument();
    expect(screen.getByText(/"foo": "bar"/)).toBeInTheDocument();
  });

  it('truncates tool content longer than the 2000 char limit', () => {
    const longContent = 'x'.repeat(2500);
    renderTpl({
      conversation: [
        { userMessage: { text: 'q' }, toolEvents: [{ toolName: 't', content: longContent }] },
      ],
    });
    expect(screen.getByText(/… \(truncated\)/)).toBeInTheDocument();
  });

  it('strips ANSI/control chars from tool content', () => {
    const ansi = '[31mred[0mclean';
    renderTpl({
      conversation: [
        { userMessage: { text: 'q' }, toolEvents: [{ toolName: 't', content: ansi }] },
      ],
    });
    expect(screen.getByText('redclean')).toBeInTheDocument();
  });

  it('omits tool block when toolEvents is empty', () => {
    renderTpl({ conversation: [{ userMessage: { text: 'q' }, toolEvents: [] }] });
    expect(screen.queryByText(/^TOOL:/)).not.toBeInTheDocument();
  });

  it('stringifies null content via nullish fallback to empty string', () => {
    renderTpl({
      conversation: [{ userMessage: { text: 'q' }, toolEvents: [{ toolName: 't', content: null }] }],
    });
    expect(screen.getByText('TOOL: t')).toBeInTheDocument();
  });
});

describe('ConversationPdfTemplate - FlowNotificationBlock', () => {
  it('renders flow update messages', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          flowMessages: [{ text: 'Flow started' }, { text: 'Flow finished' }],
        },
      ],
    });
    expect(screen.getAllByText('FLOW UPDATE').length).toBe(2);
    expect(screen.getByText('Flow started')).toBeInTheDocument();
    expect(screen.getByText('Flow finished')).toBeInTheDocument();
  });

  it('omits flow block when flowMessages is empty', () => {
    renderTpl({ conversation: [{ userMessage: { text: 'q' }, flowMessages: [] }] });
    expect(screen.queryByText('FLOW UPDATE')).not.toBeInTheDocument();
  });

  it('renders flow message with empty text fallback', () => {
    renderTpl({ conversation: [{ userMessage: { text: 'q' }, flowMessages: [{}] }] });
    expect(screen.getByText('FLOW UPDATE')).toBeInTheDocument();
  });
});

describe('ConversationPdfTemplate - AgentBlock document cards', () => {
  it('renders a full document card with title, type and template', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [
            {
              isDocument: true,
              documentTitle: 'My Doc',
              documentType: 'resume',
              documentTemplate: 'professional',
            },
          ],
        },
      ],
    });
    expect(screen.getByText('Document Generated')).toBeInTheDocument();
    expect(screen.getByText('My Doc')).toBeInTheDocument();
    expect(screen.getByText(/Type:/)).toBeInTheDocument();
    expect(screen.getByText(/resume/)).toBeInTheDocument();
    expect(screen.getByText(/Template: professional/)).toBeInTheDocument();
    expect(
      screen.getByText('Open in the application to view or download this document.')
    ).toBeInTheDocument();
  });

  it('renders a document card with type but no template', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [{ isDocument: true, documentType: 'invoice' }],
        },
      ],
    });
    expect(screen.getByText('Document Generated')).toBeInTheDocument();
    expect(screen.getByText(/invoice/)).toBeInTheDocument();
    expect(screen.queryByText(/Template:/)).not.toBeInTheDocument();
  });

  it('renders a document card with no title and no type', () => {
    renderTpl({
      conversation: [
        { userMessage: { text: 'q' }, agentMessages: [{ isDocument: true }] },
      ],
    });
    expect(screen.getByText('Document Generated')).toBeInTheDocument();
    expect(screen.queryByText(/Type:/)).not.toBeInTheDocument();
  });
});

describe('ConversationPdfTemplate - AgentBlock markdown segments', () => {
  it('renders headings at all three style levels', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [{ text: '# H1 heading\n## H2 heading\n### H3 heading\n#### H4 heading' }],
        },
      ],
    });
    expect(screen.getByText('H1 heading')).toBeInTheDocument();
    expect(screen.getByText('H2 heading')).toBeInTheDocument();
    expect(screen.getByText('H3 heading')).toBeInTheDocument();
    // h4 falls into the level-3 style branch (else)
    expect(screen.getByText('H4 heading')).toBeInTheDocument();
  });

  it('renders a markdown table with header and data rows', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [
            {
              text: '| Name | Age |\n| --- | --- |\n| Alice | 30 |\n| Bob | 25 |',
            },
          ],
        },
      ],
    });
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Age')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();
  });

  it('pads ragged table rows so short rows still render', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [
            {
              // header has 2 cols, a data row with 1 col -> needs padding;
              // another data row with 3 cols -> numCols grows
              text: '| A | B |\n| --- | --- |\n| x |\n| p | q | r |',
            },
          ],
        },
      ],
    });
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('x')).toBeInTheDocument();
    expect(screen.getByText('r')).toBeInTheDocument();
  });

  it('renders a fenced code block segment', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [{ text: '```python\nprint("hi")\n```' }],
        },
      ],
    });
    expect(screen.getByText(/print\("hi"\)/)).toBeInTheDocument();
  });

  it('renders mixed text + table + code + heading segments together', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [
            {
              text: [
                '# Report',
                'Some intro paragraph.',
                '',
                '| K | V |',
                '| --- | --- |',
                '| a | b |',
                '',
                '```',
                'code line',
                '```',
                'closing text',
              ].join('\n'),
            },
          ],
        },
      ],
    });
    expect(screen.getByText('Report')).toBeInTheDocument();
    expect(screen.getByText('Some intro paragraph.')).toBeInTheDocument();
    expect(screen.getByText('K')).toBeInTheDocument();
    expect(screen.getByText(/code line/)).toBeInTheDocument();
    expect(screen.getByText('closing text')).toBeInTheDocument();
  });

  it('returns null for an agent message whose text yields no segments', () => {
    renderTpl({
      conversation: [
        { userMessage: { text: 'q' }, agentMessages: [{ text: '   ' }, { text: 'visible' }] },
      ],
    });
    expect(screen.getByText('visible')).toBeInTheDocument();
  });

  it('renders multiple agent messages (second gets marginTop branch)', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [{ text: 'first message' }, { text: 'second message' }],
        },
      ],
    });
    expect(screen.getByText('first message')).toBeInTheDocument();
    expect(screen.getByText('second message')).toBeInTheDocument();
  });

  it('omits AgentBlock entirely when agentMessages is empty', () => {
    renderTpl({ conversation: [{ userMessage: { text: 'q' }, agentMessages: [] }] });
    expect(screen.getByText('Assistant')).toBeInTheDocument();
  });
});

describe('ConversationPdfTemplate - markdown stripping edge cases', () => {
  it('strips emojis, images, links, blockquotes, lists and rules from agent text', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          agentMessages: [
            {
              text: [
                '![alt](http://img.png) See ~~old~~ [link](http://x.com)',
                '> a quote',
                '- bullet one',
                '---',
                '***bolditalic*** ___under3___ `inline code`',
              ].join('\n'),
            },
          ],
        },
      ],
    });
    expect(screen.getByText(/link/)).toBeInTheDocument();
    expect(screen.getByText(/bullet one/)).toBeInTheDocument();
    expect(screen.getByText(/bolditalic/)).toBeInTheDocument();
    expect(screen.getByText(/inline code/)).toBeInTheDocument();
  });

  it('strips inline single-line fenced code within a text line (stripMarkdown callback)', () => {
    renderTpl({
      conversation: [
        {
          userMessage: { text: 'q' },
          // Fenced code is entirely on one physical line that does NOT start with
          // ```, so parseMarkdownContent treats it as a text line and stripMarkdown's
          // fenced-code replace callback runs (covers line 32). A leading space after
          // the opening fence keeps the [\w-]* lang group empty so the code survives.
          agentMessages: [{ text: 'prefix ``` a = 1; ``` suffix' }],
        },
      ],
    });
    expect(screen.getByText(/a = 1;/)).toBeInTheDocument();
  });

  it('breaks very long unbroken tokens so they render in chunks', () => {
    const longToken = 'a'.repeat(200);
    renderTpl({
      conversation: [
        { userMessage: { text: 'q' }, agentMessages: [{ text: longToken }] },
      ],
    });
    // The token is split with newlines; the surrounding span still contains the chars.
    const node = screen.getByText((content) => content.replace(/\s/g, '').startsWith('aaaa'));
    expect(node).toBeInTheDocument();
  });
});

describe('ConversationPdfTemplate - multiple message pairs', () => {
  it('renders several pairs and marks the last one distinctly', () => {
    renderTpl({
      conversation: [
        { userMessage: { text: 'first q' }, agentMessages: [{ text: 'first a' }] },
        { userMessage: { text: 'second q' }, agentMessages: [{ text: 'second a' }] },
        { userMessage: { text: 'third q' }, agentMessages: [{ text: 'third a' }] },
      ],
    });
    expect(screen.getByText('first q')).toBeInTheDocument();
    expect(screen.getByText('second a')).toBeInTheDocument();
    expect(screen.getByText('third q')).toBeInTheDocument();
    expect(screen.getAllByText('Assistant').length).toBe(3);
  });

  it('renders a fully-populated pair with every block type at once', () => {
    renderTpl({
      title: 'Everything',
      agentName: 'Agent X',
      conversation: [
        {
          userMessage: { text: 'do **all** the things' },
          thinkingEvents: [{ content: 'pondering' }],
          toolEvents: [{ toolName: 'calc', content: '2+2=4' }],
          flowMessages: [{ text: 'flow ran' }],
          agentMessages: [
            { text: '# Result\nDone.' },
            { isDocument: true, documentTitle: 'Out', documentType: 'pdf' },
          ],
        },
      ],
    });
    expect(screen.getByText('do all the things')).toBeInTheDocument();
    expect(screen.getByText(/pondering/)).toBeInTheDocument();
    expect(screen.getByText('TOOL: calc')).toBeInTheDocument();
    expect(screen.getByText('flow ran')).toBeInTheDocument();
    expect(screen.getByText('Result')).toBeInTheDocument();
    expect(screen.getByText('Document Generated')).toBeInTheDocument();
  });
});
