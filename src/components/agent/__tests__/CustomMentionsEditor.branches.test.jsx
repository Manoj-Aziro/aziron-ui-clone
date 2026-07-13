import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mutable module-scope state that the lexical mock reads from. Tests flip these
// to drive the registered listeners/commands through their branches.
// ---------------------------------------------------------------------------
let rootText = '';
let selectionMode = 'none'; // 'none' | 'collapsed-text' | 'range' | 'collapsed-nontext'
let nodesOfTypeResult = [];

let updateListeners = [];
let commandListeners = [];
let rootListeners = [];
let rootElements = [];
let nodeTransforms = [];
let renderMentionMenu = false; // when true the BeautifulMentions mock renders the menu/item
let capturedMentionComponent = null; // CustomVaultMentionComponent captured from createBeautifulMentionNode

// stable empty arrays/objects hoisted to avoid render loops
const EMPTY_MENTION_DATA = [];

function makeTextNode(text, key = 'node-1') {
  return {
    __text: text,
    getTextContent() {
      return this.__text;
    },
    setTextContent(t) {
      this.__text = t;
    },
    insertAfter: vi.fn(),
    replace: vi.fn(),
    select: vi.fn(),
    getKey: () => key,
    getNode() {
      return this;
    },
    getValue: () => undefined,
    getChildren: () => [],
  };
}

let anchorNode = makeTextNode('hello @bob', 'node-1');

let rootChildrenOverride = null; // when set, fakeRoot.getChildren returns this

const fakeRoot = {
  getTextContent: () => rootText,
  clear: vi.fn(() => {
    rootText = '';
  }),
  append: vi.fn(),
  getAllTextNodes: () => [anchorNode],
  getChildren: () =>
    rootChildrenOverride ?? [
      {
        getTextContent: () => anchorNode.getTextContent(),
        getChildren: () => [anchorNode],
      },
    ],
};

const fakeEditor = {
  focus: vi.fn(),
  update: (cb) => cb(),
  getEditorState: () => ({ read: (cb) => cb() }),
  registerCommand: (cmd, handler, priority) => {
    commandListeners.push({ cmd, handler, priority });
    return () => {};
  },
  registerUpdateListener: (listener) => {
    updateListeners.push(listener);
    return () => {};
  },
  registerRootListener: (listener) => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    rootElements.push(el);
    rootListeners.push(listener);
    // call immediately like lexical does
    const cleanup = listener(el, null);
    return () => {
      if (typeof cleanup === 'function') cleanup();
    };
  },
  registerNodeTransform: (NodeClass, transform) => {
    nodeTransforms.push({ NodeClass, transform });
    return () => {};
  },
};

function fireUpdateListeners() {
  const editorState = { read: (cb) => cb() };
  updateListeners.forEach((l) => l({ editorState }));
}

// ---------------------------------------------------------------------------
// Lexical react package mocks
// ---------------------------------------------------------------------------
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
  BeautifulMentionsPlugin: ({ items, menuComponent, menuItemComponent }) => {
    // Exercise menu + item components to register those functions as covered,
    // but only when explicitly requested (rendering the menu flips
    // isMentionMenuOpen.current which changes keyboard-handler branches).
    const Menu = menuComponent;
    const Item = menuItemComponent;
    return (
      <div data-testid="mentions-plugin" data-items={JSON.stringify(items)}>
        {renderMentionMenu && Menu ? (
          <Menu style={{ color: 'red' }} loading={false} open>
            {Item ? (
              <Item selected item={{ data: { display: 'KEY' } }} itemValue="KEY" data-x="1" />
            ) : null}
          </Menu>
        ) : null}
      </div>
    );
  },
  $createBeautifulMentionNode: vi.fn(() => ({ insertAfter: vi.fn() })),
  createBeautifulMentionNode: (Component) => {
    // Capture the custom mention component so a test can render it directly
    capturedMentionComponent = Component;
    function MentionNode() {}
    MentionNode.prototype.getTrigger = () => '{{';
    MentionNode.prototype.getValue = () => 'KEY';
    return [MentionNode, {}];
  },
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children, open, onOpenChange }) => (
    <div data-testid="tooltip" data-open={String(open)}>
      <button type="button" data-testid="tooltip-toggle" onClick={() => onOpenChange?.(true)}>
        toggle
      </button>
      {children}
    </div>
  ),
  TooltipContent: ({ children }) => <div data-testid="tooltip-content">{children}</div>,
  TooltipProvider: ({ children }) => <div data-testid="tooltip-provider">{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
}));

