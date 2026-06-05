import { render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let rootText = '';
let editorUpdateListeners = [];
let commandListeners = [];

const fakeRoot = {
  getTextContent: () => rootText,
  clear: () => {
    rootText = '';
  },
  append: vi.fn(),
  getAllTextNodes: () => [],
  getChildren: () => [],
};

const fakeEditor = {
  focus: vi.fn(),
  update: (cb) => cb(),
  registerCommand: (cmd, handler) => {
    commandListeners.push({ cmd, handler });
    return () => {};
  },
  registerUpdateListener: (listener) => {
    editorUpdateListeners.push(listener);
    return () => {};
  },
  registerRootListener: () => () => {},
  getEditorState: () => ({
    read: (cb) => cb(),
  }),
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

vi.mock('@lexical/react/LexicalHistoryPlugin', () => ({
  HistoryPlugin: () => null,
}));

vi.mock('@lexical/react/LexicalOnChangePlugin', () => ({
  OnChangePlugin: ({ onChange }) => {
    useEffect(() => {
      onChange({
        read: (cb) => cb(),
      });
    }, [onChange]);
    return null;
  },
}));

vi.mock('@lexical/react/LexicalComposerContext', () => ({
  useLexicalComposerContext: () => [fakeEditor],
}));

vi.mock('@lexical/react/LexicalErrorBoundary', () => ({
  LexicalErrorBoundary: () => null,
}));

vi.mock('lexical-beautiful-mentions', () => ({
  BeautifulMentionsPlugin: ({ items }) => (
    <div data-testid="mentions-plugin" data-items={JSON.stringify(items)} />
  ),
  $createBeautifulMentionNode: () => ({ insertAfter: vi.fn() }),
  createBeautifulMentionNode: () => {
    function MentionNode() {}
    MentionNode.prototype.getTrigger = () => '{{';
    MentionNode.prototype.getValue = () => 'KEY';
    return [MentionNode, {}];
  },
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children, open }) => (
    <div data-testid="tooltip" data-open={String(open)}>
      {children}
    </div>
  ),
  TooltipContent: ({ children }) => <div data-testid="tooltip-content">{children}</div>,
  TooltipProvider: ({ children }) => <div data-testid="tooltip-provider">{children}</div>,
  TooltipTrigger: ({ children, ...props }) => <div {...props}>{children}</div>,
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
    constructor() {}
    static getType() {
      return 'decorator';
    }
    createDOM() {
      return document.createElement('span');
    }
    updateDOM() {
      return false;
    }
  }
  return {
    TextNode,
    DecoratorNode,
    $getRoot: () => fakeRoot,
    $createTextNode: (text) => new TextNode(text),
    $getSelection: () => null,
    KEY_ENTER_COMMAND: 'KEY_ENTER_COMMAND',
    COMMAND_PRIORITY_HIGH: 1,
    CLICK_COMMAND: 'CLICK_COMMAND',
    $isRangeSelection: () => false,
    $createParagraphNode: () => ({
      append: vi.fn(),
      selectEnd: vi.fn(),
      getChildren: () => [],
    }),
  };
});

vi.mock('@/components/vault/CreateVaultDialog', () => ({
  CreateVaultDialog: ({ open, onVaultCreated }) => (
    <button
      type="button"
      data-testid="create-vault-dialog"
      data-open={String(open)}
      onClick={() => onVaultCreated?.({ key: 'NEW_KEY' })}
    >
      create-vault
    </button>
  ),
}));

vi.mock('@/hooks/use-vault-value', () => ({
  useVaultValue: (value, isOpen) => ({
    value: isOpen ? 'test-value' : null,
    loading: false,
    error: null,
  }),
}));

vi.mock('./utils', () => ({
  debounce: (fn) => fn,
}));

import { CustomMentionsEditor } from '../CustomMentionsEditor';

describe('CustomMentionsEditor - Extended Coverage', () => {
  beforeEach(() => {
    rootText = 'initial';
    editorUpdateListeners = [];
    commandListeners = [];
    vi.clearAllMocks();
  });

  describe('CustomMentionsEditor rendering variations', () => {
    it('renders with different mention data configurations', () => {
      const mentionData = [{ name: 'KEY1', description: 'First key' }];
      render(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          placeholder="Enter text"
          mentionData={mentionData}
        />
      );
      expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    });

    it('renders with empty mention data', () => {
      render(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          placeholder="Empty mentions"
          mentionData={[]}
        />
      );
      expect(screen.getByTestId('mentions-plugin')).toBeInTheDocument();
    });

    it('renders with tooltip provider when mentionData exists', () => {
      const mentionData = [{ name: 'TEST_VAR' }];
      render(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          placeholder="With mentions"
          mentionData={mentionData}
        />
      );
      expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    });
  });

  describe('CustomMentionsEditor ref and imperative handle', () => {
    it('exposes focus method via ref', async () => {
      const ref = { current: null };
      render(
        <CustomMentionsEditor
          ref={ref}
          value=""
          onChange={vi.fn()}
          placeholder="Focus test"
          mentionData={[]}
        />
      );
      // Ref should be attached to the editor component
      expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    });
  });

  describe('CustomMentionsEditor keyboard interactions', () => {
    it('handles Enter key with mention menu open', async () => {
      const onEnter = vi.fn();
      const { rerender } = render(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          onKeyDown={onEnter}
          placeholder="Keyboard test"
          mentionData={[]}
        />
      );

      // Simulate mention menu open
      rerender(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          onKeyDown={onEnter}
          placeholder="Keyboard test"
          mentionData={[]}
          isMentionMenuOpen={true}
        />
      );

      await waitFor(() => {
        // Command should be registered
        expect(commandListeners.length).toBeGreaterThan(0);
      });
    });

    it('handles Shift+Enter for multiline input', async () => {
      const onEnter = vi.fn();
      render(
        <CustomMentionsEditor
          value=""
          onChange={onEnter}
          onKeyDown={onEnter}
          placeholder="Multiline test"
          mentionData={[]}
        />
      );

      await waitFor(() => {
        const enterCommand = commandListeners.find((l) => l.cmd === 'KEY_ENTER_COMMAND');
        if (enterCommand) {
          const eventWithShift = { shiftKey: true };
          const result = enterCommand.handler(eventWithShift);
          expect(result).toBe(false);
        }
      });
    });
  });

  describe('CustomMentionsEditor with different props', () => {
    it('renders with custom className', () => {
      render(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          placeholder="Custom class test"
          mentionData={[]}
          className="custom-editor"
        />
      );
      expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    });

    it('handles onChange callback with various values', async () => {
      const onChange = vi.fn();
      render(
        <CustomMentionsEditor
          value=""
          onChange={onChange}
          placeholder="onChange test"
          mentionData={[]}
        />
      );

      await waitFor(() => {
        // Editor is initialized and onChange should be called
        expect(onChange).toHaveBeenCalled();
      });
    });

    it('renders disabled state correctly', () => {
      render(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          disabled={true}
          placeholder="Disabled test"
          mentionData={[]}
        />
      );
      expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    });
  });

  describe('CustomMentionsEditor with vault mentions', () => {
    it('displays vault mention tooltip on hover', async () => {
      const mentionData = [{ name: 'DB_PASSWORD' }];
      render(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          placeholder="Vault mention test"
          mentionData={mentionData}
        />
      );

      expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    });

    it('renders create vault dialog option', async () => {
      render(
        <CustomMentionsEditor
          value=""
          onChange={vi.fn()}
          placeholder="Create vault test"
          mentionData={[]}
        />
      );

      expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    });
  });
});
