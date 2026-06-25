import {
  forwardRef,
  useImperativeHandle,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { PlainTextPlugin } from '@lexical/react/LexicalPlainTextPlugin';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import {
  BeautifulMentionsPlugin,
  $createBeautifulMentionNode,
  createBeautifulMentionNode,
} from 'lexical-beautiful-mentions';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  $getRoot,
  $createTextNode,
  $getSelection,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  COMMAND_PRIORITY_HIGH,
  COMMAND_PRIORITY_CRITICAL,
  CLICK_COMMAND,
  $isRangeSelection,
  $createParagraphNode,
  DecoratorNode,
  $nodesOfType,
} from 'lexical';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

// Local imports
import { CreateVaultDialog } from '@/components/vault/CreateVaultDialog';
import { useVaultValue } from '@/hooks/use-vault-value';
import { debounce } from './utils';
import UserPickerDropdown from '@/components/agent/UserPickerDropdown';
import { searchUsers } from '@/services/userService';
import { getAgents } from '@/services/apiService';
import VaultMentionConvertPlugin from './VaultMentionConvertPlugin';

/**
 * Custom Mention Component with hover tooltip showing vault value
 */
function CustomVaultMentionComponent({ ref, value, children, ...other }) {
  const [isOpen, setIsOpen] = useState(false);
  const { value: vaultValue, loading, error } = useVaultValue(value, isOpen);

  const childText = Array.isArray(children) ? children.join('') : children;

  return (
    <Tooltip open={isOpen} onOpenChange={setIsOpen}>
      <TooltipTrigger asChild>
        <span
          {...other}
          ref={ref}
          className="inline-flex items-center px-1.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 text-xs font-medium"
        >
          {children}
          {typeof childText === 'string' && childText.startsWith('{{') ? '}}' : null}
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-sm break-words bg-tooltip-secondary text-tooltip-foreground"
      >
        {loading && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Loading...</span>
          </div>
        )}
        {error && !loading && <p className="text-xs text-destructive">Failed to fetch value</p>}
        {vaultValue !== null && !loading && !error && (
          <code className="text-xs whitespace-pre-wrap">{vaultValue || '(empty)'}</code>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

CustomVaultMentionComponent.displayName = 'CustomVaultMentionComponent';

CustomVaultMentionComponent.propTypes = {
  value: PropTypes.string.isRequired,
  children: PropTypes.node,
};

/**
 * Plugin to handle keyboard events
 */
function CustomKeyboardPlugin({ onKeyDown, isMentionMenuOpen }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        // If mention menu is open, let the plugin handle Enter (return false to allow beautiful-mentions)
        if (isMentionMenuOpen.current) {
          return false; // Let beautiful-mentions handle it
        }

        // Allow Shift+Enter for multiline input
        if (event?.shiftKey) {
          return false; // Let Lexical insert newline
        }

        // Otherwise, handle the enter key for sending message
        if (onKeyDown) {
          onKeyDown(event);
          // Return true to prevent Lexical's default behavior (inserting newline)
          return true;
        }
        return false;
      },
      COMMAND_PRIORITY_HIGH
    );
  }, [editor, onKeyDown, isMentionMenuOpen]);

  return null;
}

CustomKeyboardPlugin.propTypes = {
  onKeyDown: PropTypes.func,
  isMentionMenuOpen: PropTypes.object,
};

function SelectionActionPlugin({ onAddToVault }) {
  const [editor] = useLexicalComposerContext();
  const [selectionState, setSelectionState] = useState(null);

  // Debounced function to show the button
  const showSelectionButton = useMemo(
    () =>
      debounce((selectedText, rect, selectionInfo) => {
        setSelectionState({
          text: selectedText,
          x: rect.left + rect.width / 2,
          y: rect.top,
          selectionInfo,
        });
      }, 200),
    []
  );

  useEffect(() => {
    const removeListener = editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const selection = $getSelection();

        if ($isRangeSelection(selection) && !selection.isCollapsed()) {
          const selectedText = selection.getTextContent().trim();
          if (!selectedText) return;

          const domSelection = window.getSelection();
          if (!domSelection || domSelection.rangeCount === 0) return;

          const range = domSelection.getRangeAt(0);

          // Only store selection info for single-text-node selections
          const isSingleTextNodeSelection =
            selection.anchor.key === selection.focus.key &&
            selection.anchor.type === 'text' &&
            selection.focus.type === 'text';

          const selectionInfo = isSingleTextNodeSelection
            ? {
                nodeKey: selection.anchor.key,
                startOffset: Math.min(selection.anchor.offset, selection.focus.offset),
                endOffset: Math.max(selection.anchor.offset, selection.focus.offset),
              }
            : null;

          showSelectionButton(selectedText, range.getBoundingClientRect(), selectionInfo);
          return;
        }

        // Hide immediately if selection is collapsed or empty
        showSelectionButton.cancel();
        setSelectionState(null);
      });
    });

    return () => {
      showSelectionButton.cancel();
      removeListener();
    };
  }, [editor, showSelectionButton]);

  if (!selectionState) return null;

  return createPortal(
    <div
      className="fixed z-[10000] rounded-md border bg-popover shadow-md"
      style={{
        left: selectionState.x,
        top: selectionState.y - 40,
      }}
    >
      <button
        type="button"
        className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
        onClick={() => {
          onAddToVault(selectionState.text, selectionState.selectionInfo);
          setSelectionState(null);
        }}
      >
        <span className="font-mono text-base">{'{ }'}</span>
        <span>Add to vault</span>
      </button>
    </div>,
    document.body
  );
}