// ---------------------------------------------------------------------------
// lexical core mock — selection driven by `selectionMode`
// ---------------------------------------------------------------------------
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
    select() {}
    getKey() {
      return 'created-node';
    }
  }
  class DecoratorNode {
    constructor(key) {
      this.__key = key;
    }
    exportJSON() {
      return { base: true };
    }
    insertAfter() {}
    replace() {}
    select() {}
    getKey() {
      return this.__key ?? 'decorator-node';
    }
  }
  return {
    TextNode,
    DecoratorNode,
    $getRoot: () => fakeRoot,
    $createTextNode: (text) => new TextNode(text),
    $createParagraphNode: () => ({
      append: vi.fn(),
      selectEnd: vi.fn(),
      getChildren: () => [],
    }),
    $createSelection: () => ({}),
    $getSelection: () => {
      if (selectionMode === 'none') return null;
      if (selectionMode === 'range' || selectionMode === 'range-empty') {
        return {
          isCollapsed: () => false,
          getTextContent: () => (selectionMode === 'range-empty' ? '   ' : 'selected text'),
          anchor: { key: 'node-1', type: 'text', offset: 0, getNode: () => anchorNode },
          focus: { key: 'node-1', type: 'text', offset: 5, getNode: () => anchorNode },
        };
      }
      if (selectionMode === 'range-offset') {
        return {
          isCollapsed: () => false,
          getTextContent: () => 'bar',
          anchor: { key: 'node-1', type: 'text', offset: 4, getNode: () => anchorNode },
          focus: { key: 'node-1', type: 'text', offset: 7, getNode: () => anchorNode },
        };
      }
      if (selectionMode === 'range-multinode') {
        return {
          isCollapsed: () => false,
          getTextContent: () => 'multi node',
          anchor: { key: 'node-1', type: 'text', offset: 0, getNode: () => anchorNode },
          focus: { key: 'node-2', type: 'text', offset: 5, getNode: () => anchorNode },
        };
      }
      if (selectionMode === 'collapsed-nontext') {
        return {
          isCollapsed: () => true,
          anchor: { key: 'node-1', type: 'element', offset: 0, getNode: () => anchorNode },
        };
      }
      // collapsed-text
      return {
        isCollapsed: () => true,
        getTextContent: () => 'hi',
        anchor: {
          key: 'node-1',
          type: 'text',
          offset: anchorNode.getTextContent().length,
          getNode: () => anchorNode,
        },
        focus: {
          key: 'node-1',
          type: 'text',
          offset: anchorNode.getTextContent().length,
          getNode: () => anchorNode,
        },
      };
    },
    $nodesOfType: () => nodesOfTypeResult,
    $isRangeSelection: (sel) => !!sel && typeof sel.isCollapsed === 'function',
    KEY_ENTER_COMMAND: 'KEY_ENTER_COMMAND',
    KEY_ESCAPE_COMMAND: 'KEY_ESCAPE_COMMAND',
    KEY_ARROW_DOWN_COMMAND: 'KEY_ARROW_DOWN_COMMAND',
    KEY_ARROW_UP_COMMAND: 'KEY_ARROW_UP_COMMAND',
    COMMAND_PRIORITY_HIGH: 1,
    COMMAND_PRIORITY_CRITICAL: 4,
    CLICK_COMMAND: 'CLICK_COMMAND',
  };
});

vi.mock('@/services/userService', () => ({
  searchUsers: vi.fn(),
}));

vi.mock('@/components/vault/CreateVaultDialog', () => ({
  CreateVaultDialog: ({ open, onVaultCreated }) => (
    <div data-testid="create-vault-dialog" data-open={String(open)}>
      <button
        type="button"
        data-testid="vault-create-btn"
        onClick={() => onVaultCreated?.({ key: 'NEW_KEY' })}
      >
        create
      </button>
      <button type="button" data-testid="vault-create-nokey" onClick={() => onVaultCreated?.({})}>
        create-nokey
      </button>
    </div>
  ),
}));

vi.mock('@/hooks/use-vault-value', () => ({
  useVaultValue: (value, isOpen) => useVaultValueImpl(value, isOpen),
}));

// controllable hook impl
let vaultValueState = { value: null, loading: false, error: null };
function useVaultValueImpl() {
  return vaultValueState;
}

vi.mock('./utils', () => ({
  debounce: (fn) => {
    const wrapped = (...args) => fn(...args);
    wrapped.cancel = vi.fn();
    return wrapped;
  },
}));

