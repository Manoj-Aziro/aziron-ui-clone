import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ChatMessageItem } from '../ChatMessageItem';
import { SourcesPanelContext } from '../source-citations/SourcesPanelContext';
import { openDocumentPreview } from '@/redux/slices/documentPreviewSlice';
import { downloadPdf } from '@/utils/download-util';

const hoistedMocks = vi.hoisted(() => ({
  fileRegistryGetMock: vi.fn(() => null),
  closePanMock: vi.fn(),
  isFullWidthMock: false,
}));

// Mock dependencies
const dispatchSpy = vi.fn();

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatchSpy,
  useAppSelector: (selector) => (typeof selector === 'function' ? selector({}) : undefined),
}));

vi.mock('@/hooks/use-resizable-layout', () => ({
  useResizableLayout: () => ({
    closePan: hoistedMocks.closePanMock,
    isFullWidth: hoistedMocks.isFullWidthMock,
  }),
}));

vi.mock('@/redux/slices/documentPreviewSlice', () => ({
  openDocumentPreview: vi.fn((payload) => ({
    type: 'documentPreview/openDocumentPreview',
    payload,
  })),
}));

vi.mock('@/utils/download-util', () => ({
  downloadPdf: vi.fn(() => Promise.resolve()),
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'light' }),
}));

beforeEach(() => {
  dispatchSpy.mockClear();
  hoistedMocks.closePanMock.mockClear();
  hoistedMocks.isFullWidthMock = false;
  downloadPdf?.mockClear?.();
  openDocumentPreview?.mockClear?.();
});

vi.mock('streamdown', () => ({
  Streamdown: ({ children, rehypePlugins, components, animated, isAnimating }) => (
    <div
      data-testid="streamdown"
      data-rehype-count={Array.isArray(rehypePlugins) ? String(rehypePlugins.length) : '0'}
      data-has-fence-renderer={components?.['fence-renderer'] ? 'true' : 'false'}
      data-animated={animated ? 'true' : 'false'}
      data-is-animating={isAnimating ? 'true' : 'false'}
    >
      {children}
    </div>
  ),
}));

vi.mock('@streamdown/code', () => ({
  code: {},
}));

vi.mock('../renderers/streamdownConfig', () => ({
  STREAMDOWN_COMPONENTS: { 'fence-renderer': () => null },
  STREAMDOWN_REHYPE_PLUGINS: [() => {}],
}));

vi.mock('@/components/agent/ChatStatusAccordion', () => ({
  ChatStatusAccordion: ({ steps, eventType, isStreaming, flowStatus, progress }) => (
    <div
      data-testid="chat-status-accordion"
      data-event-type={eventType}
      data-is-streaming={isStreaming ? 'true' : 'false'}
      data-flow-status={flowStatus}
      data-progress={progress?.percentage ?? ''}
    >
      {steps.map((step) => (
        <span key={step.id}>{step.title}</span>
      ))}
    </div>
  ),
}));

vi.mock('@/utils/document-data', () => ({
  extractDocumentData: vi.fn((content) => {
    if (content && content.includes('---DOCUMENT_WITH_DATA---')) {
      return { name: 'test.pdf', size: 1024 };
    }
    return null;
  }),
  hasDocumentDataMarkers: vi.fn((content) => {
    // Return true for both types of markers
    return (
      (content && content.includes('---DOCUMENT_WITH_DATA---')) ||
      (content && content.includes('---UNAVAILABLE_DOCUMENT---'))
    );
  }),
}));

vi.mock('../DocumentPreview', () => ({
  default: ({ onDownload, onPreview }) => (
    <div data-testid="document-preview">
      <button onClick={onDownload}>Download</button>
      <button onClick={onPreview}>Preview</button>
    </div>
  ),
}));

vi.mock('../MessageActionBar', () => ({
  default: ({ message, onEdit, onRetry, onShare }) => (
    <div data-testid="message-action-bar">
      <button onClick={() => onEdit?.(message)}>Edit</button>
      <button onClick={() => onRetry?.(message)}>Retry</button>
      <button onClick={() => onShare?.(message)}>Share</button>
    </div>
  ),
}));

vi.mock('../../agent/FilePreviewThumbnail', () => ({
  default: ({ fileObj }) => (
    <div
      data-testid="file-preview-thumbnail"
      data-file-data={fileObj.data || ''}
      data-file-preview={fileObj.preview || ''}
    >
      {fileObj.name}
    </div>
  ),
}));

vi.mock('../MentionText', () => ({
  default: ({ text, badgeMentions = [], vaultKeys = [] }) => (
    <span
      data-testid="mention-text"
      data-badge-mentions={JSON.stringify(badgeMentions)}
      data-vault-keys={JSON.stringify(vaultKeys)}
    >
      {text}
    </span>
  ),
}));