SelectionActionPlugin.propTypes = {
  onAddToVault: PropTypes.func.isRequired,
};

/**
 * Plugin to intercept clipboard paste events and forward files to the parent.
 * Text pastes fall through to Lexical's default handling.
 */

function ClipboardPlugin({ onFilePaste }) {
  const [editor] = useLexicalComposerContext();

  const handlePaste = useCallback(
    (event) => {
      if (!onFilePaste) return;

      const clipboardData = event.clipboardData;
      if (!clipboardData) return;

      const files = [];

      // Files directly available
      files.push(...Array.from(clipboardData.files));

      // Fallback from clipboard items
      Array.from(clipboardData.items).forEach((item) => {
        if (item.kind === 'file') {
          const file = item.getAsFile();

          if (
            file &&
            !files.some((f) => f.name === file.name && f.size === file.size && f.type === file.type)
          ) {
            files.push(file);
          }
        }
      });

      if (files.length > 0) {
        event.preventDefault();
        files.forEach(onFilePaste);
      }
    },
    [onFilePaste]
  );

  useEffect(() => {
    return editor.registerRootListener((rootElement, prevRootElement) => {
      prevRootElement?.removeEventListener('paste', handlePaste);
      rootElement?.addEventListener('paste', handlePaste);
    });
  }, [editor, handlePaste]);

  return null;
}

ClipboardPlugin.propTypes = {
  onFilePaste: PropTypes.func,
};

// ---------------------------------------------------------------------------
// Normalise a raw user object from the API into the shape UserPickerDropdown expects
// ---------------------------------------------------------------------------
function normalizeUser(u) {
  const firstName = u.firstName ?? u.first_name ?? '';
  const lastName = u.lastName ?? u.last_name ?? '';
  const name = u.name ?? u.username ?? `${firstName} ${lastName}`.trim();
  return {
    id: u.id,
    name,
    firstName,
    lastName,
    email: u.email ?? '',
    avatar: u.avatar ?? u.profile_picture ?? undefined,
    color: u.color ?? undefined,
  };
}

function normalizeUsersResponse(response) {
  if (Array.isArray(response)) return response.map(normalizeUser);
  if (Array.isArray(response?.items)) return response.items.map(normalizeUser);
  if (Array.isArray(response?.users)) return response.users.map(normalizeUser);
  if (Array.isArray(response?.data)) return response.data.map(normalizeUser);
  return [];
}

// ---------------------------------------------------------------------------
// UserMentionNode — inline decorator that shows @Name but serializes @email
// ---------------------------------------------------------------------------
function UserMentionChip({ name }) {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 text-xs font-medium">
      @{name}
    </span>
  );
}

UserMentionChip.propTypes = {
  name: PropTypes.string.isRequired,
};

class UserMentionNode extends DecoratorNode {
  static getType() {
    return 'user-mention';
  }

  static clone(node) {
    return new UserMentionNode(node.__name, node.__email, node.__key);
  }

  static isInline() {
    return true;
  }

  constructor(name, email, key) {
    super(key);
    this.__name = name;
    this.__email = email;
  }

  createDOM() {
    return document.createElement('span');
  }

  updateDOM() {
    return false;
  }

  // What gets written into the raw text / sent to the backend
  getTextContent() {
    return `@${this.__email}`;
  }

  static importJSON(serializedNode) {
    return new UserMentionNode(serializedNode.name, serializedNode.email);
  }

  exportJSON() {
    return {
      ...super.exportJSON(),
      type: 'user-mention',
      version: 1,
      name: this.__name,
      email: this.__email,
    };
  }

  decorate() {
    return <UserMentionChip name={this.__name} />;
  }
}

function $createUserMentionNode(name, email) {
  return new UserMentionNode(name, email);
}

// ---------------------------------------------------------------------------
// AgentMentionNode — inline decorator that shows @AgentName but serializes to
// nothing. The mention is a "run-mode" marker, not prompt content: the chosen
// agent is surfaced to the parent via onAgentChange and the typed text becomes
// the agent prompt. Keeping getTextContent() empty ensures the agent token is
// never injected into the message string sent to the model.
// ---------------------------------------------------------------------------
function AgentMentionChip({ name }) {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
      @{name}
    </span>
  );
}

AgentMentionChip.propTypes = {
  name: PropTypes.string.isRequired,
};

class AgentMentionNode extends DecoratorNode {
  static getType() {
    return 'agent-mention';
  }

  static clone(node) {
    return new AgentMentionNode(node.__agent, node.__key);
  }

  static isInline() {
    return true;
  }

  constructor(agent, key) {
    super(key);
    this.__agent = agent;
  }

  createDOM() {
    return document.createElement('span');
  }

  updateDOM() {
    return false;
  }

  // The agent marker contributes no text to the prompt that is sent.
  getTextContent() {
    return '';
  }

  getAgent() {
    return this.__agent;
  }

  static importJSON(serializedNode) {
    return new AgentMentionNode(serializedNode.agent);
  }

  exportJSON() {
    return {
      ...super.exportJSON(),
      type: 'agent-mention',
      version: 1,
      agent: this.__agent,
    };
  }

  decorate() {
    return <AgentMentionChip name={this.__agent?.name ?? 'Agent'} />;
  }
}

function $createAgentMentionNode(agent) {
  return new AgentMentionNode(agent);
}

/**
 * Plugin that detects `@` typing and shows UserPickerDropdown at the cursor.
 * Inserts a UserMentionNode (displays @Name, serializes @email to backend).
 * Supports infinite-scroll pagination: next page loads when the list is scrolled to the bottom.
 */