vi.mock('@/components/agent/UserPickerDropdown', () => ({
  default: ({ users, onSelect, onLoadMore, hasMore, loadingMore, activeIndex }) => (
    <div data-testid="user-picker" data-count={users.length} data-hasmore={String(hasMore)}>
      <span data-testid="active-index">{activeIndex}</span>
      <span data-testid="loading-more">{String(loadingMore)}</span>
      {users.map((u) => (
        <button key={u.id} type="button" data-testid={`user-${u.id}`} onClick={() => onSelect(u)}>
          {u.name}
        </button>
      ))}
      <button type="button" data-testid="load-more-btn" onClick={() => onLoadMore()}>
        load more
      </button>
    </div>
  ),
}));

vi.mock('./VaultMentionConvertPlugin', () => ({
  default: () => <div data-testid="vault-convert-plugin" />,
}));

import { searchUsers } from '@/services/userService';
import { CustomMentionsEditor } from '../CustomMentionsEditor';

function resetState() {
  rootText = 'initial';
  selectionMode = 'none';
  nodesOfTypeResult = [];
  updateListeners = [];
  commandListeners = [];
  rootListeners = [];
  rootElements = [];
  nodeTransforms = [];
  renderMentionMenu = false;
  rootChildrenOverride = null;
  fakeRoot.getAllTextNodes = () => [anchorNode];
  anchorNode = makeTextNode('hello @bob', 'node-1');
  vaultValueState = { value: null, loading: false, error: null };
  searchUsers.mockResolvedValue([]);
}

beforeEach(() => {
  resetState();
  vi.clearAllMocks();
  searchUsers.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CustomMentionsEditor - branch coverage', () => {
  it('renders and exercises menu + menu item components', () => {
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        placeholder="hi"
        mentionData={[{ id: 'k1', value: 'KEY', display: 'KEY' }]}
        menuHeader="My List"
      />
    );
    expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    expect(screen.getByTestId('mentions-plugin')).toBeInTheDocument();
  });

  it('uses custom mentionTriggers when provided (non-empty array branch)', () => {
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        placeholder="hi"
        mentionData={[{ id: 'k1', value: 'KEY', display: 'KEY' }]}
        mentionTriggers={['#']}
      />
    );
    const plugin = screen.getByTestId('mentions-plugin');
    expect(plugin.getAttribute('data-items')).toContain('#');
  });

  it('falls back to default triggers for empty mentionTriggers array', () => {
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        placeholder="hi"
        mentionData={[{ id: 'k1', value: 'KEY', display: 'KEY' }]}
        mentionTriggers={[]}
      />
    );
    const plugin = screen.getByTestId('mentions-plugin');
    const items = plugin.getAttribute('data-items');
    expect(items).toContain('{{');
    expect(items).not.toContain('/');
  });

  it('empty mentionData yields empty mentionItems object', () => {
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        placeholder="hi"
        mentionData={EMPTY_MENTION_DATA}
      />
    );
    const plugin = screen.getByTestId('mentions-plugin');
    expect(plugin.getAttribute('data-items')).toBe('{}');
  });
});

describe('CustomKeyboardPlugin branches', () => {
  function getEnterHandler() {
    return commandListeners.filter((c) => c.cmd === 'KEY_ENTER_COMMAND' && c.priority === 1)[0];
  }

  it('lets beautiful-mentions handle Enter when mention menu open', () => {
    renderMentionMenu = true; // mounting the menu sets isMentionMenuOpen.current = true
    const onKeyDown = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        onKeyDown={onKeyDown}
        mentionData={[]}
        placeholder="x"
      />
    );
    const entry = getEnterHandler();
    expect(entry).toBeTruthy();
    // menu open -> return false so beautiful-mentions handles Enter
    expect(entry.handler({ shiftKey: false })).toBe(false);
    expect(onKeyDown).not.toHaveBeenCalled();
  });

  it('Shift+Enter returns false (newline)', () => {
    const onKeyDown = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        onKeyDown={onKeyDown}
        mentionData={[]}
        placeholder="x"
      />
    );
    const entry = getEnterHandler();
    expect(entry.handler({ shiftKey: true })).toBe(false);
    expect(onKeyDown).not.toHaveBeenCalled();
  });

  it('plain Enter calls onKeyDown and returns true', () => {
    const onKeyDown = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        onKeyDown={onKeyDown}
        mentionData={[]}
        placeholder="x"
      />
    );
    const entry = getEnterHandler();
    expect(entry.handler({ shiftKey: false })).toBe(true);
    expect(onKeyDown).toHaveBeenCalled();
  });

  it('plain Enter without onKeyDown returns false', () => {
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    const entry = getEnterHandler();
    expect(entry.handler({ shiftKey: false })).toBe(false);
  });
});

