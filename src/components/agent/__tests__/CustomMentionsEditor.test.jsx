import { useEffect } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let rootText = '';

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
  BeautifulMentionsPlugin: () => <div data-testid="mentions-plugin" />,
  $createBeautifulMentionNode: () => ({ insertAfter: vi.fn() }),
  createBeautifulMentionNode: () => {
    function MentionNode() {}
    MentionNode.prototype.getTrigger = () => '{{';
    MentionNode.prototype.getValue = () => 'KEY';
    return [MentionNode, {}];
  },
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
  TooltipProvider: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <>{children}</>,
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
    KEY_ENTER_COMMAND: 'KEY_ENTER_COMMAND',
    KEY_ESCAPE_COMMAND: 'KEY_ESCAPE_COMMAND',
    KEY_ARROW_DOWN_COMMAND: 'KEY_ARROW_DOWN_COMMAND',
    KEY_ARROW_UP_COMMAND: 'KEY_ARROW_UP_COMMAND',
    COMMAND_PRIORITY_HIGH: 1,
    COMMAND_PRIORITY_CRITICAL: 4,
    CLICK_COMMAND: 'CLICK_COMMAND',
    $isRangeSelection: () => false,
    $createParagraphNode: () => ({ append: vi.fn(), selectEnd: vi.fn(), getChildren: () => [] }),
  };
});

vi.mock('@/services/userService', () => ({
  searchUsers: vi.fn().mockResolvedValue([]),
}));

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
  useVaultValue: () => ({ value: null, loading: false, error: null }),
}));

import {
  CustomMentionsEditor,
  SlashPickerDropdown,
  getBoundedPickerIndex,
} from '../CustomMentionsEditor';

describe('CustomMentionsEditor', () => {
  beforeEach(() => {
    rootText = 'initial';
    vi.clearAllMocks();
  });

  it('renders placeholder, composer, and mentions plugin', () => {
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        placeholder="Type your message"
        mentionData={[]}
      />
    );

    expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    expect(screen.getByText('Type your message')).toBeInTheDocument();
    expect(screen.getByTestId('mentions-plugin')).toBeInTheDocument();
  });

  it('calls onChange with editor text content and supports disabled mode', async () => {
    const onChange = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={onChange}
        disabled
        placeholder="Disabled"
        mentionData={[]}
        testId="content-editable"
      />
    );

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith({ target: { value: 'initial' } });
    });

    const editable = screen.getByTestId('content-editable');
    expect(editable).toHaveAttribute('aria-disabled', 'true');
    expect(editable).toHaveAttribute('tabIndex', '-1');
  });

  it('accepts mention data and vault-created callback path', () => {
    const onVaultCreated = vi.fn();
    render(
      <CustomMentionsEditor
        value="{{KEY}}"
        onChange={vi.fn()}
        mentionData={[{ id: 'k1', value: 'KEY', display: 'KEY' }]}
        mentionTriggers={['/', '{{']}
        onVaultCreated={onVaultCreated}
      />
    );

    fireEvent.click(screen.getByTestId('create-vault-dialog'));
    expect(onVaultCreated).toHaveBeenCalledWith({ key: 'NEW_KEY' });
  });

  it('shows the slash picker restriction banner only after a category has loaded', () => {
    const options = [{ id: 'agent-1', name: 'Agent One', optionType: 'agent' }];
    const bannerText = /You can select either an agent or skills but cannot select both/i;
    const { rerender } = render(
      <SlashPickerDropdown
        options={options}
        activeIndex={0}
        onSelect={vi.fn()}
        isLoading
        showRestrictionBanner={false}
      />
    );

    expect(screen.queryByText(bannerText)).not.toBeInTheDocument();

    rerender(
      <SlashPickerDropdown
        options={options}
        activeIndex={0}
        onSelect={vi.fn()}
        isLoading
        showRestrictionBanner
      />
    );

    expect(screen.getByText(bannerText)).toBeInTheDocument();
  });

  it('scrolls the active slash picker option into view when keyboard navigation changes it', () => {
    const scrollIntoView = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
    const options = [
      { id: 'agent-1', name: 'Agent One', optionType: 'agent' },
      { id: 'agent-2', name: 'Agent Two', optionType: 'agent' },
      { id: 'skill-1', name: 'Skill One', optionType: 'skill' },
    ];

    const { rerender } = render(
      <SlashPickerDropdown
        options={options}
        activeIndex={0}
        onSelect={vi.fn()}
        isLoading={false}
        showRestrictionBanner
      />
    );
    scrollIntoView.mockClear();

    rerender(
      <SlashPickerDropdown
        options={options}
        activeIndex={2}
        onSelect={vi.fn()}
        isLoading={false}
        showRestrictionBanner
      />
    );

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('keeps slash picker keyboard navigation inside list boundaries', () => {
    expect(getBoundedPickerIndex(0, -1, 3)).toBe(0);
    expect(getBoundedPickerIndex(0, 1, 3)).toBe(1);
    expect(getBoundedPickerIndex(2, 1, 3)).toBe(2);
    expect(getBoundedPickerIndex(2, -1, 3)).toBe(1);
    expect(getBoundedPickerIndex(5, 0, 3)).toBe(2);
    expect(getBoundedPickerIndex(0, 1, 0)).toBe(0);
  });
});