const USER_MENTION_LIMIT = 30;

function AtMentionPlugin({ enableAgents = false, onAgentChange }) {
  const [editor] = useLexicalComposerContext();
  const [mentionState, setMentionState] = useState(null);
  const [users, setUsers] = useState([]);
  const [agents, setAgents] = useState([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [baseUsers, setBaseUsers] = useState([]); // initial "" results — used when query < 3 chars
  // tracks the query string used for the current paginated result set
  const currentQueryRef = useRef('');
  const basePaginationRef = useRef({ offset: USER_MENTION_LIMIT, hasMore: false });
  const lastQueryRef = useRef(''); // tracks query text to skip cursor-only updates
  // latest-value refs — safe to read inside registered commands without stale closure
  const filteredUsersRef = useRef([]);
  const activeIndexRef = useRef(0);
  // mentionState: { query, x, y, nodeKey, atIndex }
  const dropdownRef = useRef(null);

  // Compute the locally-filtered list (same filter as UserPickerDropdown)
  const _mentionQuery = mentionState?.query ?? '';
  // For < 3-char queries always show the initial "all users" list so re-opening
  // the dropdown after a previous search never shows stale filtered results.
  const _baseList = _mentionQuery.length >= 3 ? users : baseUsers;
  const filteredUsers = _mentionQuery
    ? _baseList.filter(
        (u) =>
          u.name?.toLowerCase().includes(_mentionQuery.toLowerCase()) ||
          u.email?.toLowerCase().includes(_mentionQuery.toLowerCase())
      )
    : _baseList;
  // Locally-filtered agents (small list, no pagination). Only when enabled.
  const filteredAgents = !enableAgents
    ? []
    : _mentionQuery
      ? agents.filter(
          (a) =>
            a.name?.toLowerCase().includes(_mentionQuery.toLowerCase()) ||
            a.description?.toLowerCase().includes(_mentionQuery.toLowerCase())
        )
      : agents;
  // Flat pick list spanning agents first, then users — matches the dropdown's
  // flat index so keyboard navigation and the active highlight stay aligned.
  const pickItems = [
    ...filteredAgents.map((a) => ({ kind: 'agent', item: a })),
    ...filteredUsers.map((u) => ({ kind: 'user', item: u })),
  ];
  // Keep latest-value refs in sync after every render (useLayoutEffect avoids the render-phase ref warning)
  useLayoutEffect(() => {
    filteredUsersRef.current = pickItems;
    activeIndexRef.current = activeIndex;
  });

  // Fetch users on mount with empty query — result stored as the permanent base list
  useEffect(() => {
    searchUsers('', USER_MENTION_LIMIT, 0)
      .then((data) => {
        const normalized = normalizeUsersResponse(data);
        setBaseUsers(normalized);
        setUsers(normalized);
        setHasMore(normalized.length === USER_MENTION_LIMIT);
        setOffset(USER_MENTION_LIMIT);
        basePaginationRef.current = {
          offset: USER_MENTION_LIMIT,
          hasMore: normalized.length === USER_MENTION_LIMIT,
        };
      })
      .catch(() => {});
  }, []);

  // Fetch the available agents once (only when this editor enables agent mentions)
  useEffect(() => {
    if (!enableAgents) return;
    let cancelled = false;
    getAgents()
      .then((res) => {
        const data = res?.data ?? res;
        const list = Array.isArray(data) ? data : [];
        if (!cancelled) setAgents(list.filter((a) => a.isFlow === false));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enableAgents]);

  // Report the currently-mentioned agent (or null) to the parent on every edit,
  // so adding AND removing the chip both keep the parent's run target in sync.
  const onAgentChangeRef = useRef(onAgentChange);
  useLayoutEffect(() => {
    onAgentChangeRef.current = onAgentChange;
  });
  useEffect(() => {
    if (!enableAgents) return;
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const nodes = $nodesOfType(AgentMentionNode);
        onAgentChangeRef.current?.(nodes.length ? nodes[0].getAgent() : null);
      });
    });
  }, [editor, enableAgents]);

  // Debounced search — fires when query reaches 3+ characters (resets pagination)
  const debouncedSearch = useMemo(
    () =>
      debounce((query) => {
        searchUsers(query, USER_MENTION_LIMIT, 0)
          .then((data) => {
            const normalized = normalizeUsersResponse(data);
            setUsers(normalized);
            setHasMore(normalized.length === USER_MENTION_LIMIT);
            setOffset(USER_MENTION_LIMIT);
          })
          .catch(() => {});
      }, 500),
    []
  );

  useEffect(() => {
    if (!mentionState) {
      debouncedSearch.cancel();
      lastQueryRef.current = '';
      return;
    }
    const query = mentionState.query;
    // Skip if only cursor position changed — query text is identical
    if (query === lastQueryRef.current) return;
    lastQueryRef.current = query;
    if (query.length >= 3) {
      currentQueryRef.current = query;
      debouncedSearch(query);
    } else {
      debouncedSearch.cancel();
      currentQueryRef.current = '';
      setOffset(basePaginationRef.current.offset);
      setHasMore(basePaginationRef.current.hasMore);
    }
  }, [mentionState, debouncedSearch]);

  // Load next page when user scrolls to the bottom of the dropdown
  const handleLoadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const searchQuery = currentQueryRef.current;
    const apiQuery = searchQuery.length >= 3 ? searchQuery : '';
    searchUsers(apiQuery, USER_MENTION_LIMIT, offset)
      .then((data) => {
        const normalized = normalizeUsersResponse(data);
        if (apiQuery.length >= 3) {
          setUsers((prev) => [...prev, ...normalized]);
        } else {
          setBaseUsers((prev) => [...prev, ...normalized]);
        }
        const nextOffset = offset + USER_MENTION_LIMIT;
        const nextHasMore = normalized.length === USER_MENTION_LIMIT;
        setHasMore(nextHasMore);
        setOffset(nextOffset);
        if (!apiQuery) {
          basePaginationRef.current = { offset: nextOffset, hasMore: nextHasMore };
        }
      })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  }, [loadingMore, hasMore, offset]);

  // Arrow-key navigation inside the dropdown
  useEffect(() => {
    if (!mentionState) return;
    const removeDown = editor.registerCommand(
      KEY_ARROW_DOWN_COMMAND,
      (e) => {
        const len = filteredUsersRef.current.length;
        if (len === 0) return false;
        e?.preventDefault();
        setActiveIndex((prev) => (prev + 1) % len);
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );
    const removeUp = editor.registerCommand(
      KEY_ARROW_UP_COMMAND,
      (e) => {
        const len = filteredUsersRef.current.length;
        if (len === 0) return false;
        e?.preventDefault();
        setActiveIndex((prev) => (prev - 1 + len) % len);
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );
    return () => {
      removeDown();
      removeUp();
    };
  }, [editor, mentionState]);

  // Reposition by direct DOM mutation — avoids setState-in-effect lint errors
  useLayoutEffect(() => {
    const el = dropdownRef.current;
    if (!el || !mentionState) return;

    const { x, y } = mentionState;
    const vpWidth = window.innerWidth;
    const elH = el.offsetHeight;
    const elW = el.offsetWidth;
    const GAP = 6;
    const LINE_H = 22; // approximate cursor line height

    // Prefer above the cursor; fall back to below when there isn't enough room
    const top = y - elH - GAP >= 0 ? y - elH - GAP : y + LINE_H + GAP;

    // Clamp horizontally so the dropdown never overflows the viewport
    let left = x;
    if (left + elW > vpWidth - 8) left = vpWidth - elW - 8;
    left = Math.max(8, left);

    el.style.top = `${top}px`;
    el.style.left = `${left}px`;
    el.style.visibility = 'visible';
  }, [mentionState]);

  // Close on Escape
  useEffect(() => {
    if (!mentionState) return;
    return editor.registerCommand(
      KEY_ESCAPE_COMMAND,
      () => {
        setMentionState(null);
        return true;
      },
      COMMAND_PRIORITY_HIGH
    );
  }, [editor, mentionState]);

  // Track cursor to detect `@` being typed
  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
          setMentionState(null);
          return;
        }

        const anchor = selection.anchor;
        if (anchor.type !== 'text') {
          setMentionState(null);
          return;
        }

        const node = anchor.getNode();
        const textUpToCursor = node.getTextContent().slice(0, anchor.offset);
        const atIndex = textUpToCursor.lastIndexOf('@');

        if (atIndex === -1) {
          setMentionState(null);
          return;
        }

        const query = textUpToCursor.slice(atIndex + 1);
        // Dismiss if there is a space between `@` and cursor (user moved on)
        if (query.includes(' ')) {
          setMentionState(null);
          return;
        }

        // Position dropdown at the cursor using the DOM selection
        const domSel = window.getSelection();
        if (!domSel || domSel.rangeCount === 0) {
          setMentionState(null);
          return;
        }
        const rect = domSel.getRangeAt(0).getBoundingClientRect();

        setMentionState({
          query,
          x: rect.left,
          y: rect.top,
          nodeKey: node.getKey(),
          atIndex,
        });
      });
    });
  }, [editor]);

  // Insert a UserMentionNode so the editor shows @Name but serializes @email
  const handleSelect = useCallback(
    (user) => {
      // Prevent inserting the same user more than once
      let alreadyMentioned = false;
      editor.getEditorState().read(() => {
        alreadyMentioned = $nodesOfType(UserMentionNode).some((n) => n.__email === user.email);
      });
      if (alreadyMentioned) {
        setMentionState(null);
        return;
      }

      editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !mentionState) return;

        const anchor = selection.anchor;
        const node = anchor.getNode();
        if (node.getKey() !== mentionState.nodeKey) return;

        const full = node.getTextContent();
        const before = full.slice(0, mentionState.atIndex);
        const after = full.slice(anchor.offset);

        const mentionNode = $createUserMentionNode(user.name, user.email);
        const afterNode = $createTextNode(after || ' ');

        if (before) {
          node.setTextContent(before);
          node.insertAfter(mentionNode);
        } else {
          node.replace(mentionNode);
        }
        mentionNode.insertAfter(afterNode);
        afterNode.select(after ? 0 : 1, after ? 0 : 1);
      });
      setMentionState(null);
    },
    [editor, mentionState]
  );

  // Insert an AgentMentionNode (shows @AgentName, serializes to nothing). Only a
  // single agent mention is allowed — any existing one is replaced.
  const handleSelectAgent = useCallback(
    (agent) => {
      editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !mentionState) return;

        const anchor = selection.anchor;
        const node = anchor.getNode();
        if (node.getKey() !== mentionState.nodeKey) return;

        // Enforce one agent per message
        $nodesOfType(AgentMentionNode).forEach((n) => n.remove());

        const full = node.getTextContent();
        const before = full.slice(0, mentionState.atIndex);
        const after = full.slice(anchor.offset);

        const mentionNode = $createAgentMentionNode(agent);
        const afterNode = $createTextNode(after || ' ');

        if (before) {
          node.setTextContent(before);
          node.insertAfter(mentionNode);
        } else {
          node.replace(mentionNode);
        }
        mentionNode.insertAfter(afterNode);
        afterNode.select(after ? 0 : 1, after ? 0 : 1);
      });
      setMentionState(null);
    },
    [editor, mentionState]
  );

  // Branch a flat pick-list entry ({ kind, item }) to the right handler
  const handlePick = useCallback(
    (entry) => {
      if (!entry) return;
      if (entry.kind === 'agent') handleSelectAgent(entry.item);
      else handleSelect(entry.item);
    },
    [handleSelect, handleSelectAgent]
  );

  // Enter key selects the active item — CRITICAL priority beats the send-message handler
  useEffect(() => {
    if (!mentionState) return;
    return editor.registerCommand(
      KEY_ENTER_COMMAND,
      (e) => {
        const filtered = filteredUsersRef.current;
        if (filtered.length === 0) return false;
        const entry = filtered[activeIndexRef.current] ?? filtered[0];
        if (!entry) return false;
        e?.preventDefault();
        handlePick(entry);
        return true;
      },
      COMMAND_PRIORITY_CRITICAL
    );
  }, [editor, mentionState, handlePick]);

  if (!mentionState) return null;

  return createPortal(
    <div
      ref={dropdownRef}
      className="fixed z-[10000]"
      style={{ visibility: 'hidden', top: 0, left: 0 }}
    >
      <UserPickerDropdown
        users={filteredUsers}
        agents={filteredAgents}
        onSelect={handleSelect}
        onSelectAgent={handleSelectAgent}
        onLoadMore={handleLoadMore}
        hasMore={hasMore}
        loadingMore={loadingMore}
        activeIndex={activeIndex}
      />
    </div>,
    document.body
  );
}