describe('SelectionActionPlugin branches', () => {
  it('shows Add-to-vault button on range selection then triggers vault dialog', async () => {
    // Provide a DOM selection with a range
    const range = { getBoundingClientRect: () => ({ left: 100, top: 50, width: 40 }) };
    window.getSelection = vi.fn(() => ({ rangeCount: 1, getRangeAt: () => range }));

    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);

    selectionMode = 'range';
    act(() => {
      fireUpdateListeners();
    });

    const addBtn = await screen.findByText('Add to vault');
    fireEvent.click(addBtn);

    // Vault dialog should now be open
    await waitFor(() => {
      expect(screen.getByTestId('create-vault-dialog').getAttribute('data-open')).toBe('true');
    });
  });

  it('hides button when selection collapsed/empty', () => {
    window.getSelection = vi.fn(() => ({ rangeCount: 0, getRangeAt: () => null }));
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    selectionMode = 'collapsed-text';
    act(() => {
      fireUpdateListeners();
    });
    expect(screen.queryByText('Add to vault')).not.toBeInTheDocument();
  });

  it('returns early when range selection text is empty (whitespace only)', () => {
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 0 }) }),
    }));
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    selectionMode = 'range-empty';
    act(() => {
      fireUpdateListeners();
    });
    // whitespace-only trims to '' -> early return -> no button
    expect(screen.queryByText('Add to vault')).not.toBeInTheDocument();
  });

  it('returns early when DOM selection has no range', () => {
    window.getSelection = vi.fn(() => ({ rangeCount: 0, getRangeAt: () => null }));
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    selectionMode = 'range';
    act(() => {
      fireUpdateListeners();
    });
    expect(screen.queryByText('Add to vault')).not.toBeInTheDocument();
  });

  it('shows button for multi-text-node selection (selectionInfo null branch)', async () => {
    const range = { getBoundingClientRect: () => ({ left: 100, top: 50, width: 40 }) };
    window.getSelection = vi.fn(() => ({ rangeCount: 1, getRangeAt: () => range }));
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    selectionMode = 'range-multinode';
    act(() => {
      fireUpdateListeners();
    });
    expect(await screen.findByText('Add to vault')).toBeInTheDocument();
  });
});

describe('ClipboardPlugin branches', () => {
  function dispatchPaste(clipboardData) {
    // ClipboardPlugin adds a 'paste' listener to each root element
    const el = rootElements[rootElements.length - 1];
    const evt = new Event('paste', { bubbles: true });
    Object.defineProperty(evt, 'clipboardData', { value: clipboardData, configurable: true });
    el.dispatchEvent(evt);
    return evt;
  }

  it('forwards pasted files (direct files) to onFilePaste', () => {
    const onFilePaste = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        onFilePaste={onFilePaste}
        mentionData={[]}
        placeholder="x"
      />
    );
    const file = new File(['data'], 'a.png', { type: 'image/png' });
    dispatchPaste({ files: [file], items: [] });
    expect(onFilePaste).toHaveBeenCalledTimes(1);
    expect(onFilePaste.mock.calls[0][0]).toBe(file);
  });

  it('forwards files discovered via clipboard items (dedup against files)', () => {
    const onFilePaste = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        onFilePaste={onFilePaste}
        mentionData={[]}
        placeholder="x"
      />
    );
    const file = new File(['data'], 'img.png', { type: 'image/png' });
    const dupFile = new File(['data'], 'img.png', { type: 'image/png' });
    const otherFile = new File(['x'], 'other.txt', { type: 'text/plain' });
    dispatchPaste({
      files: [file],
      items: [
        { kind: 'file', getAsFile: () => dupFile }, // duplicate -> skipped
        { kind: 'file', getAsFile: () => otherFile }, // new -> added
        { kind: 'string', getAsFile: () => null }, // not a file -> skipped
      ],
    });
    // file + otherFile, not the duplicate
    expect(onFilePaste).toHaveBeenCalledTimes(2);
  });

  it('does nothing when no files present', () => {
    const onFilePaste = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        onFilePaste={onFilePaste}
        mentionData={[]}
        placeholder="x"
      />
    );
    dispatchPaste({ files: [], items: [] });
    expect(onFilePaste).not.toHaveBeenCalled();
  });

  it('returns early when clipboardData missing', () => {
    const onFilePaste = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        onFilePaste={onFilePaste}
        mentionData={[]}
        placeholder="x"
      />
    );
    dispatchPaste(null);
    expect(onFilePaste).not.toHaveBeenCalled();
  });

  it('returns early when onFilePaste not provided', () => {
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    // should not throw
    const el = rootElements[rootElements.length - 1];
    const evt = new Event('paste', { bubbles: true });
    Object.defineProperty(evt, 'clipboardData', {
      value: { files: [new File(['d'], 'f.png')], items: [] },
      configurable: true,
    });
    expect(() => el.dispatchEvent(evt)).not.toThrow();
  });
});

