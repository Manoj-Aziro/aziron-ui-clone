import { useEffect } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Stateful lexical mock harness
// ---------------------------------------------------------------------------
// These globals are mutated by individual tests to steer the plugin code paths.
let rootText = '';
let selectionState = null; // object returned by $getSelection
let isRange = true; // controls $isRangeSelection
let rootChildren = []; // paragraph nodes returned by root.getChildren()
let allTextNodes = []; // nodes returned by root.getAllTextNodes()
let nodesOfTypeResult = []; // result of $nodesOfType()

// Registries so tests can drive the editor's command/listener callbacks.
const commandListeners = []; // { cmd, handler, priority }
const updateListeners = [];
const rootListeners = [];
const nodeTransforms = []; // { klass, fn }
const appendedNodes = [];

function resetHarness() {
  rootText = '';
  selectionState = null;
  isRange = true;
  rootChildren = [];
  allTextNodes = [];
  nodesOfTypeResult = [];
  commandListeners.length = 0;
  updateListeners.length = 0;
  rootListeners.length = 0;
  nodeTransforms.length = 0;
  appendedNodes.length = 0;
}

// Helpers to fire registered handlers from tests
function fireCommand(cmd, event) {
  // highest-priority handler first (beautiful-mentions semantics)
  const matches = commandListeners
    .filter((l) => l.cmd === cmd)
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  for (const l of matches) {
    const handled = l.handler(event);
    if (handled === true) return true;
  }
  return false;
}

function fireUpdate() {
  const editorState = { read: (cb) => cb() };
  updateListeners.forEach((l) => l({ editorState }));
}

// Build a selection object that satisfies *all* plugin consumers
// (AtMentionPlugin, SelectionActionPlugin, CustomTriggerTrackerPlugin) since a
// single fireUpdate() runs every registered update listener against it.
function makeSelection({
  text = '',
  offset = 0,
  nodeKey = 'node-1',
  collapsed = true,
  selectedText = '',
  single = true,
  anchorType = 'text',
  node: providedNode,
} = {}) {
  const node = providedNode ?? {
    getTextContent: () => text,
    getKey: () => nodeKey,
    select: vi.fn(),
    setTextContent: vi.fn(),
    insertAfter: vi.fn(),
    replace: vi.fn(),
  };
  return {
    isCollapsed: () => collapsed,
    getTextContent: () => selectedText,
    anchor: {
      key: nodeKey,
      type: anchorType,
      offset,
      getNode: () => node,
    },
    focus: {
      key: single ? nodeKey : `${nodeKey}-2`,
      type: anchorType,
      offset: offset + (selectedText ? selectedText.length : 0),
      getNode: () => node,
    },
    __node: node,
  };
}

const fakeRoot = {
  getTextContent: () => rootText,
  clear: vi.fn(() => {
    rootText = '';
  }),
  append: vi.fn((node) => {
    appendedNodes.push(node);
  }),
  getAllTextNodes: () => allTextNodes,
  getChildren: () => rootChildren,
};

const editorState = {
  read: (cb) => cb(),
};