AtMentionPlugin.propTypes = {
  enableAgents: PropTypes.bool,
  onAgentChange: PropTypes.func,
};

/**
 * Plugin to track mention trigger characters and trigger dropdown on click
 */
function CustomTriggerTrackerPlugin({ hasTriggerRef, mentionTriggers = [] }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    // Track changes to detect mention trigger character
    const removeUpdateListener = editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const root = $getRoot();
        const textContent = root.getTextContent();
        hasTriggerRef.current = Array.isArray(mentionTriggers)
          ? mentionTriggers.some((trigger) => textContent.includes(trigger))
          : false;
      });
    });

    // Function to check and trigger dropdown if cursor is after trigger
    const checkAndTriggerDropdown = () => {
      if (hasTriggerRef.current) {
        editor.update(() => {
          const selection = $getSelection();
          if (selection) {
            const root = $getRoot();
            const textContent = root.getTextContent();

            // Find all trigger positions
            const triggerPositions = [];
            if (Array.isArray(mentionTriggers)) {
              for (const trigger of mentionTriggers) {
                if (!trigger) continue;
                let pos = textContent.indexOf(trigger);
                while (pos !== -1) {
                  triggerPositions.push(pos);
                  pos = textContent.indexOf(trigger, pos + trigger.length);
                }
              }
            }

            if (triggerPositions.length > 0) {
              const anchor = selection.anchor;

              // Get cursor position in the full text
              let cursorOffset = 0;
              const children = root.getChildren();
              let found = false;

              for (const child of children) {
                const childText = child.getTextContent();
                const childChildren = child.getChildren ? child.getChildren() : [];

                for (const node of childChildren) {
                  if (node === anchor.getNode()) {
                    cursorOffset += anchor.offset;
                    found = true;
                    break;
                  }
                  cursorOffset += node.getTextContent().length;
                }

                if (found) break;
                if (childChildren.length === 0) {
                  cursorOffset += childText.length;
                }
              }

              // Check if cursor is right after any trigger (within 5 characters)
              for (const triggerPos of triggerPositions) {
                if (cursorOffset >= triggerPos && cursorOffset <= triggerPos + 5) {
                  // Force re-position cursor to trigger the dropdown
                  try {
                    const node = anchor.getNode();
                    const currentOffset = anchor.offset;
                    // Simulate typing to trigger the mention plugin
                    if (currentOffset > 0) {
                      node.select(currentOffset, currentOffset);
                    }
                  } catch {
                    // Fallback: just ensure cursor is in the right place
                  }
                  break;
                }
              }
            }
          }
        });
      }
    };

    // Listen for click events
    const removeClickListener = editor.registerCommand(
      CLICK_COMMAND,
      () => {
        // Small delay to ensure editor state is updated after click
        setTimeout(checkAndTriggerDropdown, 10);
        return false;
      },
      COMMAND_PRIORITY_HIGH
    );

    // Listen for focus events (when editor regains focus after toggle)
    const removeFocusListener = editor.registerRootListener((rootElement) => {
      if (rootElement) {
        const handleFocus = () => {
          setTimeout(checkAndTriggerDropdown, 10);
        };
        rootElement.addEventListener('focus', handleFocus);

        return () => {
          rootElement.removeEventListener('focus', handleFocus);
        };
      }
    });

    return () => {
      removeUpdateListener();
      removeClickListener();
      removeFocusListener();
    };
  }, [editor, hasTriggerRef, mentionTriggers]);

  return null;
}