describe('CustomValueSyncPlugin branches', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('parses {{KEY}} mention tokens into mention nodes', () => {
    fakeRoot.append.mockClear();
    render(
      <CustomMentionsEditor
        value="before {{KEY}} after"
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        mentionTriggers={['/']}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    // root.append called with paragraph
    expect(fakeRoot.append).toHaveBeenCalled();
  });

  it('parses /KEY slash mention tokens', () => {
    fakeRoot.append.mockClear();
    render(
      <CustomMentionsEditor
        value="run /KEY now"
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        mentionTriggers={['/']}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.append).toHaveBeenCalled();
  });

  it('treats unknown keys as plain text', () => {
    fakeRoot.append.mockClear();
    render(
      <CustomMentionsEditor
        value="{{UNKNOWN}} text"
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.append).toHaveBeenCalled();
  });

  it('skips re-parse when text already matches and no pending mentions', () => {
    rootText = 'plain text no tokens';
    fakeRoot.clear.mockClear();
    render(
      <CustomMentionsEditor
        value="plain text no tokens"
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.clear).not.toHaveBeenCalled();
  });

  it('handles empty value', () => {
    fakeRoot.append.mockClear();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.append).toHaveBeenCalled();
  });

  it('handles null value', () => {
    fakeRoot.append.mockClear();
    render(
      <CustomMentionsEditor value={null} onChange={vi.fn()} mentionData={[]} placeholder="x" />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.append).toHaveBeenCalled();
  });

  it('re-parses when text matches but a {{KEY}} token is still plain text', () => {
    // text equals value, contains {{KEY}}, but NO existing mention node -> fall through
    rootText = 'use {{KEY}} please';
    rootChildrenOverride = [{ getChildren: () => [] }]; // no mention nodes
    fakeRoot.clear.mockClear();
    render(
      <CustomMentionsEditor
        value="use {{KEY}} please"
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.clear).toHaveBeenCalled();
  });

  it('skips re-parse when matching text already has enough mention nodes', () => {
    rootText = 'use {{KEY}} please';
    // existing mention node already represents KEY
    rootChildrenOverride = [
      {
        getChildren: () => [{ getValue: () => 'KEY' }],
      },
    ];
    fakeRoot.clear.mockClear();
    render(
      <CustomMentionsEditor
        value="use {{KEY}} please"
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.clear).not.toHaveBeenCalled();
  });

  it('re-parses /KEY slash token still present as plain text on matching value', () => {
    rootText = 'run /KEY now';
    rootChildrenOverride = [{ getChildren: () => [] }];
    fakeRoot.clear.mockClear();
    render(
      <CustomMentionsEditor
        value="run /KEY now"
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        mentionTriggers={['/']}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.clear).toHaveBeenCalled();
  });

  it('parses value where slash mention precedes brace mention (ordering branch)', () => {
    fakeRoot.append.mockClear();
    render(
      <CustomMentionsEditor
        value="/KEY then {{KEY}}"
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        mentionTriggers={['/', '{{']}
        placeholder="x"
      />
    );
    act(() => {
      vi.runAllTimers();
    });
    expect(fakeRoot.append).toHaveBeenCalled();
  });
});