const fakeEditor = {
  focus: vi.fn(),
  update: (cb) => cb(),
  registerCommand: (cmd, handler, priority) => {
    commandListeners.push({ cmd, handler, priority });
    return vi.fn();
  },
  registerUpdateListener: (listener) => {
    updateListeners.push(listener);
    return vi.fn();
  },
  registerRootListener: (listener) => {
    rootListeners.push(listener);
    return vi.fn();
  },
  registerNodeTransform: (klass, fn) => {
    nodeTransforms.push({ klass, fn });
    return vi.fn();
  },
  getEditorState: () => editorState,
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

// OnChangePlugin fires onChange synchronously on mount with an editorState
// whose read() executes the callback against the current fakeRoot.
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

vi.mock('@lexical/react/LexicalErrorBoundary', () => ({
  LexicalErrorBoundary: () => null,
}));

// beautiful-mentions: capture created mention nodes and expose menu components.
const createdMentionNodes = [];
vi.mock('lexical-beautiful-mentions', () => ({
  BeautifulMentionsPlugin: ({ items, menuComponent: Menu, menuItemComponent: MenuItem }) => {
    // Only render the menu (which sets isMentionMenuOpen.current=true) when there
    // is mention data, mirroring beautiful-mentions' real open-on-trigger behavior.
    const hasItems = items && Object.keys(items).length > 0;
    return (
      <div data-testid="mentions-plugin" data-items={JSON.stringify(items)}>
        {hasItems && Menu ? (
          <Menu style={{ color: 'red' }} open loading>
            {MenuItem ? (
              <MenuItem
                selected
                item={{ data: { display: 'KEY1' } }}
                itemValue="KEY1"
                data-testid="menu-item"
              />
            ) : null}
          </Menu>
        ) : null}
      </div>
    );
  },
  $createBeautifulMentionNode: (trigger, value, data) => {
    const node = {
      trigger,
      value,
      data,
      insertAfter: vi.fn(),
      insertBefore: vi.fn(),
    };
    createdMentionNodes.push(node);
    return node;
  },
  createBeautifulMentionNode: () => {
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
  TooltipTrigger: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

// ---------------------------------------------------------------------------
// lexical core mock — node classes + selection/root helpers
// ---------------------------------------------------------------------------
vi.mock('lexical', () => {
  class TextNode {
    constructor(text) {
      this.__text = text ?? '';
    }
    getTextContent() {
      return this.__text;
    }
    setTextContent(t) {
      this.__text = t;
    }
    insertAfter = vi.fn();
    insertBefore = vi.fn();
    replace = vi.fn();
    select = vi.fn();
    getKey() {
      return this.__key ?? 'node-1';
    }
    getChildren() {
      return this.__children ?? [];
    }
  }
  class DecoratorNode {
    constructor(key) {
      this.__key = key;
    }
    exportJSON() {
      return { base: true };
    }
    insertAfter = vi.fn();
    insertBefore = vi.fn();
    replace = vi.fn();
    select = vi.fn();
  }
  class ParagraphNode {
    constructor() {
      this.children = [];
    }
    append = vi.fn((n) => this.children.push(n));
    selectEnd = vi.fn();
    getChildren() {
      return this.children;
    }
  }
  return {
    TextNode,
    DecoratorNode,
    $getRoot: () => fakeRoot,
    $createTextNode: (text) => new TextNode(text),
    $createParagraphNode: () => new ParagraphNode(),
    $getSelection: () => selectionState,
    $isRangeSelection: () => isRange && !!selectionState,
    $nodesOfType: () => nodesOfTypeResult,
    KEY_ENTER_COMMAND: 'KEY_ENTER_COMMAND',
    KEY_ESCAPE_COMMAND: 'KEY_ESCAPE_COMMAND',
    KEY_ARROW_DOWN_COMMAND: 'KEY_ARROW_DOWN_COMMAND',
    KEY_ARROW_UP_COMMAND: 'KEY_ARROW_UP_COMMAND',
    COMMAND_PRIORITY_HIGH: 1,
    COMMAND_PRIORITY_CRITICAL: 4,
    CLICK_COMMAND: 'CLICK_COMMAND',
  };
});

vi.mock('@/components/vault/CreateVaultDialog', () => ({
  CreateVaultDialog: ({ open, onOpenChange, onVaultCreated, editVault }) => (
    <div data-testid="create-vault-dialog" data-open={String(open)} data-value={editVault?.value}>
      <button
        type="button"
        data-testid="vault-create-btn"
        onClick={() => onVaultCreated?.({ key: 'NEW_KEY' })}
      >
        create-vault
      </button>
      <button type="button" data-testid="vault-create-nokey" onClick={() => onVaultCreated?.({})}>
        create-vault-nokey
      </button>
      <button type="button" data-testid="vault-close-btn" onClick={() => onOpenChange?.(false)}>
        close
      </button>
    </div>
  ),
}));

// Controllable vault value hook
let vaultValueState = { value: null, loading: false, error: null };
vi.mock('@/hooks/use-vault-value', () => ({
  useVaultValue: (value, isOpen) =>
    isOpen ? vaultValueState : { value: null, loading: false, error: null },
}));

// pass-through debounce with a cancel method
vi.mock('../utils', () => {
  const debounce = (fn) => {
    const wrapped = (...args) => fn(...args);
    wrapped.cancel = vi.fn();
    return wrapped;
  };
  return { debounce };
});

// searchUsers service — controllable resolved value
let searchUsersImpl = vi.fn(() => Promise.resolve([]));
vi.mock('@/services/userService', () => ({
  searchUsers: (...args) => searchUsersImpl(...args),
}));

// UserPickerDropdown stub exposing select / load-more buttons
vi.mock('@/components/agent/UserPickerDropdown', () => ({
  default: ({ users, onSelect, onLoadMore, hasMore, loadingMore, activeIndex }) => (
    <div
      data-testid="user-picker"
      data-count={users.length}
      data-hasmore={String(hasMore)}
      data-loadingmore={String(loadingMore)}
      data-active={activeIndex}
    >
      {users.map((u) => (
        <button key={u.id} type="button" data-testid={`pick-${u.id}`} onClick={() => onSelect(u)}>
          {u.name}
        </button>
      ))}
      <button type="button" data-testid="load-more" onClick={onLoadMore}>
        load-more
      </button>
    </div>
  ),
}));

// VaultMentionConvertPlugin — keep the real one (it just registers a transform).

import { CustomMentionsEditor } from '../CustomMentionsEditor';

const baseMention = [{ id: 'k1', value: 'KEY1', display: 'KEY1' }];

beforeEach(() => {
  resetHarness();
  createdMentionNodes.length = 0;
  vaultValueState = { value: null, loading: false, error: null };
  searchUsersImpl = vi.fn(() => Promise.resolve([]));
  vi.clearAllMocks();
  // jsdom window.getSelection / getBoundingClientRect helpers
  window.getSelection = vi.fn(() => ({
    rangeCount: 1,
    getRangeAt: () => ({
      getBoundingClientRect: () => ({ left: 100, top: 50, width: 20, height: 10 }),
    }),
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderEditor(props = {}) {
  return render(
    <CustomMentionsEditor
      value=""
      onChange={vi.fn()}
      placeholder="Type"
      mentionData={baseMention}
      {...props}
    />
  );
}

describe('CustomMentionsEditor - coverage', () => {
  it('renders composer, placeholder, menu component and a menu item', () => {
    renderEditor({ placeholder: 'Hello' });
    expect(screen.getByTestId('lexical-composer')).toBeInTheDocument();
    expect(screen.getByText('Hello')).toBeInTheDocument();
    expect(screen.getByTestId('mentions-plugin')).toBeInTheDocument();
    // MenuItemComponent rendered the display text
    expect(screen.getByText('KEY1')).toBeInTheDocument();
  });

  it('mentionItems map keyed by triggers includes mention data', () => {
    renderEditor({ mentionTriggers: ['/', '{{'] });
    const plugin = screen.getByTestId('mentions-plugin');
    const items = JSON.parse(plugin.getAttribute('data-items'));
    expect(items['/']).toEqual(baseMention);
    expect(items['{{']).toEqual(baseMention);
  });

  it('uses default triggers when none provided', () => {
    renderEditor();
    const items = JSON.parse(screen.getByTestId('mentions-plugin').getAttribute('data-items'));
    expect(Object.keys(items)).toEqual(['{{']);
  });

  it('produces empty mention items when mentionData is empty', () => {
    render(<CustomMentionsEditor value="" onChange={vi.fn()} placeholder="x" mentionData={[]} />);
    const items = JSON.parse(screen.getByTestId('mentions-plugin').getAttribute('data-items'));
    expect(items).toEqual({});
  });

  it('calls onChange with editor text content', async () => {
    const onChange = vi.fn();
    rootText = 'hello world';
    renderEditor({ onChange });
    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith({ target: { value: 'hello world' } });
    });
  });

  it('renders disabled state attributes', () => {
    renderEditor({ disabled: true, testId: 'content-editable' });
    const editable = screen.getByTestId('content-editable');
    expect(editable).toHaveAttribute('aria-disabled', 'true');
    expect(editable).toHaveAttribute('tabIndex', '-1');
  });

  it('exposes focus/clear/getEditor via ref', () => {
    const ref = { current: null };
    renderEditor({ ref });
    expect(ref.current).toBeTruthy();
    act(() => ref.current.focus());
    expect(fakeEditor.focus).toHaveBeenCalled();
    act(() => ref.current.clear());
    expect(fakeRoot.clear).toHaveBeenCalled();
    expect(ref.current.getEditor()).toBe(fakeEditor);
  });
});

describe('CustomKeyboardPlugin', () => {
  it('forwards Enter to onKeyDown and returns true (menu closed)', () => {
    const onKeyDown = vi.fn();
    render(
      <CustomMentionsEditor value="" onChange={vi.fn()} onKeyDown={onKeyDown} mentionData={[]} />
    );
    const enter = commandListeners.find((l) => l.cmd === 'KEY_ENTER_COMMAND' && l.priority === 1);
    expect(enter.handler({ shiftKey: false })).toBe(true);
    expect(onKeyDown).toHaveBeenCalled();
  });

  it('lets Shift+Enter through (returns false)', () => {
    const onKeyDown = vi.fn();
    render(
      <CustomMentionsEditor value="" onChange={vi.fn()} onKeyDown={onKeyDown} mentionData={[]} />
    );
    const enter = commandListeners.find((l) => l.cmd === 'KEY_ENTER_COMMAND' && l.priority === 1);
    expect(enter.handler({ shiftKey: true })).toBe(false);
    expect(onKeyDown).not.toHaveBeenCalled();
  });

  it('returns false when no onKeyDown handler provided', () => {
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={[]} />);
    const enter = commandListeners.find((l) => l.cmd === 'KEY_ENTER_COMMAND' && l.priority === 1);
    expect(enter.handler({ shiftKey: false })).toBe(false);
  });

  it('returns false (defers to beautiful-mentions) when mention menu is open', () => {
    const onKeyDown = vi.fn();
    // With mention data the menu component mounts and sets isMentionMenuOpen.current=true
    renderEditor({ onKeyDown });
    const enter = commandListeners.find((l) => l.cmd === 'KEY_ENTER_COMMAND' && l.priority === 1);
    expect(enter.handler({ shiftKey: false })).toBe(false);
    expect(onKeyDown).not.toHaveBeenCalled();
  });
});

describe('CustomTriggerTrackerPlugin', () => {
  it('detects trigger char and runs click-driven dropdown logic', async () => {
    renderEditor({ mentionTriggers: ['/'] });
    // Set up root text containing a trigger and a selection
    rootText = 'hello /KEY1 there';
    const anchorNode = {
      getTextContent: () => '/KEY1',
      getKey: () => 'n1',
      select: vi.fn(),
    };
    // offset 8 places the cursor inside "/KEY1" (trigger "/" is at index 6),
    // so the cursorOffset (>=6 && <=11) branch fires and node.select runs.
    selectionState = makeSelection({ text: '/KEY1', offset: 8, nodeKey: 'n1', node: anchorNode });
    // root children with nested children so cursor-offset walk runs
    rootChildren = [
      {
        getTextContent: () => 'hello /KEY1 there',
        getChildren: () => [anchorNode],
      },
    ];
    // Fire update listeners (sets hasTriggerRef)
    act(() => fireUpdate());
    // Fire the CLICK command which schedules checkAndTriggerDropdown via setTimeout
    vi.useFakeTimers();
    act(() => fireCommand('CLICK_COMMAND', {}));
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    expect(anchorNode.select).toHaveBeenCalled();
  });

  it('focus root listener triggers check after timeout', () => {
    renderEditor({ mentionTriggers: ['/'] });
    rootText = '/KEY1';
    act(() => fireUpdate());
    // invoke root listeners with a fake root element exposing add/removeEventListener
    const listeners = {};
    const rootEl = {
      addEventListener: (ev, cb) => {
        listeners[ev] = cb;
      },
      removeEventListener: vi.fn(),
    };
    act(() => rootListeners.forEach((l) => l(rootEl)));
    vi.useFakeTimers();
    const anchorNode = { getTextContent: () => '/KEY1', getKey: () => 'n1', select: vi.fn() };
    selectionState = makeSelection({ text: '/KEY1', offset: 2, nodeKey: 'n1', node: anchorNode });
    rootChildren = [{ getTextContent: () => '/KEY1', getChildren: () => [anchorNode] }];
    act(() => listeners.focus && listeners.focus());
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    expect(anchorNode.select).toHaveBeenCalled();
  });
});

describe('CustomValueSyncPlugin', () => {
  it('parses {{KEY}} and /KEY tokens into mention nodes', () => {
    vi.useFakeTimers();
    render(
      <CustomMentionsEditor
        value="pre {{KEY1}} mid /KEY1 end"
        onChange={vi.fn()}
        mentionData={[{ id: 'k1', value: 'KEY1', display: 'KEY1' }]}
        mentionTriggers={['/', '{{']}
      />
    );
    rootText = 'different';
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    // two valid mention nodes created from value parsing
    expect(createdMentionNodes.length).toBeGreaterThanOrEqual(2);
  });

  it('treats invalid keys as plain text', () => {
    vi.useFakeTimers();
    const before = createdMentionNodes.length;
    render(
      <CustomMentionsEditor value="{{UNKNOWN}} text" onChange={vi.fn()} mentionData={baseMention} />
    );
    rootText = 'stale';
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    // UNKNOWN is not a valid key so no mention node added for it
    expect(createdMentionNodes.length).toBe(before);
  });

  it('skips re-parse when text already matches and no pending mentions', () => {
    vi.useFakeTimers();
    const before = createdMentionNodes.length;
    rootText = 'plain text only';
    render(
      <CustomMentionsEditor value="plain text only" onChange={vi.fn()} mentionData={baseMention} />
    );
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    expect(createdMentionNodes.length).toBe(before);
    expect(fakeRoot.clear).not.toHaveBeenCalled();
  });

  it('re-parses when matching text still has plain-text mention tokens', () => {
    vi.useFakeTimers();
    rootText = '{{KEY1}}';
    // root children empty -> existing mention counts is empty -> pending > existing -> re-parse
    rootChildren = [];
    render(<CustomMentionsEditor value="{{KEY1}}" onChange={vi.fn()} mentionData={baseMention} />);
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    expect(fakeRoot.clear).toHaveBeenCalled();
  });

  it('does not re-parse when mention nodes already represent the tokens', () => {
    vi.useFakeTimers();
    rootText = '{{KEY1}}';
    // a paragraph whose child is a mention node with getValue()==='KEY1'
    rootChildren = [
      {
        getChildren: () => [{ getValue: () => 'KEY1' }],
      },
    ];
    render(<CustomMentionsEditor value="{{KEY1}}" onChange={vi.fn()} mentionData={baseMention} />);
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    expect(fakeRoot.clear).not.toHaveBeenCalled();
  });

  it('handles empty value (clears and appends empty paragraph)', () => {
    vi.useFakeTimers();
    rootText = 'old content';
    render(<CustomMentionsEditor value="" onChange={vi.fn()} mentionData={baseMention} />);
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    expect(fakeRoot.clear).toHaveBeenCalled();
    expect(fakeRoot.append).toHaveBeenCalled();
  });
});

describe('SelectionActionPlugin / Add to vault', () => {
  function setupSelection({ collapsed = false, single = true } = {}) {
    selectionState = makeSelection({
      collapsed,
      single,
      selectedText: 'selected text',
      text: 'selected text',
      offset: 2,
      nodeKey: 'node-1',
    });
  }

  it('shows Add to vault button on a non-collapsed range selection then opens dialog', () => {
    renderEditor();
    isRange = true;
    setupSelection();
    act(() => fireUpdate());
    const addBtn = screen.getByText('Add to vault');
    fireEvent.click(addBtn);
    const dialog = screen.getByTestId('create-vault-dialog');
    expect(dialog).toHaveAttribute('data-open', 'true');
    expect(dialog).toHaveAttribute('data-value', 'selected text');
  });

  it('hides button when selection collapses', () => {
    renderEditor();
    isRange = true;
    setupSelection();
    act(() => fireUpdate());
    expect(screen.getByText('Add to vault')).toBeInTheDocument();
    // now collapse
    setupSelection({ collapsed: true });
    act(() => fireUpdate());
    expect(screen.queryByText('Add to vault')).not.toBeInTheDocument();
  });

  it('ignores empty selected text', () => {
    renderEditor();
    isRange = true;
    selectionState = makeSelection({
      collapsed: false,
      selectedText: '   ',
      text: '   ',
      offset: 0,
      nodeKey: 'node-1',
    });
    act(() => fireUpdate());
    expect(screen.queryByText('Add to vault')).not.toBeInTheDocument();
  });

  it('handles multi-node selection (selectionInfo null)', () => {
    renderEditor();
    isRange = true;
    setupSelection({ single: false });
    act(() => fireUpdate());
    fireEvent.click(screen.getByText('Add to vault'));
    expect(screen.getByTestId('create-vault-dialog')).toHaveAttribute('data-open', 'true');
  });
});

describe('handleVaultCreated', () => {
  it('inserts mention node replacing selected text (with before + after text)', () => {
    const onVaultCreated = vi.fn();
    renderEditor({ onVaultCreated });
    // Create a selection so selectionInfo is captured (startOffset 4, endOffset 10)
    isRange = true;
    selectionState = makeSelection({
      collapsed: false,
      selectedText: 'secret',
      text: 'pre secret post',
      offset: 4,
      nodeKey: 'tnode',
    });
    act(() => fireUpdate());
    fireEvent.click(screen.getByText('Add to vault'));

    // The text node containing the selection
    const textNode = {
      getKey: () => 'tnode',
      getTextContent: () => 'pre secret post',
      setTextContent: vi.fn(),
      insertAfter: vi.fn(),
      replace: vi.fn(),
      select: vi.fn(),
    };
    allTextNodes = [textNode];

    fireEvent.click(screen.getByTestId('vault-create-btn'));
    expect(onVaultCreated).toHaveBeenCalledWith({ key: 'NEW_KEY' });
    expect(textNode.setTextContent).toHaveBeenCalledWith('pre ');
    expect(createdMentionNodes.some((n) => n.value === 'NEW_KEY')).toBe(true);
  });

  it('replaces entire node when there is no before text and adds trailing space', () => {
    const onVaultCreated = vi.fn();
    renderEditor({ onVaultCreated });
    isRange = true;
    selectionState = makeSelection({
      collapsed: false,
      selectedText: 'whole',
      text: 'whole',
      offset: 0,
      nodeKey: 'tnode',
    });
    act(() => fireUpdate());
    fireEvent.click(screen.getByText('Add to vault'));

    const textNode = {
      getKey: () => 'tnode',
      getTextContent: () => 'whole',
      setTextContent: vi.fn(),
      insertAfter: vi.fn(),
      replace: vi.fn(),
      select: vi.fn(),
    };
    allTextNodes = [textNode];

    fireEvent.click(screen.getByTestId('vault-create-btn'));
    expect(textNode.replace).toHaveBeenCalled();
  });

  it('does nothing destructive when vaultData has no key', () => {
    const onVaultCreated = vi.fn();
    renderEditor({ onVaultCreated });
    isRange = true;
    selectionState = makeSelection({
      collapsed: false,
      selectedText: 'whole',
      text: 'whole',
      offset: 0,
      nodeKey: 'tnode',
    });
    act(() => fireUpdate());
    fireEvent.click(screen.getByText('Add to vault'));
    const before = createdMentionNodes.length;
    fireEvent.click(screen.getByTestId('vault-create-nokey'));
    expect(onVaultCreated).toHaveBeenCalled();
    expect(createdMentionNodes.length).toBe(before);
  });

  it('closes the dialog via onOpenChange', () => {
    renderEditor();
    isRange = true;
    selectionState = makeSelection({
      collapsed: false,
      selectedText: 'sel',
      text: 'sel',
      offset: 0,
      nodeKey: 'tnode',
    });
    act(() => fireUpdate());
    fireEvent.click(screen.getByText('Add to vault'));
    expect(screen.getByTestId('create-vault-dialog')).toHaveAttribute('data-open', 'true');
    fireEvent.click(screen.getByTestId('vault-close-btn'));
    expect(screen.getByTestId('create-vault-dialog')).toHaveAttribute('data-open', 'false');
  });
});

describe('ClipboardPlugin', () => {
  it('forwards pasted files to onFilePaste', () => {
    const onFilePaste = vi.fn();
    renderEditor({ onFilePaste });
    // Capture the paste handler via the root listener add/removeEventListener
    const handlers = {};
    const rootEl = {
      addEventListener: (ev, cb) => {
        handlers[ev] = cb;
      },
      removeEventListener: vi.fn(),
    };
    act(() => rootListeners.forEach((l) => l(rootEl, null)));
    const file = { name: 'a.png', size: 10, type: 'image/png' };
    const event = {
      clipboardData: {
        files: [file],
        items: [
          { kind: 'file', getAsFile: () => file }, // duplicate, deduped
          { kind: 'string', getAsFile: () => null },
        ],
      },
      preventDefault: vi.fn(),
    };
    act(() => handlers.paste && handlers.paste(event));
    expect(event.preventDefault).toHaveBeenCalled();
    expect(onFilePaste).toHaveBeenCalledTimes(1);
    // forEach passes (file, index, array) so assert on the first arg only
    expect(onFilePaste.mock.calls[0][0]).toBe(file);
  });

  it('adds unique file from clipboard items fallback', () => {
    const onFilePaste = vi.fn();
    renderEditor({ onFilePaste });
    const handlers = {};
    const rootEl = {
      addEventListener: (ev, cb) => {
        handlers[ev] = cb;
      },
      removeEventListener: vi.fn(),
    };
    act(() => rootListeners.forEach((l) => l(rootEl, null)));
    const itemFile = { name: 'b.jpg', size: 5, type: 'image/jpeg' };
    const event = {
      clipboardData: {
        files: [],
        items: [{ kind: 'file', getAsFile: () => itemFile }],
      },
      preventDefault: vi.fn(),
    };
    act(() => handlers.paste(event));
    expect(onFilePaste.mock.calls[0][0]).toBe(itemFile);
  });

  it('does nothing when no files present', () => {
    const onFilePaste = vi.fn();
    renderEditor({ onFilePaste });
    const handlers = {};
    const rootEl = {
      addEventListener: (ev, cb) => {
        handlers[ev] = cb;
      },
      removeEventListener: vi.fn(),
    };
    act(() => rootListeners.forEach((l) => l(rootEl, null)));
    const event = {
      clipboardData: { files: [], items: [] },
      preventDefault: vi.fn(),
    };
    act(() => handlers.paste(event));
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(onFilePaste).not.toHaveBeenCalled();
  });
});

describe('AtMentionPlugin', () => {
  const users = [
    { id: 'u1', name: 'Alice', email: 'alice@x.com' },
    { id: 'u2', name: 'Bob', email: 'bob@x.com' },
  ];

  it('fetches base users on mount and opens dropdown on @ typing', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalledWith('', 30, 0));

    // simulate typing "@" — collapsed range selection with text node containing @
    isRange = true;
    selectionState = makeSelection({ text: 'hi @', offset: 4, nodeKey: 'an1' });
    act(() => fireUpdate());
    await waitFor(() => expect(screen.getByTestId('user-picker')).toBeInTheDocument());
    expect(screen.getByTestId('user-picker')).toHaveAttribute('data-count', '2');
  });

  it('selecting a user inserts a UserMentionNode (before text path)', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());

    isRange = true;
    selectionState = makeSelection({ text: 'hi @', offset: 4, nodeKey: 'an1' });
    const node = selectionState.__node;
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');

    nodesOfTypeResult = []; // not already mentioned
    fireEvent.click(screen.getByTestId('pick-u1'));
    // before text "hi " present so setTextContent + insertAfter used
    expect(node.setTextContent).toHaveBeenCalledWith('hi ');
    expect(node.insertAfter).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument());
  });

  it('selecting a user with no before text replaces the node', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());

    isRange = true;
    selectionState = makeSelection({ text: '@', offset: 1, nodeKey: 'an1' });
    const node = selectionState.__node;
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');

    fireEvent.click(screen.getByTestId('pick-u2'));
    expect(node.replace).toHaveBeenCalled();
  });

  it('does not insert a duplicate user mention', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());

    isRange = true;
    selectionState = makeSelection({ text: 'hi @', offset: 4, nodeKey: 'an1' });
    const node = selectionState.__node;
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');

    // already mentioned alice
    nodesOfTypeResult = [{ __email: 'alice@x.com' }];
    fireEvent.click(screen.getByTestId('pick-u1'));
    expect(node.setTextContent).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument());
  });

  it('arrow keys navigate, Enter selects active user', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());

    isRange = true;
    selectionState = makeSelection({ text: 'hi @', offset: 4, nodeKey: 'an1' });
    const node = selectionState.__node;
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');

    const e = { preventDefault: vi.fn() };
    act(() => {
      expect(fireCommand('KEY_ARROW_DOWN_COMMAND', e)).toBe(true);
    });
    await waitFor(() =>
      expect(screen.getByTestId('user-picker')).toHaveAttribute('data-active', '1')
    );
    act(() => {
      expect(fireCommand('KEY_ARROW_UP_COMMAND', e)).toBe(true);
    });
    await waitFor(() =>
      expect(screen.getByTestId('user-picker')).toHaveAttribute('data-active', '0')
    );

    // Enter via critical-priority handler selects active user
    nodesOfTypeResult = [];
    act(() => {
      fireCommand('KEY_ENTER_COMMAND', e);
    });
    expect(node.setTextContent).toHaveBeenCalled();
  });

  it('Escape closes the user dropdown', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: 'hi @', offset: 4, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');
    act(() => {
      expect(fireCommand('KEY_ESCAPE_COMMAND')).toBe(true);
    });
    await waitFor(() => expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument());
  });

  it('closes dropdown when @ removed / space typed / cursor not in text', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());

    isRange = true;
    selectionState = makeSelection({ text: 'hi @bob', offset: 7, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');

    // now a space after @ -> dismiss
    selectionState = makeSelection({ text: 'hi @bob now', offset: 11, nodeKey: 'an1' });
    act(() => fireUpdate());
    await waitFor(() => expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument());
  });

  it('does not open when selection is not collapsed range', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({
      text: '@',
      offset: 0,
      nodeKey: 'x',
      collapsed: false,
      selectedText: '@',
    });
    act(() => fireUpdate());
    expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument();
  });

  it('does not open when there is no @ in text', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: 'no at sign', offset: 5, nodeKey: 'an1' });
    act(() => fireUpdate());
    expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument();
  });

  it('triggers debounced search for 3+ char query and supports load-more pagination', async () => {
    // First mount returns a full page so hasMore becomes true
    const fullPage = Array.from({ length: 30 }, (_, i) => ({
      id: `f${i}`,
      name: `N${i}`,
      email: `n${i}@x.com`,
    }));
    searchUsersImpl = vi.fn(() => Promise.resolve(fullPage));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalledWith('', 30, 0));

    isRange = true;
    selectionState = makeSelection({ text: 'hi @abc', offset: 7, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');
    // 3+ char query "abc" -> debounced search invoked
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalledWith('abc', 30, 0));

    // load more (hasMore true because full page)
    await waitFor(() =>
      expect(screen.getByTestId('user-picker')).toHaveAttribute('data-hasmore', 'true')
    );
    const nextPage = [{ id: 'np1', name: 'Next', email: 'next@x.com' }];
    searchUsersImpl = vi.fn(() => Promise.resolve(nextPage));
    fireEvent.click(screen.getByTestId('load-more'));
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalledWith('abc', 30, 30));
  });

  it('normalizes users from {items}/{users}/{data} shapes and snake_case fields', async () => {
    searchUsersImpl = vi.fn(() =>
      Promise.resolve({
        items: [
          {
            id: 'p1',
            first_name: 'Jane',
            last_name: 'Doe',
            email: 'jane@x.com',
            profile_picture: 'pic',
          },
        ],
      })
    );
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: '@', offset: 1, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');
    expect(screen.getByTestId('pick-p1')).toHaveTextContent('Jane Doe');
  });

  it('normalizes users from {users} response shape', async () => {
    searchUsersImpl = vi.fn(() =>
      Promise.resolve({ users: [{ id: 'us1', name: 'Sam', email: 'sam@x.com' }] })
    );
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: '@', offset: 1, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');
    expect(screen.getByTestId('pick-us1')).toHaveTextContent('Sam');
  });

  it('normalizes users from {data} response shape with username fallback', async () => {
    searchUsersImpl = vi.fn(() =>
      Promise.resolve({ data: [{ id: 'd1', username: 'dee', email: 'dee@x.com', color: 'red' }] })
    );
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: '@', offset: 1, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');
    expect(screen.getByTestId('pick-d1')).toHaveTextContent('dee');
  });

  it('treats an unrecognized response shape as an empty list', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve({ weird: true }));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: '@', offset: 1, nodeKey: 'an1' });
    act(() => fireUpdate());
    // No users -> dropdown renders with zero entries
    await screen.findByTestId('user-picker');
    expect(screen.getByTestId('user-picker')).toHaveAttribute('data-count', '0');
  });

  it('arrow keys are no-ops when the filtered list is empty', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve([]));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: '@', offset: 1, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');
    expect(fireCommand('KEY_ARROW_DOWN_COMMAND', { preventDefault: vi.fn() })).toBe(false);
    expect(fireCommand('KEY_ARROW_UP_COMMAND', { preventDefault: vi.fn() })).toBe(false);
  });

  it('Enter is a no-op (returns false) when the filtered list is empty', async () => {
    searchUsersImpl = vi.fn(() => Promise.resolve([]));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: '@', offset: 1, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');
    // critical-priority handler returns false -> command not handled
    const critical = commandListeners.find(
      (l) => l.cmd === 'KEY_ENTER_COMMAND' && l.priority === 4
    );
    expect(critical.handler({ preventDefault: vi.fn() })).toBe(false);
  });

  it('load-more is ignored when there are no more pages', async () => {
    // single short page -> hasMore false
    searchUsersImpl = vi.fn(() =>
      Promise.resolve([{ id: 'only', name: 'Only', email: 'o@x.com' }])
    );
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalledTimes(1));
    isRange = true;
    selectionState = makeSelection({ text: '@', offset: 1, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');
    expect(screen.getByTestId('user-picker')).toHaveAttribute('data-hasmore', 'false');
    fireEvent.click(screen.getByTestId('load-more'));
    // no extra fetch because hasMore is false
    expect(searchUsersImpl).toHaveBeenCalledTimes(1);
  });

  it('handleSelect bails out when the cursor node no longer matches', async () => {
    const users = [{ id: 'u1', name: 'Alice', email: 'alice@x.com' }];
    searchUsersImpl = vi.fn(() => Promise.resolve(users));
    renderEditor();
    await waitFor(() => expect(searchUsersImpl).toHaveBeenCalled());
    isRange = true;
    selectionState = makeSelection({ text: 'hi @', offset: 4, nodeKey: 'an1' });
    act(() => fireUpdate());
    await screen.findByTestId('user-picker');

    // Now move the live selection to a *different* node key so the guard
    // (node.getKey() !== mentionState.nodeKey) returns early.
    const otherNode = selectionState.__node;
    otherNode.getKey = () => 'different-node';
    nodesOfTypeResult = [];
    fireEvent.click(screen.getByTestId('pick-u1'));
    expect(otherNode.setTextContent).not.toHaveBeenCalled();
    // dropdown still closes
    await waitFor(() => expect(screen.queryByTestId('user-picker')).not.toBeInTheDocument());
  });
});