CustomTriggerTrackerPlugin.propTypes = {
  hasTriggerRef: PropTypes.object,
  mentionTriggers: PropTypes.arrayOf(PropTypes.string),
};

/**
 * Plugin to expose editor methods via ref
 */
function CustomEditorRefPlugin({ editorRef, editorInstanceRef }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (editorInstanceRef) {
      editorInstanceRef.current = editor;
    }
  }, [editor, editorInstanceRef]);

  useImperativeHandle(editorRef, () => ({
    focus: () => {
      editor.focus();
    },
    clear: () => {
      editor.update(() => {
        const root = $getRoot();
        root.clear();
      });
    },
    getEditor: () => editor,
  }));

  return null;
}

CustomEditorRefPlugin.propTypes = {
  editorRef: PropTypes.object,
  editorInstanceRef: PropTypes.object,
};

/**
 * Plugin to sync external value changes to the editor
 */

function CustomValueSyncPlugin({ value, mentionData }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      editor.update(() => {
        const root = $getRoot();
        const currentText = root.getTextContent();
        const normalizedValue = value ?? '';

        // Build the valid mention keys set early so we can use it in the skip check below
        const validMentionKeys = new Set(mentionData?.map((item) => item.value) || []);

        if (currentText === normalizedValue) {
          // Even when text matches, pasted /VAR or {{VAR}} tokens may still be
          // plain text nodes rather than mention nodes.  Check both patterns.
          const pendingMentions =
            validMentionKeys.size > 0
              ? [
                  ...[...normalizedValue.matchAll(/\{\{([A-Z_][A-Z0-9_]*)\}\}/g)].map((m) => m[1]),
                  ...[...normalizedValue.matchAll(/(?<![A-Za-z0-9])\/([A-Z_][A-Z0-9_]+)/g)].map(
                    (m) => m[1]
                  ),
                ].filter((key) => validMentionKeys.has(key))
              : [];

          if (pendingMentions.length === 0) return;

          // Count values that are already stored as mention nodes so duplicate
          // {{KEY}} occurrences are only considered satisfied when each occurrence
          // is represented by a corresponding mention node.
          const existingMentionCounts = new Map();
          for (const p of root.getChildren()) {
            for (const child of p.getChildren?.() ?? []) {
              if (typeof child.getValue === 'function') {
                const value = child.getValue();
                existingMentionCounts.set(value, (existingMentionCounts.get(value) || 0) + 1);
              }
            }
          }
          const pendingMentionCounts = new Map();
          for (const key of pendingMentions) {
            pendingMentionCounts.set(key, (pendingMentionCounts.get(key) || 0) + 1);
          }
          // All patterns already have enough mention nodes — nothing to do
          if (
            [...pendingMentionCounts.entries()].every(
              ([key, count]) => (existingMentionCounts.get(key) || 0) >= count
            )
          ) {
            return;
          }
          // Otherwise fall through and re-parse so plain text becomes mention nodes
        }

        root.clear();

        const paragraph = $createParagraphNode();

        if (normalizedValue.length > 0) {
          // Parse the text for mentions (both "{{KEY}}" and "/KEY") and create appropriate nodes

          const braceRegex = /\{\{([A-Z_][A-Z0-9_]*)\}\}/g;
          const slashRegex = /\/([A-Z_][A-Z0-9_]*)/g;

          let index = 0;

          while (index < normalizedValue.length) {
            braceRegex.lastIndex = index;
            slashRegex.lastIndex = index;

            const braceMatch = braceRegex.exec(normalizedValue);
            const slashMatch = slashRegex.exec(normalizedValue);

            let nextMatch = null;
            let matchType = null; // 'brace' or 'slash'

            if (braceMatch && slashMatch) {
              if (braceMatch.index <= slashMatch.index) {
                nextMatch = braceMatch;
                matchType = 'brace';
              } else {
                nextMatch = slashMatch;
                matchType = 'slash';
              }
            } else if (braceMatch) {
              nextMatch = braceMatch;
              matchType = 'brace';
            } else if (slashMatch) {
              nextMatch = slashMatch;
              matchType = 'slash';
            }

            if (!nextMatch) {
              // No more mentions - append the rest as plain text
              const remaining = normalizedValue.substring(index);
              if (remaining) {
                paragraph.append($createTextNode(remaining));
              }
              break;
            }

            const fullMention = nextMatch[0];
            const mentionKey = nextMatch[1];
            const matchStart = nextMatch.index;

            // Add text before the mention
            if (matchStart > index) {
              const textBefore = normalizedValue.substring(index, matchStart);
              paragraph.append($createTextNode(textBefore));
            }

            if (validMentionKeys.has(mentionKey)) {
              const trigger = matchType === 'brace' ? '{{' : '/';
              const mentionNode = $createBeautifulMentionNode(trigger, mentionKey, {
                id: mentionKey,
                display: mentionKey,
              });
              paragraph.append(mentionNode);
            } else {
              // Not a valid mention key, treat as plain text
              paragraph.append($createTextNode(fullMention));
            }

            index = matchStart + fullMention.length;
          }
        }

        root.append(paragraph);
        paragraph.selectEnd();
      });
    });

    return () => {
      clearTimeout(timeoutId);
    };
  }, [editor, value, mentionData]);

  return null;
}