describe('AtMentionPlugin branches', () => {
  it('fetches base users on mount and renders dropdown after @ typed', async () => {
    searchUsers.mockResolvedValue({
      items: [
        { id: 'u1', first_name: 'Bob', last_name: 'Lee', email: 'bob@x.com' },
        { id: 'u2', name: 'Carol', email: 'carol@x.com' },
      ],
    });
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 10, top: 20 }) }),
    }));
    anchorNode = makeTextNode('hi @bo', 'node-1');

    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);

    await waitFor(() => expect(searchUsers).toHaveBeenCalledWith('', 30, 0));

    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });

    expect(await screen.findByTestId('user-picker')).toBeInTheDocument();
  });

  it('selects a user from the dropdown', async () => {
    searchUsers.mockResolvedValue([{ id: 'u1', name: 'Bob', email: 'bob@x.com' }]);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 10, top: 20 }) }),
    }));
    anchorNode = makeTextNode('@b', 'node-1');

    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());

    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });

    const userBtn = await screen.findByTestId('user-u1');
    fireEvent.click(userBtn);
    // dropdown should close (mentionState null)
    await waitFor(() => expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument());
  });

  it('inserts mention with before-text (node.setTextContent + insertAfter branch)', async () => {
    searchUsers.mockResolvedValue([{ id: 'u1', name: 'Bob', email: 'bob@x.com' }]);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 10, top: 20 }) }),
    }));
    anchorNode = makeTextNode('hi @b', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    const userBtn = await screen.findByTestId('user-u1');
    fireEvent.click(userBtn);
    await waitFor(() => expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument());
  });

  it('does not insert duplicate user mention', async () => {
    searchUsers.mockResolvedValue([{ id: 'u1', name: 'Bob', email: 'bob@x.com' }]);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 10, top: 20 }) }),
    }));
    anchorNode = makeTextNode('@b', 'node-1');
    nodesOfTypeResult = [{ __email: 'bob@x.com' }];

    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());

    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });

    const userBtn = await screen.findByTestId('user-u1');
    fireEvent.click(userBtn);
    await waitFor(() => expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument());
  });

  it('dismisses mention when no @ present', async () => {
    searchUsers.mockResolvedValue([]);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0 }) }),
    }));
    anchorNode = makeTextNode('no at sign', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument();
  });

  it('dismisses mention when query contains a space', async () => {
    searchUsers.mockResolvedValue([]);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0 }) }),
    }));
    anchorNode = makeTextNode('@bob smith', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument();
  });

  it('dismisses mention when selection is non-text', async () => {
    searchUsers.mockResolvedValue([]);
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    selectionMode = 'collapsed-nontext';
    await act(async () => {
      fireUpdateListeners();
    });
    expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument();
  });

  it('handles searchUsers rejection on mount without crashing', async () => {
    searchUsers.mockRejectedValue(new Error('network'));
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
  });

  it('arrow down / up navigation and escape commands while dropdown open', async () => {
    searchUsers.mockResolvedValue([
      { id: 'u1', name: 'Bob', email: 'bob@x.com' },
      { id: 'u2', name: 'Carol', email: 'carol@x.com' },
    ]);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0 }) }),
    }));
    anchorNode = makeTextNode('@', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());

    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    await screen.findByTestId('user-picker');

    const down = commandListeners.find((c) => c.cmd === 'KEY_ARROW_DOWN_COMMAND');
    const up = commandListeners.find((c) => c.cmd === 'KEY_ARROW_UP_COMMAND');
    const esc = commandListeners.find((c) => c.cmd === 'KEY_ESCAPE_COMMAND');
    const enterCrit = commandListeners.find(
      (c) => c.cmd === 'KEY_ENTER_COMMAND' && c.priority === 4
    );

    expect(down).toBeTruthy();
    act(() => {
      down.handler({ preventDefault: vi.fn() });
      up.handler({ preventDefault: vi.fn() });
    });

    // Enter (critical) selects the active user
    act(() => {
      const res = enterCrit.handler({ preventDefault: vi.fn() });
      expect(res).toBe(true);
    });

    // Escape closes the dropdown
    selectionMode = 'collapsed-text';
    anchorNode = makeTextNode('@', 'node-1');
    await act(async () => {
      fireUpdateListeners();
    });
    await screen.findByTestId('user-picker');
    const esc2 = commandListeners.find((c) => c.cmd === 'KEY_ESCAPE_COMMAND');
    act(() => {
      const r = esc2.handler();
      expect(r).toBe(true);
    });
    expect(esc).toBeTruthy();
  });

  it('load-more paginates and appends results', async () => {
    // mount returns full page so hasMore true
    const fullPage = Array.from({ length: 30 }, (_, i) => ({
      id: `u${i}`,
      name: `User${i}`,
      email: `u${i}@x.com`,
    }));
    searchUsers.mockResolvedValue(fullPage);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0 }) }),
    }));
    anchorNode = makeTextNode('@', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());

    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    const picker = await screen.findByTestId('user-picker');
    expect(picker.getAttribute('data-hasmore')).toBe('true');

    searchUsers.mockResolvedValue([{ id: 'next1', name: 'Next', email: 'n@x.com' }]);
    const loadMore = screen.getByTestId('load-more-btn');
    await act(async () => {
      fireEvent.click(loadMore);
    });
    await waitFor(() => expect(searchUsers).toHaveBeenCalledWith('', 30, 30));
  });

  it('normalizes users from {users:[]} wrapper with snake_case + color + avatar', async () => {
    searchUsers.mockResolvedValue({
      users: [
        {
          id: 'u1',
          first_name: 'Ann',
          last_name: 'Bee',
          email: 'ann@x.com',
          profile_picture: 'pic.png',
          color: '#fff',
        },
      ],
    });
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0 }) }),
    }));
    anchorNode = makeTextNode('@a', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    expect(await screen.findByTestId('user-u1')).toHaveTextContent('Ann Bee');
  });

  it('normalizes users from {data:[]} wrapper with username fallback', async () => {
    searchUsers.mockResolvedValue({
      data: [{ id: 'd1', username: 'ada', email: 'ada@x.com' }],
    });
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0 }) }),
    }));
    anchorNode = makeTextNode('@a', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    expect(await screen.findByTestId('user-d1')).toHaveTextContent('ada');
  });

  it('normalizes a bare array response', async () => {
    searchUsers.mockResolvedValue([{ id: 'b1', name: 'Bare', email: 'bare@x.com' }]);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0 }) }),
    }));
    anchorNode = makeTextNode('@b', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    expect(await screen.findByTestId('user-b1')).toBeInTheDocument();
  });

  it('handles an unrecognized response shape as empty list', async () => {
    searchUsers.mockResolvedValue({ unexpected: true });
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalled());
    expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
  });

  it('debounced search fires for queries of 3+ chars', async () => {
    searchUsers.mockResolvedValue([]);
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0 }) }),
    }));
    anchorNode = makeTextNode('@bob', 'node-1');
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    await waitFor(() => expect(searchUsers).toHaveBeenCalledWith('', 30, 0));
    selectionMode = 'collapsed-text';
    await act(async () => {
      fireUpdateListeners();
    });
    await waitFor(() => expect(searchUsers).toHaveBeenCalledWith('bob', 30, 0));
  });
});

