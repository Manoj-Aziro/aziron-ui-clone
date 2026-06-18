import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }) => <div data-testid="pdf-document">{children}</div>,
  Page: ({ children }) => <div data-testid="pdf-page">{children}</div>,
  Text: ({ children, render: renderProp }) => (
    <span>{renderProp ? renderProp({ pageNumber: 1, totalPages: 3 }) : children}</span>
  ),
  View: ({ children }) => <div>{children}</div>,
  Image: ({ src, alt }) => <img data-testid="pdf-image" src={src} alt={alt} />,
  StyleSheet: { create: (styles) => styles },
}));

vi.mock('@/assets/png/aziroSymbol.png?inline', () => ({ default: 'mock-logo' }));

import ConversationPdfTemplate, {
  ConversationPdfTemplate as NamedTemplate,
} from '../ConversationPdfTemplate';

// Stable module-scope fixtures to avoid fresh-literal infinite re-render hazards.
const EMPTY_CONVERSATION = [];

const RICH_CONVERSATION = [
  {
    userMessage: { text: '**Bold** user _question_ with `code` and a https://example.com link' },
    thinkingEvents: [
      { content: 'Let me think about this' },
      { content: 'And more reasoning' },
      { content: 123 }, // non-string content filtered out
    ],
    toolEvents: [
      { toolName: 'search', content: '```json\n{"a":1}\n```' },
      { toolName: 'calc', content: { result: 42 } }, // object content -> JSON.stringify
      { content: 'x'.repeat(2100) }, // exceeds TOOL_CONTENT_LIMIT -> truncated
      { toolName: 'ansi', content: '[31mred[0m text' }, // control chars stripped
    ],
    flowMessages: [{ text: 'Flow started' }, { text: 'Flow finished' }],
    agentMessages: [
      {
        text:
          '# Heading One\n## Heading Two\n### Heading Three\n\nSome paragraph text.\n\n' +
          '| Name | Age |\n|---|---|\n| Alice | 30 |\n| Bob | 25 |\n\n' +
          '```js\nconst x = 1;\n```\n\n' +
          '- bullet one\n- bullet two\n\n' +
          'A very long unbroken token: ' +
          'z'.repeat(120),
      },
      {
        isDocument: true,
        documentTitle: 'My Resume',
        documentType: 'pdf',
        documentTemplate: 'professional',
      },
      { text: '' }, // empty -> produces no segments
    ],
  },
  {
    // Minimal pair: no user message, empty event arrays, document with no metadata
    thinkingEvents: [],
    toolEvents: [],
    flowMessages: [],
    agentMessages: [{ isDocument: true }],
  },
];

const TABLE_ONLY_CONVERSATION = [
  {
    userMessage: { text: 'show table' },
    agentMessages: [
      {
        // table where rows have more columns than headers (numCols padding logic)
        text: '| A |\n|---|\n| one | extra |\n| two |',
      },
    ],
  },
];

// Exercises early-return branches: empty user text, reasoning with only
// non-string content (-> null), tool/flow with falsy event arrays,
// agent message that strips to empty (-> no segments).
const EDGE_CONVERSATION = [
  {
    userMessage: { text: '' },
    thinkingEvents: [{ content: 42 }, { content: null }],
    // tool content that becomes empty after fence-strip + trim ->
    // stripControlChars receives '' (falsy guard branch)
    toolEvents: [{ toolName: 'empty', content: '```\n\n```' }, { content: null }],
    flowMessages: undefined,
    agentMessages: [
      { text: '   ' },
      // table with an empty cell -> parseCells passes '' to stripEmoji (falsy guard)
      { text: '| H | |\n|---|---|\n| v | |' },
    ],
  },
  {
    // pair with no agentMessages array at all (AgentBlock null guard)
    userMessage: { text: 'just user' },
    agentMessages: undefined,
  },
];