CustomValueSyncPlugin.propTypes = {
  value: PropTypes.string,
  mentionData: PropTypes.array,
};

/**
 * Custom menu component for mentions dropdown
 */
function MentionsMenuComponent({ isMentionMenuOpenRef, ...props }) {
  // Track that menu is open when component mounts/unmounts
  useEffect(() => {
    isMentionMenuOpenRef.current = true;
    return () => {
      isMentionMenuOpenRef.current = false;
    };
  });

  return (
    <div
      {...props}
      style={{
        ...props.style,
        bottom: 'auto',
        top: 'auto',
        transform: 'translateY(calc(-100% - 40px))',
      }}
      className="absolute z-[9999] w-80 rounded-lg border border-border bg-popover shadow-lg overflow-hidden"
    >
      {/* Header */}
      {/* <div className="px-3 py-2 border-b border-border bg-muted/50">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span>{menuHeader}</span>
        </div>
      </div> */}

      {/* Content will be rendered by the plugin */}
      <div className="overflow-y-auto max-h-[200px]">{props.children}</div>

      {/* Footer hint */}
      {/* <div className="px-3 py-1.5 border-t border-border bg-muted/30">
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              ↑↓
            </kbd>
            Navigate
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              ↵
            </kbd>
            Select
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              Esc
            </kbd>
            Close
          </span>
        </div>
      </div> */}
    </div>
  );
}