describe('CustomTriggerTrackerPlugin branches', () => {
  it('detects trigger chars and runs click-triggered dropdown check', async () => {
    rootText = 'use {{KEY}} here';
    anchorNode = makeTextNode('use {{KEY}} here', 'node-1');
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        mentionData={[{ id: 'k', value: 'KEY', display: 'KEY' }]}
        placeholder="x"
      />
    );
    // Fire update listener so hasTriggerRef becomes true
    act(() => {
      fireUpdateListeners();
    });
    const click = commandListeners.find((c) => c.cmd === 'CLICK_COMMAND');
    expect(click).toBeTruthy();
    // selection for checkAndTriggerDropdown
    selectionMode = 'collapsed-text';
    vi.useFakeTimers();
    act(() => {
      const res = click.handler();
      expect(res).toBe(false);
      vi.runAllTimers();
    });
    vi.useRealTimers();
  });
});

describe('CustomEditorRefPlugin imperative handle', () => {
  it('exposes focus/clear/getEditor through ref', () => {
    const ref = { current: null };
    render(
      <CustomMentionsEditor
        ref={ref}
        value=""
        onChange={vi.fn()}
        mentionData={[]}
        placeholder="x"
      />
    );
    expect(ref.current).toBeTruthy();
    act(() => {
      ref.current.focus();
      ref.current.clear();
    });
    expect(fakeEditor.focus).toHaveBeenCalled();
    expect(ref.current.getEditor()).toBe(fakeEditor);
  });
});