vi.mock('lucide-react', () => ({
  AlertCircle: () => <div data-testid="alert-icon" />,
  Brain: () => <div data-testid="brain-icon" />,
  CheckCircle2: () => <div data-testid="check-circle-icon" />,
  ChevronLeft: () => <div data-testid="chevron-left-icon" />,
  ChevronDown: () => <div data-testid="chevron-down-icon" />,
  ChevronRight: () => <div data-testid="chevron-right-icon" />,
  ChevronUp: () => <div data-testid="chevron-up-icon" />,
  CornerDownRight: () => <div data-testid="corner-down-right-icon" />,
  Loader2: () => <div data-testid="loader-icon" />,
  Check: () => <div data-testid="check-icon" />,
  Copy: () => <div data-testid="copy-icon" />,
  Edit: () => <div data-testid="edit-icon" />,
  RefreshCw: () => <div data-testid="retry-icon" />,
  Share2: () => <div data-testid="share-icon" />,
  MoreHorizontal: () => <div data-testid="more-icon" />,
  Wrench: () => <div data-testid="wrench-icon" />,
  Download: () => <div data-testid="download-icon" />,
  Eye: () => <div data-testid="eye-icon" />,
  FileText: () => <div data-testid="file-text-icon" />,
  File: () => <div data-testid="file-icon" />,
  Image: () => <div data-testid="image-icon" />,
  BookOpen: () => <div data-testid="book-open-icon" />,
  ExternalLink: () => <div data-testid="external-link-icon" />,
  FileSpreadsheet: () => <div data-testid="file-spreadsheet-icon" />,
  FileType: () => <div data-testid="file-type-icon" />,
  Globe: () => <div data-testid="globe-icon" />,
  Presentation: () => <div data-testid="presentation-icon" />,
  ArrowUpRight: () => <div data-testid="arrow-up-right-icon" />,
  Link: () => <div data-testid="link-icon" />,
  StarOff: () => <div data-testid="star-off-icon" />,
  Trash2: () => <div data-testid="trash2-icon" />,
  User: () => <div data-testid="user-icon" />,
  Palette: () => <div data-testid="palette-icon" />,
  Bell: () => <div data-testid="bell-icon" />,
  ShieldAlert: () => <div data-testid="shield-alert-icon" />,
  Grid3x3: () => <div data-testid="grid-icon" />,
  HelpCircle: () => <div data-testid="help-icon" />,
  KeySquare: () => <div data-testid="key-icon" />,
  Server: () => <div data-testid="server-icon" />,
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: {
    get: hoistedMocks.fileRegistryGetMock,
  },
}));