describe('VaultMentionConvertPlugin transform', () => {
  it('registers a node transform that converts {{KEY}} text into a mention', () => {
    renderEditor();
    expect(nodeTransforms.length).toBeGreaterThan(0);
    const transform = nodeTransforms[0].fn;
    const node = {
      getTextContent: () => 'before {{KEY1}} after',
      replace: vi.fn(),
      insertBefore: vi.fn(),
      insertAfter: vi.fn(),
    };
    act(() => transform(node));
    expect(node.replace).toHaveBeenCalled();
    expect(createdMentionNodes.some((n) => n.value === 'KEY1')).toBe(true);
  });

  it('transform ignores invalid keys', () => {
    renderEditor();
    const transform = nodeTransforms[0].fn;
    const node = {
      getTextContent: () => 'before {{NOPE}} after',
      replace: vi.fn(),
      insertBefore: vi.fn(),
      insertAfter: vi.fn(),
    };
    act(() => transform(node));
    expect(node.replace).not.toHaveBeenCalled();
  });
});

describe('CustomVaultMentionComponent tooltip', () => {
  // The vault mention component is created via createBeautifulMentionNode and is
  // not directly rendered in our mock path; exercise the menu/tooltip pieces
  // through the rendered structure instead.
  it('renders the tooltip provider wrapper', () => {
    renderEditor();
    expect(screen.getByTestId('tooltip-provider')).toBeInTheDocument();
  });
});