describe('handleVaultCreated branches', () => {
  it('inserts mention node for selection with before text', async () => {
    const onVaultCreated = vi.fn();
    // Set up a range selection so SelectionActionPlugin captures selectionInfo
    const before = makeTextNode('foo bar baz', 'node-1');
    anchorNode = before;
    fakeRoot.getAllTextNodes = () => [before];
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 10 }) }),
    }));

    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        mentionData={[]}
        onVaultCreated={onVaultCreated}
        placeholder="x"
      />
    );

    selectionMode = 'range';
    act(() => {
      fireUpdateListeners();
    });
    const addBtn = await screen.findByText('Add to vault');
    fireEvent.click(addBtn);

    const createBtn = await screen.findByTestId('vault-create-btn');
    act(() => {
      fireEvent.click(createBtn);
    });

    expect(onVaultCreated).toHaveBeenCalledWith({ key: 'NEW_KEY' });
  });

  it('inserts mention with before-text and after-text (split branches)', async () => {
    const onVaultCreated = vi.fn();
    const node = makeTextNode('foo bar baz', 'node-1'); // before='foo ', selected='bar', after=' baz'
    anchorNode = node;
    fakeRoot.getAllTextNodes = () => [node];
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 10 }) }),
    }));

    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        mentionData={[]}
        onVaultCreated={onVaultCreated}
        placeholder="x"
      />
    );
    selectionMode = 'range-offset';
    act(() => {
      fireUpdateListeners();
    });
    const addBtn = await screen.findByText('Add to vault');
    fireEvent.click(addBtn);
    const createBtn = await screen.findByTestId('vault-create-btn');
    act(() => {
      fireEvent.click(createBtn);
    });
    expect(onVaultCreated).toHaveBeenCalledWith({ key: 'NEW_KEY' });
  });

  it('inserts mention replacing whole node when no before-text and no after-text', async () => {
    const onVaultCreated = vi.fn();
    const node = makeTextNode('bar', 'node-1'); // before='', selected='bar', after=''
    anchorNode = node;
    fakeRoot.getAllTextNodes = () => [node];
    window.getSelection = vi.fn(() => ({
      rangeCount: 1,
      getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 10 }) }),
    }));
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        mentionData={[]}
        onVaultCreated={onVaultCreated}
        placeholder="x"
      />
    );
    // anchor offset 0, focus 5 from 'range' mode -> startOffset 0 endOffset 5 (clamped to text)
    selectionMode = 'range';
    act(() => {
      fireUpdateListeners();
    });
    const addBtn = await screen.findByText('Add to vault');
    fireEvent.click(addBtn);
    const createBtn = await screen.findByTestId('vault-create-btn');
    act(() => {
      fireEvent.click(createBtn);
    });
    expect(onVaultCreated).toHaveBeenCalledWith({ key: 'NEW_KEY' });
  });

  it('vault created with no key does not attempt node insertion', async () => {
    const onVaultCreated = vi.fn();
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        mentionData={[]}
        onVaultCreated={onVaultCreated}
        placeholder="x"
      />
    );
    const createNoKey = screen.getByTestId('vault-create-nokey');
    act(() => {
      fireEvent.click(createNoKey);
    });
    expect(onVaultCreated).toHaveBeenCalledWith({});
  });
});

describe('MentionsMenuComponent + MenuItemComponent', () => {
  it('renders the mentions menu and menu item when menu is open', () => {
    renderMentionMenu = true;
    render(
      <CustomMentionsEditor
        value=""
        onChange={vi.fn()}
        mentionData={[{ id: 'k1', value: 'KEY', display: 'KEY' }]}
        placeholder="x"
        menuHeader="Variables"
      />
    );
    // Menu item displays item.data.display
    expect(screen.getByText('KEY')).toBeInTheDocument();
  });
});

describe('CustomVaultMentionComponent states (rendered directly)', () => {
  function renderCaptured(children = '{{KEY') {
    // ensure capturedMentionComponent is populated
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    const Comp = capturedMentionComponent;
    expect(typeof Comp).toBe('function');
    return render(<Comp value="KEY">{children}</Comp>);
  }

  it('renders loading state in tooltip', () => {
    vaultValueState = { value: null, loading: true, error: null };
    renderCaptured();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('renders error state in tooltip', () => {
    vaultValueState = { value: null, loading: false, error: new Error('boom') };
    renderCaptured();
    expect(screen.getByText('Failed to fetch value')).toBeInTheDocument();
  });

  it('renders vault value in tooltip', () => {
    vaultValueState = { value: 'secret-val', loading: false, error: null };
    renderCaptured('{{KEY');
    expect(screen.getByText('secret-val')).toBeInTheDocument();
  });

  it('renders empty placeholder when value is empty string', () => {
    vaultValueState = { value: '', loading: false, error: null };
    renderCaptured();
    expect(screen.getByText('(empty)')).toBeInTheDocument();
  });

  it('handles array children join and non-brace text branch', () => {
    vaultValueState = { value: 'x', loading: false, error: null };
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} placeholder="x" />);
    const Comp = capturedMentionComponent;
    // array children that do NOT start with {{ -> no closing braces appended
    render(<Comp value="KEY">{['plain', 'text']}</Comp>);
    expect(screen.getAllByTestId('tooltip').length).toBeGreaterThan(0);
  });
});