describe('ConversationPdfTemplate', () => {
  it('default export equals named export', () => {
    expect(ConversationPdfTemplate).toBe(NamedTemplate);
  });

  it('renders empty conversation with default header title', () => {
    render(
      <ConversationPdfTemplate
        conversation={EMPTY_CONVERSATION}
        downloadDate="2026-06-15"
      />
    );
    expect(screen.getByTestId('pdf-document')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-page')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-image')).toHaveAttribute('src', 'mock-logo');
    // default header title
    expect(screen.getByText('Conversation')).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('Downloaded:'))).toBeInTheDocument();
    // page number render prop -> "1 / 3"
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('renders agentName as header title and conversation title when provided', () => {
    render(
      <ConversationPdfTemplate
        conversation={EMPTY_CONVERSATION}
        title="My Chat"
        agentName="Helper Bot"
        downloadDate="2026-06-15"
      />
    );
    expect(screen.getByText('Helper Bot')).toBeInTheDocument();
    expect(
      screen.getByText((c) => c.includes('Conversation title:'))
    ).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('My Chat'))).toBeInTheDocument();
  });

  it('renders a rich conversation exercising all block + segment renderers', () => {
    render(
      <ConversationPdfTemplate
        conversation={RICH_CONVERSATION}
        agentName="Agent X"
        downloadDate="2026-06-15"
      />
    );

    // User block (markdown stripped)
    expect(screen.getByText((c) => c.includes('Bold user question'))).toBeInTheDocument();
    // Reasoning block
    expect(screen.getByText('REASONING')).toBeInTheDocument();
    expect(
      screen.getByText((c) => c.includes('Let me think about this'))
    ).toBeInTheDocument();
    // Tool blocks
    expect(screen.getByText('TOOL: search')).toBeInTheDocument();
    expect(screen.getByText('TOOL: calc')).toBeInTheDocument();
    // tool with no name falls back to "tool"
    expect(screen.getByText('TOOL: tool')).toBeInTheDocument();
    // truncated marker
    expect(screen.getByText((c) => c.includes('(truncated)'))).toBeInTheDocument();
    // Flow notification blocks
    expect(screen.getAllByText('FLOW UPDATE').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Flow started')).toBeInTheDocument();
    // Headings
    expect(screen.getByText('Heading One')).toBeInTheDocument();
    expect(screen.getByText('Heading Two')).toBeInTheDocument();
    expect(screen.getByText('Heading Three')).toBeInTheDocument();
    // Table cells
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    // Code segment
    expect(screen.getByText((c) => c.includes('const x = 1;'))).toBeInTheDocument();
    // Document card (one per pair, both have isDocument: true)
    expect(screen.getAllByText('Document Generated').length).toBe(2);
    expect(screen.getByText('My Resume')).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('Type:'))).toBeInTheDocument();
    expect(
      screen.getAllByText((c) => c.includes('Open in the application')).length
    ).toBe(2);
    // Assistant labels (one per pair)
    expect(screen.getAllByText('Assistant').length).toBe(2);
  });

  it('renders table with rows wider than headers (column padding)', () => {
    render(
      <ConversationPdfTemplate
        conversation={TABLE_ONLY_CONVERSATION}
        downloadDate="2026-06-15"
      />
    );
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('one')).toBeInTheDocument();
    expect(screen.getByText('extra')).toBeInTheDocument();
    expect(screen.getByText('two')).toBeInTheDocument();
  });

  it('handles early-return branches (empty text, non-string reasoning, missing arrays)', () => {
    render(
      <ConversationPdfTemplate
        conversation={EDGE_CONVERSATION}
        downloadDate="2026-06-15"
      />
    );
    // Reasoning block should NOT render (all content non-string)
    expect(screen.queryByText('REASONING')).not.toBeInTheDocument();
    // No flow block (flowMessages undefined)
    expect(screen.queryByText('FLOW UPDATE')).not.toBeInTheDocument();
    // Tool blocks render (empty-after-strip + null content)
    expect(screen.getByText('TOOL: empty')).toBeInTheDocument();
    expect(screen.getByText('TOOL: tool')).toBeInTheDocument();
    // Table with an empty cell renders its header
    expect(screen.getByText('H')).toBeInTheDocument();
    // Both assistant labels still render
    expect(screen.getAllByText('Assistant').length).toBe(2);
    // Second pair's user text renders
    expect(screen.getByText((c) => c.includes('just user'))).toBeInTheDocument();
  });

  it('handles non-array conversation prop gracefully', () => {
    render(
      <ConversationPdfTemplate
        conversation={null}
        downloadDate="2026-06-15"
      />
    );
    expect(screen.getByTestId('pdf-document')).toBeInTheDocument();
  });
});