MentionsMenuComponent.propTypes = {
  menuHeader: PropTypes.string,
  isMentionMenuOpenRef: PropTypes.object,
  children: PropTypes.node,
  style: PropTypes.object,
  loading: PropTypes.bool,
  open: PropTypes.bool,
};

/**
 * CustomMentionsEditor - Textarea with slash command autocomplete using lexical-beautiful-mentions
 */
export const CustomMentionsEditor = forwardRef(function CustomMentionsEditor(
  {
    value,
    onChange,
    onKeyDown,
    placeholder,
    onFilePaste,
    disabled = false,
    className,
    mentionData = [],
    mentionTriggers,
    menuHeader = 'List',
    onVaultCreated,
    testId,
    enableAgentMentions = false,
    onAgentChange,
  },
  ref
) {
  const isMentionMenuOpen = useRef(false);
  const hasTriggerRef = useRef(false);
  const editorInstanceRef = useRef(null);

  const triggers = useMemo(() => {
    if (Array.isArray(mentionTriggers) && mentionTriggers.length > 0) {
      return mentionTriggers;
    }
    // Default vault triggers: support both "/" and "{{"
    return ['/', '{{'];
  }, [mentionTriggers]);

  // Vault dialog state
  const [vaultDialogOpen, setVaultDialogOpen] = useState(false);
  const [selectedTextForVault, setSelectedTextForVault] = useState('');
  const [selectionInfo, setSelectionInfo] = useState(null);

  // Handle adding selected text to vault
  const handleAddToVault = useCallback((text, selectionData) => {
    setSelectedTextForVault(text);
    setSelectionInfo(selectionData);
    setVaultDialogOpen(true);
  }, []);

  // Handle vault creation success
  const handleVaultCreated = useCallback(
    (vaultData) => {
      setVaultDialogOpen(false);

      // Notify parent component to refresh vault data FIRST
      // This ensures mentionData is updated before we insert the mention node
      if (onVaultCreated) {
        onVaultCreated(vaultData);
      }

      // Replace selected text with mention node
      // Using vaultData directly (not relying on refetched mentionData) to avoid race condition
      if (selectionInfo && editorInstanceRef.current && vaultData?.key) {
        editorInstanceRef.current.update(() => {
          const root = $getRoot();
          const nodes = root.getAllTextNodes();
          // Find the text node that contains the selection
          for (const node of nodes) {
            if (node.getKey() === selectionInfo.nodeKey) {
              const textContent = node.getTextContent();
              const { startOffset, endOffset } = selectionInfo;

              // Split the text into before, mention, and after parts
              const beforeText = textContent.substring(0, startOffset);
              const afterText = textContent.substring(endOffset);

              // Create the mention node using vaultData directly
              const primaryTrigger = triggers.includes('{{') ? '{{' : triggers[0] || '/';
              const mentionNode = $createBeautifulMentionNode(primaryTrigger, vaultData.key, {
                id: vaultData.key,
                display: vaultData.key,
              });

              // Update the text node with the before text
              if (beforeText) {
                node.setTextContent(beforeText);
                // Insert mention after the before text
                node.insertAfter(mentionNode);

                // Add after text if exists
                if (afterText) {
                  const afterNode = $createTextNode(afterText);
                  mentionNode.insertAfter(afterNode);
                  // Set cursor after the mention
                  afterNode.select(0, 0);
                } else {
                  // Add a space after mention for better UX
                  const spaceNode = $createTextNode(' ');
                  mentionNode.insertAfter(spaceNode);
                  spaceNode.select(1, 1);
                }
              } else {
                // Replace the entire node
                node.replace(mentionNode);

                // Add after text if exists
                if (afterText) {
                  const afterNode = $createTextNode(afterText);
                  mentionNode.insertAfter(afterNode);
                  afterNode.select(0, 0);
                } else {
                  // Add a space after mention
                  const spaceNode = $createTextNode(' ');
                  mentionNode.insertAfter(spaceNode);
                  spaceNode.select(1, 1);
                }
              }
              break;
            }
          }
        });
      }

      setSelectedTextForVault('');
      setSelectionInfo(null);
    },
    [onVaultCreated, selectionInfo, triggers]
  );

  // Initial editor configuration with custom mention node
  const initialConfig = useMemo(() => {
    const [CustomMentionNode, replacement] = createBeautifulMentionNode(
      CustomVaultMentionComponent
    );

    // Ensure serialized mention text always outputs "{{VALUE}}" format
    // regardless of whether the user triggered via "/" or "{{"
    CustomMentionNode.prototype.getTextContent = function getTextContentAsApiFormat() {
      const value = this.getValue();
      return `{{${value}}}`;
    };

    return {
      namespace: 'CustomMentionsEditor',
      theme: {
        paragraph: 'mb-1',
        text: {
          bold: 'font-bold',
          italic: 'italic',
          underline: 'underline',
        },
        beautifulMentions: {
          '@': 'px-1 mx-px align-baseline inline-block rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-medium cursor-pointer',
          '/': 'px-1 mx-px align-baseline inline-block rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-medium cursor-pointer',
        },
      },
      onError: (error) => {
        console.error('Lexical error:', error);
      },
      nodes: [CustomMentionNode, replacement, UserMentionNode, AgentMentionNode],
    };
  }, []);

  const handleChange = useCallback(
    (editorState) => {
      editorState.read(() => {
        const root = $getRoot();
        const textContent = root.getTextContent();

        // Call onChange with textContent (display format for UI)
        // Conversion to API format happens in Redux slices
        if (onChange) {
          onChange({
            target: {
              value: textContent,
            },
          });
        }
      });
    },
    [onChange]
  );

  // Custom menu component wrapper for mentions
  const MenuComponent = useCallback(
    (props) => (
      <MentionsMenuComponent
        menuHeader={menuHeader}
        isMentionMenuOpenRef={isMentionMenuOpen}
        {...props}
      />
    ),
    [menuHeader, isMentionMenuOpen]
  );

  // Custom menu item component
  const MenuItemComponent = useCallback(
    ({
      selected,
      item,
      /* eslint-disable-next-line no-unused-vars */
      itemValue,
      ...props
    }) => {
      return (
        <button
          {...props}
          type="button"
          className={cn(
            'w-full px-3 py-2.5 flex items-center gap-3 text-left transition-colors',
            'hover:bg-accent hover:text-accent-foreground',
            'focus:outline-none focus:bg-accent focus:text-accent-foreground',
            selected && 'bg-accent text-accent-foreground'
          )}
        >
          {/* Avatar with first letter - light background with dark text */}
          {/* <div
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded font-semibold text-xs flex-shrink-0',
                colorPair.bg,
                colorPair.text
              )}
            >
              {firstLetter}
            </div> */}

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">{item.data.display}</div>
          </div>
        </button>
      );
    },
    []
  );

  const mentionItems = useMemo(() => {
    if (!mentionData || mentionData.length === 0) {
      return {};
    }

    return triggers.reduce((acc, trigger) => {
      acc[trigger] = mentionData;
      return acc;
    }, {});
  }, [mentionData, triggers]);

  return (
    <TooltipProvider delayDuration={300}>
      <LexicalComposer initialConfig={initialConfig}>
        <div className="relative h-full max-h-full overflow-hidden">
          <PlainTextPlugin
            contentEditable={
              <ContentEditable
                className={cn(
                  'outline-none h-full max-h-full overflow-y-auto p-2 px-3 pb-2 text-sm',
                  disabled && 'cursor-not-allowed opacity-60',
                  className
                )}
                aria-placeholder={placeholder}
                aria-disabled={disabled}
                contentEditable={!disabled}
                tabIndex={disabled ? -1 : 0}
                data-testid={testId}
              />
            }
            placeholder={
              <div className="absolute top-2 left-3 text-muted-foreground pointer-events-none select-none text-sm text-left">
                {placeholder}
              </div>
            }
            ErrorBoundary={LexicalErrorBoundary}
          />

          <HistoryPlugin />
          <OnChangePlugin onChange={handleChange} />
          <CustomKeyboardPlugin onKeyDown={onKeyDown} isMentionMenuOpen={isMentionMenuOpen} />
          {mentionData.length > 0 && (
            <CustomTriggerTrackerPlugin hasTriggerRef={hasTriggerRef} mentionTriggers={triggers} />
          )}
          <CustomEditorRefPlugin editorRef={ref} editorInstanceRef={editorInstanceRef} />
          <CustomValueSyncPlugin value={value} mentionData={mentionData} />
          <VaultMentionConvertPlugin mentionData={mentionData} />
          <SelectionActionPlugin onAddToVault={handleAddToVault} />
          <ClipboardPlugin onFilePaste={onFilePaste} />
          <AtMentionPlugin enableAgents={enableAgentMentions} onAgentChange={onAgentChange} />

          {/* Beautiful Mentions Plugin for slash commands - always render to support dynamic updates */}
          <BeautifulMentionsPlugin
            items={mentionItems}
            menuComponent={MenuComponent}
            menuItemComponent={MenuItemComponent}
            menuItemLimit={false}
            insertOnBlur={false}
            showMentionsOnDelete={false}
          />
        </div>

        {/* Vault Creation Dialog */}
        <CreateVaultDialog
          open={vaultDialogOpen}
          onOpenChange={setVaultDialogOpen}
          onVaultCreated={handleVaultCreated}
          editVault={{ value: selectedTextForVault }}
        />
      </LexicalComposer>
    </TooltipProvider>
  );
});

CustomMentionsEditor.displayName = 'CustomMentionsEditor';

CustomMentionsEditor.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  onKeyDown: PropTypes.func,
  placeholder: PropTypes.string,
  disabled: PropTypes.bool,
  className: PropTypes.string,
  onFilePaste: PropTypes.func,
  mentionData: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      display: PropTypes.string.isRequired,
      value: PropTypes.string,
    })
  ),
  mentionTriggers: PropTypes.arrayOf(PropTypes.string),
  menuHeader: PropTypes.string,
  onVaultCreated: PropTypes.func,
  testId: PropTypes.string,
  // When true, typing `@` also lists available agents alongside people.
  enableAgentMentions: PropTypes.bool,
  // Called with the selected agent object (or null when removed).
  onAgentChange: PropTypes.func,
};

export default CustomMentionsEditor;
