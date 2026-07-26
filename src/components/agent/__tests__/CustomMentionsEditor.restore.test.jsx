import { useEffect } from 'react';
import { render, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Lexical is mocked so the value-sync rebuild is observable: $getRoot returns a
// fake root whose append is a spy, and every paragraph created carries its own
// append spy. That lets us assert which mention nodes the restore path seeds.
// ---------------------------------------------------------------------------
let rootText = '';

const fakeRoot = {
  getTextContent: () => rootText,
  clear: vi.fn(() => {
    rootText = '';
  }),
  append: vi.fn(),
  getAllTextNodes: () => [],
  getChildren: () => [],
};

const fakeEditor = {
  focus: vi.fn(),
  update: (cb) => cb(),
  registerCommand: () => () => {},
  registerUpdateListener: () => () => {},
  registerRootListener: () => () => {},
  registerNodeTransform: () => () => {},
};

vi.mock('@lexical/react/LexicalComposer', () => ({
  LexicalComposer: ({ children }) => <div data-testid="lexical-composer">{children}</div>,
}));
vi.mock('@lexical/react/LexicalContentEditable', () => ({
  ContentEditable: (props) => <div data-testid="content-editable" {...props} />,
}));
vi.mock('@lexical/react/LexicalPlainTextPlugin', () => ({
  PlainTextPlugin: ({ contentEditable, placeholder }) => (
    <div>
      {contentEditable}
      {placeholder}
    </div>
  ),
}));
vi.mock('@lexical/react/LexicalHistoryPlugin', () => ({ HistoryPlugin: () => null }));
vi.mock('@lexical/react/LexicalOnChangePlugin', () => ({
  OnChangePlugin: ({ onChange }) => {
    useEffect(() => {
      onChange({ read: (cb) => cb() });
    }, [onChange]);
    return null;
  },
}));
vi.mock('@lexical/react/LexicalComposerContext', () => ({
  useLexicalComposerContext: () => [fakeEditor],
}));
vi.mock('@lexical/react/LexicalErrorBoundary', () => ({ LexicalErrorBoundary: () => null }));

vi.mock('lexical-beautiful-mentions', () => ({
  BeautifulMentionsPlugin: () => <div data-testid="mentions-plugin" />,
  $createBeautifulMentionNode: () => ({ insertAfter: vi.fn() }),
  createBeautifulMentionNode: () => {
    function MentionNode() {}
    MentionNode.prototype.getTrigger = () => '{{';
    MentionNode.prototype.getValue = () => 'KEY';
    return [MentionNode, {}];
  },
}));

vi.mock('lexical', () => {
  class TextNode {
    constructor(text) {
      this.__text = text;
    }
    getTextContent() {
      return this.__text;
    }
    setTextContent(t) {
      this.__text = t;
    }
    insertAfter() {}
    replace() {}
    getKey() {
      return 'node-1';
    }
  }
  class DecoratorNode {
    constructor(key) {
      this.__key = key;
    }
    exportJSON() {
      return {};
    }
  }
  return {
    TextNode,
    DecoratorNode,
    $getRoot: () => fakeRoot,
    $createTextNode: (text) => new TextNode(text),
    $getSelection: () => null,
    $nodesOfType: () => [],
    $isRangeSelection: () => false,
    $createParagraphNode: () => ({ append: vi.fn(), selectEnd: vi.fn(), getChildren: () => [] }),
    KEY_ENTER_COMMAND: 'KEY_ENTER_COMMAND',
    KEY_ESCAPE_COMMAND: 'KEY_ESCAPE_COMMAND',
    KEY_ARROW_DOWN_COMMAND: 'KEY_ARROW_DOWN_COMMAND',
    KEY_ARROW_UP_COMMAND: 'KEY_ARROW_UP_COMMAND',
    COMMAND_PRIORITY_HIGH: 1,
    COMMAND_PRIORITY_CRITICAL: 4,
    CLICK_COMMAND: 'CLICK_COMMAND',
  };
});

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
  TooltipProvider: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <>{children}</>,
}));

vi.mock('@/services/userService', () => ({
  searchUsers: vi.fn().mockResolvedValue([]),
}));

// AtMentionPlugin pulls the user list via react-query; stub it so the editor
// renders without a QueryClientProvider in this unit test.
vi.mock('@/hooks/useUserSearch', () => ({
  useUserSearch: () => ({ users: [], isLoading: false, error: null }),
}));

vi.mock('@/components/vault/CreateVaultDialog', () => ({
  CreateVaultDialog: () => <div data-testid="create-vault-dialog" />,
}));

vi.mock('@/hooks/use-vault-value', () => ({
  useVaultValue: () => ({ value: null, loading: false, error: null }),
}));

import { CustomMentionsEditor } from '../CustomMentionsEditor';

// The last paragraph handed to root.append is the rebuilt content; return the
// mention nodes appended to it.
const appendedNodes = () => {
  const paragraph = fakeRoot.append.mock.calls.at(-1)?.[0];
  return (paragraph?.append?.mock?.calls ?? []).map((call) => call[0]);
};

describe('CustomMentionsEditor mention restore', () => {
  beforeEach(() => {
    rootText = '';
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rebuilds the agent chip from a restore token even when the text is unchanged', () => {
    // rootText equals the value — without a restore this hits the "text unchanged"
    // early return and never rebuilds.
    rootText = 'do the thing';
    render(
      <CustomMentionsEditor
        value="do the thing"
        onChange={vi.fn()}
        mentionData={[]}
        mentionTriggers={['/']}
        mentionRestore={{ token: 1, agent: { id: 'agent-1', name: 'Agent One' }, skills: [] }}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });

    expect(fakeRoot.clear).toHaveBeenCalled();
    expect(appendedNodes().some((node) => node?.__name === 'Agent One')).toBe(true);
  });

  it('seeds the agent chip from a restore token even when the restored text is empty', () => {
    rootText = 'previous text';
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        mentionData={[]}
        mentionTriggers={['/']}
        mentionRestore={{ token: 2, agent: { id: 'agent-9', name: 'Solo Agent' }, skills: [] }}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });

    expect(appendedNodes().some((node) => node?.__name === 'Solo Agent')).toBe(true);
  });

  it('rebuilds skill chips from a restore token', () => {
    rootText = 'summarise';
    render(
      <CustomMentionsEditor
        value="summarise"
        onChange={vi.fn()}
        mentionData={[]}
        mentionTriggers={['$']}
        mentionRestore={{
          token: 3,
          agent: null,
          skills: [{ id: 'skill-1', name: 'Skill One' }],
        }}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });

    expect(appendedNodes().some((node) => node?.__name === 'Skill One')).toBe(true);
  });

  it('does not seed chips on an ordinary value change (no restore token)', () => {
    rootText = 'hello world';
    render(
      <CustomMentionsEditor
        value="hello world"
        onChange={vi.fn()}
        mentionData={[]}
        mentionTriggers={['/']}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });

    // Text unchanged and no restore → the early return fires, nothing is rebuilt.
    expect(fakeRoot.clear).not.toHaveBeenCalled();
  });
});