describe('ChatMessageItem', () => {
  const mockUserMessage = {
    id: 'msg-1',
    sender: 'user',
    content: 'Hello agent',
    fileAttachments: [],
  };

  const mockAgentMessage = {
    id: 'msg-2',
    sender: 'agent',
    content: 'Hello user',
  };

  describe('User message rendering', () => {
    it('should render user message with text content', () => {
      render(<ChatMessageItem message={mockUserMessage} />);

      expect(screen.getByText('Hello agent')).toBeInTheDocument();
      expect(screen.getByTestId('mention-text')).toBeInTheDocument();
    });

    it('should align user message to the right', () => {
      const { container } = render(<ChatMessageItem message={mockUserMessage} />);

      const wrapper = container.querySelector('.justify-end');
      expect(wrapper).toBeInTheDocument();
    });

    it('should not show action bar while streaming', () => {
      render(<ChatMessageItem message={mockUserMessage} isStreaming={true} showActions={true} />);

      expect(screen.queryByTestId('message-action-bar')).not.toBeInTheDocument();
    });

    it('should not show action bar when showActions is false', () => {
      render(<ChatMessageItem message={mockUserMessage} showActions={false} onEdit={vi.fn()} />);

      expect(screen.queryByTestId('message-action-bar')).not.toBeInTheDocument();
    });
  });

  describe('Agent message rendering', () => {
    it('should render agent message with content', () => {
      render(<ChatMessageItem message={mockAgentMessage} />);

      expect(screen.getByTestId('streamdown')).toBeInTheDocument();
      expect(screen.getByText('Hello user')).toBeInTheDocument();
    });

    it('renders inline Sources as citation cards and strips them from the body', () => {
      // Real dashboard search shape: answer with a trailing `Sources:` list.
      const message = {
        id: 'msg-src',
        sender: 'agent',
        content: [
          "Russia's population is about 143.4 million.",
          '',
          'Sources:',
          '- Worldometer: https://www.worldometers.info/world-population/russia-population/',
          '- World Bank: https://data.worldbank.org/indicator/SP.POP.TOTL?locations=RU',
          '',
          'Ask me for a year-by-year table.',
        ].join('\n'),
      };

      const { container } = render(
        <ChatMessageItem message={message} isStreaming={false} onOpenSources={vi.fn()} />
      );

      const pills = screen.getAllByTestId('source-citations');
      expect(pills).toHaveLength(2);
      expect(pills[0]).toHaveTextContent('Worldometer');
      expect(pills[0]).toHaveTextContent('+1');
      expect(pills[1]).toHaveTextContent('Sources');

      // The `Sources:` list is stripped from the rendered answer body, but the
      // surrounding prose is preserved.
      const body = screen
        .getAllByTestId('streamdown')
        .map((node) => node.textContent)
        .join('\n');
      expect(body).toContain('143.4 million');
      expect(body).toContain('year-by-year table');
      expect(body).not.toContain('worldometers.info');
      expect(body).not.toContain('Sources:');

      const renderedText = container.textContent;
      expect(renderedText.indexOf('143.4 million')).toBeLessThan(
        renderedText.indexOf('Worldometer')
      );
      expect(renderedText.indexOf('Worldometer')).toBeLessThan(
        renderedText.indexOf('year-by-year table')
      );
      expect(renderedText.indexOf('year-by-year table')).toBeLessThan(
        renderedText.lastIndexOf('Sources')
      );
    });

    it('hides a redundant section pill when the only inline sources are at the response end', () => {
      const openSpy = vi.fn();
      const message = {
        id: 'msg-trailing-only-sources',
        sender: 'agent',
        content: [
          'Select Group Stage Results',
          '',
          '| Match | Score |',
          '| --- | --- |',
          '| Mexico vs South Africa | 2-0 |',
          '| Mexico vs South Korea | 1-0 |',
          '',
          'Sources:',
          '- [Macrotrends - US Population Historical Data](https://www.macrotrends.net/population)',
          '- [Worldometer - US Population](https://www.worldometers.info/world-population/us-population/)',
          '- [BusinessStats - US Population](https://businessstats.example/us-population)',
          '- [FOX Sports - FIFA World Cup 2026 Scores](https://www.foxsports.com/soccer/fifa-world-cup-men/scores)',
          '- [Yahoo Sports - 2026 World Cup Results](https://sports.yahoo.com/soccer/world-cup/schedule)',
        ].join('\n'),
      };

      render(<ChatMessageItem message={message} isStreaming={false} onOpenSources={openSpy} />);

      const pills = screen.getAllByTestId('source-citations');
      expect(pills).toHaveLength(1);
      expect(pills[0]).toHaveTextContent('Sources');
      expect(pills[0]).not.toHaveTextContent('Macrotrends');

      fireEvent.click(pills[0]);

      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy.mock.calls[0][0]).toHaveLength(5);
      expect(openSpy.mock.calls[0][0][0]).toEqual(
        expect.objectContaining({
          title: 'Macrotrends - US Population Historical Data',
          url: 'https://www.macrotrends.net/population',
        })
      );
    });

    it('renders inline mid-paragraph citations (conversation history shape) as a pill', () => {
      // Conversation-history shape: a `Sources:` label mid-paragraph followed by
      // comma-separated markdown links, then more prose.
      const message = {
        id: 'msg-hist',
        sender: 'agent',
        content:
          'Recent guidance is consistent on those points. ' +
          'Sources: [Indeed](https://www.indeed.com/x), [LinkedIn](https://www.linkedin.com/y), ' +
          '[Jobscan](https://www.jobscan.co/).\n\nA competitive resume should include a clear headline.',
      };

      const { container } = render(
        <ChatMessageItem message={message} isStreaming={false} onOpenSources={vi.fn()} />
      );

      const pills = screen.getAllByTestId('source-citations');
      expect(pills).toHaveLength(2);
      expect(pills[0]).toHaveTextContent('Indeed');
      expect(pills[0]).toHaveTextContent('+2');
      expect(pills[1]).toHaveTextContent('Sources');

      const body = screen
        .getAllByTestId('streamdown')
        .map((node) => node.textContent)
        .join('\n');
      expect(body).toContain('consistent on those points.');
      expect(body).toContain('A competitive resume should include a clear headline.');
      expect(body).not.toContain('Sources:');
      expect(body).not.toContain('indeed.com');

      const renderedText = container.textContent;
      expect(renderedText.indexOf('consistent on those points.')).toBeLessThan(
        renderedText.indexOf('Indeed')
      );
      expect(renderedText.indexOf('Indeed')).toBeLessThan(
        renderedText.indexOf('A competitive resume')
      );
      expect(renderedText.indexOf('A competitive resume')).toBeLessThan(
        renderedText.lastIndexOf('Sources')
      );
    });

    it('renders separate source pills immediately after cited sections', () => {
      const openSpy = vi.fn();
      const message = {
        id: 'msg-section-sources',
        sender: 'agent',
        content: [
          'Eligibility depends on income and household size.',
          '',
          'Sources:',
          '- IRS guide: https://irs.gov/credits',
          '',
          'Application timing depends on your state portal.',
          '',
          'Sources:',
          '- State portal: https://state.example/apply',
          '',
          'I can turn this into a checklist.',
        ].join('\n'),
      };

      const { container } = render(
        <ChatMessageItem message={message} isStreaming={false} onOpenSources={openSpy} />
      );

      const pills = screen.getAllByTestId('source-citations');
      expect(pills).toHaveLength(3);
      expect(pills[0]).toHaveTextContent('IRS guide');
      expect(pills[1]).toHaveTextContent('State portal');
      expect(pills[2]).toHaveTextContent('Sources');

      const renderedText = container.textContent;
      const firstPillIndex = renderedText.indexOf('IRS guide');
      const secondPillIndex = renderedText.indexOf('State portal');
      const aggregatePillIndex = renderedText.lastIndexOf('Sources');
      expect(renderedText.indexOf('Eligibility depends')).toBeLessThan(firstPillIndex);
      expect(firstPillIndex).toBeLessThan(renderedText.indexOf('Application timing'));
      expect(renderedText.indexOf('Application timing')).toBeLessThan(secondPillIndex);
      expect(secondPillIndex).toBeLessThan(renderedText.indexOf('checklist'));
      expect(renderedText.indexOf('checklist')).toBeLessThan(aggregatePillIndex);

      fireEvent.click(pills[0]);
      fireEvent.click(pills[1]);
      expect(openSpy).not.toHaveBeenCalled();

      fireEvent.click(pills[2]);

      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy.mock.calls[0][0]).toHaveLength(2);
      expect(openSpy.mock.calls[0][0].map((source) => source.url)).toEqual([
        'https://irs.gov/credits',
        'https://state.example/apply',
      ]);
    });

    it('does not render the sources pill when no opener is available', () => {
      const message = {
        id: 'msg-nosrc',
        sender: 'agent',
        content: 'Answer. Sources: [A](https://a.com), [B](https://b.com).',
      };
      // No onOpenSources prop and no SourcesPanelContext provider → no pill.
      render(<ChatMessageItem message={message} isStreaming={false} />);
      expect(screen.queryByTestId('source-citations')).not.toBeInTheDocument();
      // The citation run is still stripped from the rendered body.
      expect(screen.getByTestId('streamdown').textContent).not.toContain('Sources:');
    });

    it('renders the pill via SourcesPanelContext with NO prop (the agents path)', () => {
      // Agents provides the opener through context, not a prop — this is the path
      // the CV-agent chat uses and the one that was never covered before.
      const openSpy = vi.fn();
      const message = {
        id: 'msg-ctx',
        sender: 'agent',
        content:
          '`Indeed` Indeed emphasizes an ATS-friendly resume.\n' +
          'Source: https://www.indeed.com/x\n\n' +
          '### Sources\n- [ESPN](https://www.espn.com/y)\n- [Sofascore](https://www.sofascore.com/z)\n\n' +
          'I can compare these sources next.',
      };

      render(
        <SourcesPanelContext.Provider value={openSpy}>
          <ChatMessageItem message={message} isStreaming={false} />
        </SourcesPanelContext.Provider>
      );

      // Context alone (no onOpenSources prop) must be enough to show both the
      // section pill and the final aggregate pill.
      const pills = screen.getAllByTestId('source-citations');
      expect(pills).toHaveLength(2);
      expect(pills[0]).toHaveTextContent('indeed.com');
      expect(pills[0]).toHaveTextContent('+2');
      expect(pills[1]).toHaveTextContent('Sources');
      fireEvent.click(pills[1]);
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy.mock.calls[0][0]).toHaveLength(3);
      const body = screen
        .getAllByTestId('streamdown')
        .map((node) => node.textContent)
        .join('\n');
      expect(body).not.toContain('Source:');
    });

    it('opens final sources without collapsing an expanded chat panel', () => {
      hoistedMocks.isFullWidthMock = true;
      const openSpy = vi.fn();
      const message = {
        id: 'msg-expanded-sources',
        sender: 'agent',
        content: 'Answer. Sources: [A](https://a.com), [B](https://b.com).',
      };

      render(
        <SourcesPanelContext.Provider value={openSpy}>
          <ChatMessageItem message={message} isStreaming={false} />
        </SourcesPanelContext.Provider>
      );

      const aggregatePill = screen.getAllByTestId('source-citations').at(-1);
      fireEvent.click(aggregatePill);

      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy.mock.calls[0][0].map((source) => source.url)).toEqual([
        'https://a.com',
        'https://b.com',
      ]);
      expect(hoistedMocks.closePanMock).not.toHaveBeenCalled();
    });

    it('renders hydrated metadata.sources from conversation history as the final sources pill', () => {
      const openSpy = vi.fn();
      const message = {
        id: 'msg-hydrated-sources',
        sender: 'agent',
        content: 'Persisted answers still show their source list.',
        metadata: {
          sources: [
            {
              title: 'Hydrated Source',
              url: 'https://docs.example.com/hydrated',
            },
          ],
        },
      };

      render(
        <SourcesPanelContext.Provider value={openSpy}>
          <ChatMessageItem message={message} isStreaming={false} />
        </SourcesPanelContext.Provider>
      );

      const aggregatePill = screen.getByTestId('source-citations');
      expect(aggregatePill).toHaveTextContent('Sources');

      fireEvent.click(aggregatePill);

      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy.mock.calls[0][0]).toEqual([
        expect.objectContaining({
          title: 'Hydrated Source',
          url: 'https://docs.example.com/hydrated',
        }),
      ]);
    });

    it('enables Streamdown animation while an agent message is streaming', () => {
      render(<ChatMessageItem message={mockAgentMessage} isStreaming={true} />);

      expect(screen.getByTestId('streamdown')).toHaveAttribute('data-animated', 'true');
      expect(screen.getByTestId('streamdown')).toHaveAttribute('data-is-animating', 'true');
    });

    it('should render completed final response content immediately', () => {
      render(
        <ChatMessageItem
          message={{
            id: 'final-1',
            sender: 'agent',
            data: 'Authentication failed. Please verify the Odoo credentials.',
            metadata: { event_type: 'final_response' },
          }}
          isStreaming={false}
        />
      );

      expect(
        screen.getByText('Authentication failed. Please verify the Odoo credentials.')
      ).toBeInTheDocument();
      expect(screen.getByTestId('streamdown')).toHaveAttribute('data-animated', 'true');
      expect(screen.getByTestId('streamdown')).toHaveAttribute('data-is-animating', 'false');
    });

    it('renders flow completion with the success SVG instead of markdown', () => {
      render(
        <ChatMessageItem
          message={{
            id: 'flow-complete-1',
            sender: 'agent',
            model: 'flow',
            content: 'Flow execution completed',
            metadata: { flowStatus: 'completed' },
          }}
        />
      );

      expect(screen.getByRole('status', { name: 'Flow execution completed' })).toBeInTheDocument();
      expect(screen.getByTestId('flow-status-svg-completed').getAttribute('src')).toMatch(
        /complete\.svg|data:image\/svg\+xml/i
      );
      expect(screen.queryByTestId('streamdown')).not.toBeInTheDocument();
    });

    it('renders flow failure with the failed SVG and concise status text', () => {
      render(
        <ChatMessageItem
          message={{
            id: 'flow-failed-1',
            sender: 'agent',
            model: 'flow',
            content: 'SyntaxError: invalid syntax',
            metadata: { flowStatus: 'failed', flowError: 'SyntaxError: invalid syntax' },
          }}
        />
      );

      expect(screen.getByRole('status', { name: 'Flow failed' })).toBeInTheDocument();
      expect(screen.getByTestId('flow-status-svg-failed').getAttribute('src')).toMatch(
        /failed\.svg|data:image\/svg\+xml/i
      );
      expect(screen.queryByText('SyntaxError: invalid syntax')).not.toBeInTheDocument();
      expect(screen.queryByText('Flow execution completed')).not.toBeInTheDocument();
    });

    it('should align agent message to the left', () => {
      const { container } = render(<ChatMessageItem message={mockAgentMessage} />);

      const wrapper = container.querySelector('.justify-start');
      expect(wrapper).toBeInTheDocument();
    });

    it('should format JSON markdown in agent messages', () => {
      const msg = {
        id: 'msg-3',
        sender: 'agent',
        content: '{"key":"value"}',
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('streamdown')).toBeInTheDocument();
    });

    it('should wire structured fence renderer into Streamdown', () => {
      render(<ChatMessageItem message={mockAgentMessage} />);

      expect(screen.getByTestId('streamdown')).toHaveAttribute('data-rehype-count', '1');
      expect(screen.getByTestId('streamdown')).toHaveAttribute('data-has-fence-renderer', 'true');
    });

    it('renders flow progress messages with timeline steps', () => {
      render(
        <ChatMessageItem
          message={{
            id: 'flow-progress-exec-1',
            sender: 'agent',
            model: 'flow-progress',
            metadata: {
              flowStatus: 'running',
              progress: { percentage: 50 },
              steps: [
                {
                  id: 'step-1',
                  title: 'Started: Parse User Input (Agent Call)',
                  nodeType: 'agent_call',
                },
              ],
            },
          }}
          isStreaming={true}
        />
      );

      expect(screen.getByTestId('chat-status-accordion')).toHaveAttribute(
        'data-event-type',
        'FLOW_PROGRESS'
      );
      expect(screen.getByTestId('chat-status-accordion')).toHaveAttribute(
        'data-is-streaming',
        'true'
      );
      expect(screen.getByTestId('chat-status-accordion')).toHaveAttribute(
        'data-flow-status',
        'running'
      );
      expect(screen.getByTestId('chat-status-accordion')).toHaveAttribute('data-progress', '50');
      expect(screen.getByText('Started: Parse User Input (Agent Call)')).toBeInTheDocument();
    });
  });

  describe('Message sender detection', () => {
    it('should detect sender from sender field', () => {
      const msg = { id: '1', sender: 'user', content: 'test' };
      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('test')).toBeInTheDocument();
    });

    it('should detect sender from role=assistant', () => {
      const msg = { id: '1', role: 'assistant', content: 'test' };
      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('streamdown')).toBeInTheDocument();
    });

    it('should detect sender from role=user', () => {
      const msg = { id: '1', role: 'user', content: 'test' };
      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('test')).toBeInTheDocument();
    });

    it('should default to agent sender', () => {
      const msg = { id: '1', content: 'test' };
      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('streamdown')).toBeInTheDocument();
    });
  });

  describe('Content extraction', () => {
    it('should extract content from message.data', () => {
      const msg = {
        id: '1',
        sender: 'user',
        data: 'Content from data',
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('Content from data')).toBeInTheDocument();
    });

    it('should extract content from message.content', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Content from content',
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('Content from content')).toBeInTheDocument();
    });

    it('should prefer data over content', () => {
      const msg = {
        id: '1',
        sender: 'user',
        data: 'Data priority',
        content: 'Content secondary',
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('Data priority')).toBeInTheDocument();
    });

    it('should handle empty content', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: '',
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      // Should still render wrapper
      expect(screen.getByTestId('mention-text')).toBeInTheDocument();
    });
  });

  describe('Error message rendering', () => {
    it('should render error state for agent messages', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'Error occurred',
        error: true,
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('alert-icon')).toBeInTheDocument();
      expect(screen.getByText('Error occurred')).toBeInTheDocument();
    });

    it('should apply error styling', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'Error message',
        error: true,
      };

      render(<ChatMessageItem message={msg} />);

      // Error UI should render alert icon and message content
      expect(screen.getByTestId('alert-icon')).toBeInTheDocument();
      expect(screen.getByText('Error message')).toBeInTheDocument();
    });

    it('should render error with empty content when content is not string', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: { nested: 'object' },
        error: true,
      };

      render(<ChatMessageItem message={msg} />);

      // When error is true but content resolves to empty string, should show error UI
      expect(screen.getByTestId('alert-icon')).toBeInTheDocument();
    });
  });

  describe('Document preview rendering', () => {
    it('should render DocumentPreview for agent messages with document data', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'text ---DOCUMENT_WITH_DATA--- more text',
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('document-preview')).toBeInTheDocument();
    });

    it('should call onDocumentDownload callback', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'text ---DOCUMENT_WITH_DATA--- more text',
      };

      render(<ChatMessageItem message={msg} />);

      const downloadBtn = screen.getByRole('button', { name: /download/i });
      fireEvent.click(downloadBtn);

      expect(downloadPdf).toHaveBeenCalled();
    });

    it('should pass merged metadata to onDocumentDownload callback', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'text ---DOCUMENT_WITH_DATA--- more text',
        metadata: { source: 'chat', version: 2 },
      };

      render(<ChatMessageItem message={msg} />);

      fireEvent.click(screen.getByRole('button', { name: /download/i }));

      expect(downloadPdf).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.anything(),
        expect.stringContaining('test')
      );
    });

    it('should call onDocumentPreview callback', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'text ---DOCUMENT_WITH_DATA--- more text',
      };

      render(<ChatMessageItem message={msg} />);

      const previewBtn = screen.getByRole('button', { name: /preview/i });
      fireEvent.click(previewBtn);

      expect(dispatchSpy).toHaveBeenCalled();
      expect(openDocumentPreview).toHaveBeenCalled();
    });

    it('collapses expanded agent chat when opening a generated document preview', () => {
      hoistedMocks.isFullWidthMock = true;
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'text ---DOCUMENT_WITH_DATA--- more text',
      };

      render(
        <SourcesPanelContext.Provider value={vi.fn()}>
          <ChatMessageItem message={msg} />
        </SourcesPanelContext.Provider>
      );

      fireEvent.click(screen.getByRole('button', { name: /preview/i }));

      expect(openDocumentPreview).toHaveBeenCalled();
      expect(hoistedMocks.closePanMock).toHaveBeenCalledTimes(1);
    });

    it('should show document unavailable warning with markers but no data', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'Some text with ---UNAVAILABLE_DOCUMENT--- markers',
      };

      render(<ChatMessageItem message={msg} />);

      // Should show fallback UI for document markers without valid data
      expect(screen.getByText('Document preview unavailable')).toBeInTheDocument();
    });
  });

  describe('File attachments', () => {
    it('should render file attachments for user messages', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Check this file',
        fileAttachments: [{ id: 'f1', name: 'document.pdf', size: 1024, type: 'application/pdf' }],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('file-preview-thumbnail')).toBeInTheDocument();
      expect(screen.getByText('document.pdf')).toBeInTheDocument();
    });

    it('should pass persisted attachment data to refreshed file thumbnails', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Check this file',
        fileAttachments: [
          {
            id: 'f1',
            name: 'document.pdf',
            size: 1024,
            type: 'application/pdf',
            data: 'data:application/pdf;base64,JVBERi0x',
            preview: 'pdf-preview',
          },
        ],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('file-preview-thumbnail')).toHaveAttribute(
        'data-file-data',
        'data:application/pdf;base64,JVBERi0x'
      );
      expect(screen.getByTestId('file-preview-thumbnail')).toHaveAttribute(
        'data-file-preview',
        'pdf-preview'
      );
    });

    it('should delegate user attachment preview to the parent handler when provided', () => {
      const onFileAttachmentClick = vi.fn();
      const fileAttachment = {
        id: 'f1',
        name: 'document.pdf',
        size: 1024,
        type: 'application/pdf',
        data: 'data:application/pdf;base64,JVBERi0x',
      };
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Check this file',
        fileAttachments: [fileAttachment],
      };

      render(<ChatMessageItem message={msg} onFileAttachmentClick={onFileAttachmentClick} />);

      fireEvent.click(screen.getByRole('button', { name: /open attachment document\.pdf/i }));

      expect(onFileAttachmentClick).toHaveBeenCalledWith(fileAttachment);
      expect(openDocumentPreview).not.toHaveBeenCalled();
    });

    it('collapses expanded agent chat when opening a user attachment preview', async () => {
      hoistedMocks.isFullWidthMock = true;
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Check this file',
        fileAttachments: [
          {
            id: 'f1',
            name: 'document.pdf',
            size: 1024,
            type: 'application/pdf',
            data: 'data:application/pdf;base64,JVBERi0x',
          },
        ],
      };

      render(
        <SourcesPanelContext.Provider value={vi.fn()}>
          <ChatMessageItem message={msg} />
        </SourcesPanelContext.Provider>
      );

      fireEvent.click(screen.getByRole('button', { name: /open attachment document\.pdf/i }));

      await waitFor(() => {
        expect(openDocumentPreview).toHaveBeenCalled();
      });
      expect(hoistedMocks.closePanMock).toHaveBeenCalledTimes(1);
    });

    it('should preserve agent and skill badges on sent messages with attachments', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: '/Agent One $Skill One Check this file',
        metadata: {
          attachedAgentName: 'Agent One',
          skillNames: ['Skill One'],
          originalContent: 'Check this file',
        },
        fileAttachments: [{ id: 'f1', name: 'document.pdf', size: 1024, type: 'application/pdf' }],
      };

      render(<ChatMessageItem message={msg} />);

      expect(JSON.parse(screen.getByTestId('mention-text').dataset.badgeMentions)).toEqual([
        { displayLabel: 'Agent One', label: '/Agent One', type: 'agent' },
        { displayLabel: 'Skill One', label: '$Skill One', type: 'skill' },
      ]);
      expect(screen.getByTestId('file-preview-thumbnail')).toBeInTheDocument();
    });

    it('should handle multiple file attachments', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Multiple files',
        fileAttachments: [
          { id: 'f1', name: 'file1.pdf', size: 1024, type: 'application/pdf' },
          { id: 'f2', name: 'file2.docx', size: 2048 },
        ],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('file1.pdf')).toBeInTheDocument();
      expect(screen.getByText('file2.docx')).toBeInTheDocument();
    });

    it('should not render file attachments for agent messages', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'Text response',
        fileAttachments: [{ id: 'f1', name: 'file.pdf' }],
      };

      render(<ChatMessageItem message={msg} />);

      // File attachments should not be rendered for agent
      const mentions = screen.queryAllByTestId('file-preview-thumbnail');
      expect(mentions.length).toBe(0);
    });

    it('should not render user text bubble for whitespace-only content with attachments', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: '   ',
        fileAttachments: [{ id: 'f1', name: 'doc.pdf' }],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.queryByTestId('mention-text')).not.toBeInTheDocument();
      expect(screen.getByTestId('file-preview-thumbnail')).toBeInTheDocument();
    });

    it('should render fallback attachment fields when values are missing', () => {
      const msg = {
        id: 'missing-file-fields',
        sender: 'user',
        content: 'Attachment fallback',
        fileAttachments: [{ fileRefId: 'missing-ref' }],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('Unknown file')).toBeInTheDocument();
      expect(hoistedMocks.fileRegistryGetMock).toHaveBeenCalledWith('missing-ref');
    });

    it('should render attachment trigger as a focusable button', () => {
      const msg = {
        id: 'no-callback',
        sender: 'user',
        content: 'No callback',
        fileAttachments: [{ id: 'f1', name: 'x.pdf' }],
      };

      render(<ChatMessageItem message={msg} />);

      const trigger = screen.getByRole('button', { name: /open attachment/i });
      fireEvent.keyDown(trigger, { key: 'Enter' });
      fireEvent.keyDown(trigger, { key: ' ' });

      expect(screen.getByTestId('file-preview-thumbnail')).toBeInTheDocument();
    });

    it('should keep attachment trigger accessible for non-trigger keys', () => {
      const msg = {
        id: 'other-key',
        sender: 'user',
        content: 'Other key',
        fileAttachments: [{ id: 'f1', name: 'x.pdf' }],
      };

      render(<ChatMessageItem message={msg} />);

      const trigger = screen.getByRole('button', { name: /open attachment/i });
      fireEvent.keyDown(trigger, { key: 'Tab' });

      expect(screen.getByTestId('file-preview-thumbnail')).toBeInTheDocument();
    });
  });

  describe('Aborted messages', () => {
    it('should show abort info for user messages', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Stopped request',
        aborted: true,
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('Stopped generating')).toBeInTheDocument();
    });

    it('should not show abort info when aborted is false', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Normal message',
        aborted: false,
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.queryByText('Stopped generating')).not.toBeInTheDocument();
    });
  });

  describe('Flow notifications', () => {
    it('should not show actions for flow-notification models', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        model: 'flow-notification',
        data: 'Step 1 complete',
      };

      render(<ChatMessageItem message={msg} showActions={true} onRetry={vi.fn()} />);

      expect(screen.getByText('Step 1 complete')).toBeInTheDocument();
      expect(screen.queryByTestId('message-action-bar')).not.toBeInTheDocument();
    });

    it('should route flow model to the agent renderer', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        model: 'flow',
        content: 'Process complete',
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByText('Process complete')).toBeInTheDocument();
      expect(screen.queryByTestId('message-action-bar')).not.toBeInTheDocument();
    });
  });

  describe('Vault keys integration', () => {
    it('should pass vaultKeys to MentionText', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: '/USERNAME /EMAIL',
        fileAttachments: [],
      };
      const vaultKeys = ['USERNAME', 'EMAIL'];

      render(<ChatMessageItem message={msg} vaultKeys={vaultKeys} />);

      expect(screen.getByTestId('mention-text')).toBeInTheDocument();
      expect(JSON.parse(screen.getByTestId('mention-text').dataset.vaultKeys)).toEqual(vaultKeys);
    });

    it('should use empty vaultKeys by default', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Test message',
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('mention-text')).toBeInTheDocument();
    });
  });

  describe('Attachment badge integration', () => {
    it('passes selected agent and skill labels to MentionText for user bubbles', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: '/Policy Agent /Skill One /Skill Two Summarize this',
        metadata: {
          attachedAgentName: 'Policy Agent',
          skillNames: ['Skill One', 'Skill Two'],
        },
      };

      render(<ChatMessageItem message={msg} />);

      expect(JSON.parse(screen.getByTestId('mention-text').dataset.badgeMentions)).toEqual([
        { displayLabel: 'Policy Agent', label: '/Policy Agent', type: 'agent' },
        { displayLabel: 'Skill One', label: '/Skill One', type: 'skill' },
        { displayLabel: 'Skill Two', label: '/Skill Two', type: 'skill' },
      ]);
    });

    it('passes dollar-selected skill metadata to MentionText for user bubbles', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: '$Skill One Summarize this',
        metadata: {
          skills: [{ id: 'skill-1', name: 'Skill One' }],
        },
      };

      render(<ChatMessageItem message={msg} />);

      expect(JSON.parse(screen.getByTestId('mention-text').dataset.badgeMentions)).toEqual([
        { displayLabel: 'Skill One', label: '$Skill One', type: 'skill' },
      ]);
    });
  });

  describe('Metadata handling', () => {
    it('should merge metadata into document data', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'text ---DOCUMENT_WITH_DATA--- data',
        metadata: { custom: 'value' },
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('document-preview')).toBeInTheDocument();
    });
  });

  describe('Animation', () => {
    it('should include slide and fade animations', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Animated message',
        fileAttachments: [],
      };

      const { container } = render(<ChatMessageItem message={msg} />);

      const wrapper = container.querySelector('.animate-in');
      expect(wrapper).toBeInTheDocument();
    });
  });

  describe('Edge cases', () => {
    it('should handle undefined message fields gracefully', () => {
      const msg = {
        id: '1',
        sender: 'user',
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('mention-text')).toBeInTheDocument();
    });

    it('should handle null callbacks', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Test',
        fileAttachments: [],
      };

      render(
        <ChatMessageItem
          message={msg}
          onDocumentDownload={null}
          onDocumentPreview={null}
          onFileAttachmentClick={null}
          onEdit={null}
          onRetry={null}
          onShare={null}
        />
      );

      expect(screen.getByTestId('mention-text')).toBeInTheDocument();
    });

    it('should handle isStreaming flag', () => {
      const msg = {
        id: '1',
        sender: 'agent',
        content: 'Streaming content',
      };

      const { rerender } = render(<ChatMessageItem message={msg} isStreaming={true} />);

      expect(screen.getByTestId('streamdown')).toBeInTheDocument();

      rerender(<ChatMessageItem message={msg} isStreaming={false} />);

      expect(screen.getByTestId('streamdown')).toBeInTheDocument();
    });

    it('should handle very long messages', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'A'.repeat(10000),
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('mention-text')).toBeInTheDocument();
    });

    it('should handle special characters in content', () => {
      const msg = {
        id: '1',
        sender: 'user',
        content: 'Special chars: <>&"\'\n\t',
        fileAttachments: [],
      };

      render(<ChatMessageItem message={msg} />);

      expect(screen.getByTestId('mention-text')).toBeInTheDocument();
    });
  });
});
