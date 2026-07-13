import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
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
import {
  Bot,
  Calendar,
  Clock,
  Cpu,
  Database,
  FileText,
  Hash,
  Info,
  Layers,
  Loader2,
  Search,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// Local imports
import { CreateVaultDialog } from '@/components/vault/CreateVaultDialog';
import { useVaultValue } from '@/hooks/use-vault-value';
import { debounce } from './utils';
import UserPickerDropdown from '@/components/agent/UserPickerDropdown';
import { searchUsers } from '@/services/userService';
import { getAgent, getSkill } from '@/services/apiService';
import { useUserSearch } from '@/hooks/useUserSearch';
import { normalizeSkill } from '@/components/skills/utils/skillNormalizers';
import { SkillFilesPreview } from '@/components/skills/SkillFilesPreview';
import VaultMentionConvertPlugin from './VaultMentionConvertPlugin';

// ---------------------------------------------------------------------------
// Mention detail modal — clicking a selected agent/skill chip opens a dialog
// with the full details of that item.
// ---------------------------------------------------------------------------
const MentionDetailContext = createContext(null);

const formatDetailDate = (value) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

function CapabilityPill({ icon: Icon, label, active }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
        active
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
          : 'border-border/60 bg-muted/40 text-muted-foreground'
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {label}
    </span>
  );
}

CapabilityPill.propTypes = {
  icon: PropTypes.elementType.isRequired,
  label: PropTypes.node.isRequired,
  active: PropTypes.bool,
};

function DetailStat({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/30 p-2.5">
      {Icon && <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
        <div
          className="truncate text-sm font-medium text-foreground"
          title={typeof children === 'string' ? children : undefined}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

DetailStat.propTypes = {
  icon: PropTypes.elementType,
  label: PropTypes.node.isRequired,
  children: PropTypes.node,
};

function DetailSection({ title, action, children }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h4>
        {action}
      </div>
      {children}
    </section>
  );
}

DetailSection.propTypes = {
  title: PropTypes.node.isRequired,
  action: PropTypes.node,
  children: PropTypes.node,
};

// An agent's tools live in config.tool_categories / config.allowed_tools (or the
// per-category `category_configurations`), NOT just the mcp_tools_enabled toggle
// (which defaults to true and doesn't indicate whether tools are configured).
const getAgentTools = (agent) => {
  const config = agent?.config || {};
  const categoryConfigs = agent?.category_configurations || config.category_configurations || {};

  const categories =
    Array.isArray(config.tool_categories) && config.tool_categories.length > 0
      ? config.tool_categories
      : Object.keys(categoryConfigs).filter(
          (key) => (categoryConfigs[key]?.selectedToolIds?.length ?? 0) > 0
        );

  const allowedTools =
    Array.isArray(config.allowed_tools) && config.allowed_tools.length > 0
      ? config.allowed_tools
      : Object.values(categoryConfigs).flatMap((entry) =>
          Array.isArray(entry?.selectedToolIds) ? entry.selectedToolIds : []
        );

  // De-duplicate: a tool assigned to multiple categories would otherwise be
  // counted more than once when falling back to category_configurations.
  const uniqueTools = new Set(allowedTools.map(String).filter(Boolean));
  return { categories: categories.map(String).filter(Boolean), toolCount: uniqueTools.size };
};

function AgentDetailBody({ agent }) {
  const agentId = agent?.id ?? agent?.agent_id ?? agent?.uuid;

  // The attached agent from the picker is lightweight; fetch the full detail so its
  // config (tools, databases, system prompt) is available for display.
  const { data: hydrated } = useQuery({
    queryKey: ['mention-agent-detail', agentId],
    queryFn: () => getAgent(agentId),
    enabled: Boolean(agentId),
    select: (res) => res?.data?.data ?? res?.data ?? null,
    staleTime: 30_000,
  });
  const fullAgent = hydrated && typeof hydrated === 'object' ? { ...agent, ...hydrated } : agent;

  const collections = Array.isArray(fullAgent.vectordb_collections)
    ? fullAgent.vectordb_collections
    : [];
  const hasRag = collections.length > 0;
  const { categories: toolCategories, toolCount } = getAgentTools(fullAgent);
  const hasTools = toolCategories.length > 0 || toolCount > 0;
  const created = formatDetailDate(fullAgent.created_at ?? fullAgent.createdAt);
  const updated = formatDetailDate(fullAgent.updated_at ?? fullAgent.updatedAt);

  return (
    <div className="flex flex-col gap-4">
      {fullAgent.description && (
        <p className="text-sm leading-relaxed text-muted-foreground">{fullAgent.description}</p>
      )}

      <div className="flex flex-wrap gap-1.5">
        <CapabilityPill
          icon={Database}
          active={hasRag}
          label={
            hasRag
              ? `RAG · ${collections.length} source${collections.length === 1 ? '' : 's'}`
              : 'No RAG'
          }
        />
        <CapabilityPill
          icon={Wrench}
          active={hasTools}
          label={
            hasTools
              ? toolCount > 0
                ? `${toolCount} tool${toolCount === 1 ? '' : 's'}`
                : 'Tools enabled'
              : 'No tools'
          }
        />
      </div>

      <DetailSection title="Configuration">
        <div className="grid grid-cols-2 gap-2">
          {fullAgent.model && (
            <DetailStat icon={Cpu} label="Model">
              {fullAgent.model}
            </DetailStat>
          )}
          {fullAgent.provider && <DetailStat label="Provider">{fullAgent.provider}</DetailStat>}
        </div>
      </DetailSection>

      {toolCategories.length > 0 && (
        <DetailSection title="Tools">
          <div className="flex flex-wrap gap-1.5">
            {toolCategories.map((category) => (
              <Badge key={category} variant="outline" className="capitalize">
                {category.replace(/[_-]+/g, ' ')}
              </Badge>
            ))}
          </div>
        </DetailSection>
      )}

      {(created || updated) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {created && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" aria-hidden /> Created {created}
            </span>
          )}
          {updated && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" aria-hidden /> Updated {updated}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

AgentDetailBody.propTypes = {
  agent: PropTypes.object.isRequired,
};

function SkillDetailBody({ skill }) {
  const skillId = skill?.id ?? skill?.skill_id ?? skill?.uuid ?? skill?.slug;

  // The attached skill from the picker is lightweight; fetch the full detail so the
  // file tree is populated (mirrors the marketplace skill detail sheet).
  const { data: hydrated, isLoading } = useQuery({
    queryKey: ['mention-skill-detail', skillId],
    queryFn: () => getSkill(skillId),
    enabled: Boolean(skillId),
    select: (res) => normalizeSkill(res),
    staleTime: 30_000,
  });

  const files = Array.isArray(hydrated?.files)
    ? hydrated.files
    : Array.isArray(skill.files)
      ? skill.files
      : [];
  const description = hydrated?.description || skill.description || '';
  const category = hydrated?.category || skill.category || '';
  const version =
    hydrated?.latest_version || hydrated?.version || skill.latest_version || skill.version || '';
  const rootName = skill.slug || skill.name || 'skill';
  // Keep the loader up until hydration settles so the file browser mounts once with
  // the final file set (avoids a flash of the partial/lightweight files and a stale
  // "select a file" state when the hydrated paths differ).
  const loadingFiles = isLoading;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {description && (
        <p className="max-h-40 shrink-0 overflow-y-auto text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {category && (
          <Badge variant="secondary" className="gap-1">
            <Hash className="h-3 w-3" aria-hidden />
            {category}
          </Badge>
        )}
        {version && (
          <Badge variant="outline" className="gap-1">
            v{String(version).replace(/^v/i, '')}
          </Badge>
        )}
        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          <FileText className="h-3 w-3" aria-hidden />
          {files.length} {files.length === 1 ? 'file' : 'files'}
        </span>
      </div>

      <div className="min-h-0 flex-1">
        {loadingFiles ? (
          <div className="flex h-full items-center justify-center gap-2 rounded-lg border border-border text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading files…
          </div>
        ) : (
          <SkillFilesPreview files={files} rootName={rootName} />
        )}
      </div>
    </div>
  );
}

SkillDetailBody.propTypes = {
  skill: PropTypes.object.isRequired,
};

function MentionDetailDialog({ detail, onClose }) {
  const open = Boolean(detail);
  const isSkill = detail?.type === 'skill';
  const data = detail?.data ?? {};
  const status = String(data.status || data.visibility || '').trim();

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className={cn('p-0', isSkill ? 'h-[80vh] max-w-4xl' : 'max-w-lg')}
        bodyClassName="flex min-h-0 flex-col"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader className="shrink-0 space-y-0 border-b border-border p-5 pr-10">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                isSkill
                  ? 'bg-violet-500/10 text-violet-600 dark:text-violet-300'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
              )}
            >
              {isSkill ? (
                <Wrench className="h-5 w-5" aria-hidden />
              ) : (
                <Bot className="h-5 w-5" aria-hidden />
              )}
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <DialogTitle className="min-w-0 truncate text-base">{data.name}</DialogTitle>
              <Badge variant={isSkill ? 'secondary' : 'default'} className="shrink-0">
                {isSkill ? 'Skill' : 'Agent'}
              </Badge>
              {status && (
                <Badge variant="outline" className="shrink-0 capitalize">
                  {status}
                </Badge>
              )}
              <DialogDescription className="sr-only">
                {data.name} {isSkill ? 'skill' : 'agent'} details
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div
          className={cn(
            'min-h-0 flex-1 p-5',
            isSkill ? 'flex flex-col overflow-hidden' : 'overflow-y-auto'
          )}
        >
          {detail &&
            (isSkill ? <SkillDetailBody skill={data} /> : <AgentDetailBody agent={data} />)}
        </div>
      </DialogContent>
    </Dialog>
  );
}

MentionDetailDialog.propTypes = {
  detail: PropTypes.shape({
    type: PropTypes.oneOf(['agent', 'skill']),
    data: PropTypes.object,
  }),
  onClose: PropTypes.func.isRequired,
};

function MentionDetailProvider({ children }) {
  const [detail, setDetail] = useState(null);
  const openDetail = useCallback((next) => {
    if (next?.data) {
      setDetail(next);
    }
  }, []);
  const closeDetail = useCallback(() => setDetail(null), []);
  const contextValue = useMemo(
    () => ({ openDetail, isDetailOpen: Boolean(detail) }),
    [openDetail, detail]
  );

  return (
    <MentionDetailContext.Provider value={contextValue}>
      {children}
      <MentionDetailDialog detail={detail} onClose={closeDetail} />
    </MentionDetailContext.Provider>
  );
}

MentionDetailProvider.propTypes = {
  children: PropTypes.node,
};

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
        files.forEach((file) => onFilePaste(file));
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

function getMentionTextContentAsApiFormat() {
  const value = this.getValue();
  return `{{${value}}}`;
}

function createCustomMentionNodeConfig() {
  const [CustomMentionNode, replacement] = createBeautifulMentionNode(CustomVaultMentionComponent);
  CustomMentionNode.prototype.getTextContent = getMentionTextContentAsApiFormat;
  return [CustomMentionNode, replacement];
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
    const dom = document.createElement('span');
    dom.className = 'inline-flex align-baseline';
    return dom;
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

function AgentMentionChip({ name, agent }) {
  const detail = useContext(MentionDetailContext);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            detail?.openDetail({ type: 'agent', data: agent });
          }}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
        >
          <Bot className="h-3 w-3" aria-hidden />
          <span>{name}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">View {name} details</TooltipContent>
    </Tooltip>
  );
}

AgentMentionChip.propTypes = {
  name: PropTypes.string.isRequired,
  agent: PropTypes.object,
};

class AgentMentionNode extends DecoratorNode {
  static getType() {
    return 'agent-mention';
  }

  static clone(node) {
    return new AgentMentionNode(node.__id, node.__name, node.__agent, node.__key);
  }

  static isInline() {
    return true;
  }

  constructor(id, name, agent = {}, key) {
    super(key);
    this.__id = id;
    this.__name = name;
    this.__agent = agent;
  }

  createDOM() {
    return document.createElement('span');
  }

  updateDOM() {
    return false;
  }

  getTextContent() {
    return '';
  }

  getAgent() {
    return {
      id: this.__id,
      name: this.__name,
    };
  }

  getAgentDetail() {
    return {
      ...(this.__agent || {}),
      id: this.__id,
      name: this.__name,
    };
  }

  static importJSON(serializedNode) {
    return new AgentMentionNode(serializedNode.id, serializedNode.name, serializedNode.agent || {});
  }

  exportJSON() {
    return {
      ...super.exportJSON(),
      type: 'agent-mention',
      version: 1,
      id: this.__id,
      name: this.__name,
      agent: this.__agent,
    };
  }

  decorate() {
    return <AgentMentionChip name={this.__name} agent={this.getAgentDetail()} />;
  }
}

function $createAgentMentionNode(agent) {
  return new AgentMentionNode(agent.id, agent.name, agent);
}

function SkillMentionChip({ name, skill }) {
  const detail = useContext(MentionDetailContext);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            detail?.openDetail({ type: 'skill', data: skill });
          }}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-700 transition-colors hover:bg-violet-100 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-300 dark:hover:bg-violet-900/40"
        >
          <Wrench className="h-3 w-3" aria-hidden />
          <span>{name}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">View {name} details</TooltipContent>
    </Tooltip>
  );
}

SkillMentionChip.propTypes = {
  name: PropTypes.string.isRequired,
  skill: PropTypes.object,
};

class SkillMentionNode extends DecoratorNode {
  static getType() {
    return 'skill-mention';
  }

  static clone(node) {
    return new SkillMentionNode(node.__id, node.__name, node.__skill, node.__key);
  }

  static isInline() {
    return true;
  }

  constructor(id, name, skill = {}, key) {
    super(key);
    this.__id = id;
    this.__name = name;
    this.__skill = skill;
  }

  createDOM() {
    return document.createElement('span');
  }

  updateDOM() {
    return false;
  }

  getTextContent() {
    return '';
  }

  getSkill() {
    return {
      ...this.__skill,
      id: this.__id,
      name: this.__name,
    };
  }

  static importJSON(serializedNode) {
    return new SkillMentionNode(serializedNode.id, serializedNode.name, serializedNode.skill || {});
  }

  exportJSON() {
    return {
      ...super.exportJSON(),
      type: 'skill-mention',
      version: 1,
      id: this.__id,
      name: this.__name,
      skill: this.__skill,
    };
  }

  decorate() {
    return <SkillMentionChip name={this.__name} skill={this.getSkill()} />;
  }
}

function $createSkillMentionNode(skill) {
  return new SkillMentionNode(skill.id, skill.name, skill);
}

const getSkillOptionKey = (skill) => `skill:${skill?.id ?? skill?.slug ?? ''}`;

const dedupeSkills = (skills = []) => {
  const seen = new Set();
  const result = [];

  skills.forEach((skill) => {
    const key = getSkillOptionKey(skill);
    if (!key || seen.has(key)) {
      return;
    }
    seen.add(key);
    result.push(skill);
  });

  return result;
};

export const getBoundedPickerIndex = (currentIndex, delta, optionCount) => {
  if (!Number.isFinite(optionCount) || optionCount <= 0) {
    return 0;
  }

  const nextIndex = Number.isFinite(currentIndex) ? currentIndex + delta : 0;
  return Math.min(Math.max(nextIndex, 0), optionCount - 1);
};

// Order of the picker's All / Agents / Skills filter tabs. Left/right arrow keys
// step through these; the movement is clamped (non-cyclic) at both ends.
export const PICKER_FILTER_ORDER = ['all', 'agents', 'skills'];

export const getAdjacentPickerFilter = (currentFilter, delta) => {
  const index = PICKER_FILTER_ORDER.indexOf(currentFilter);
  if (index < 0) {
    return PICKER_FILTER_ORDER[0];
  }
  const nextIndex = Math.min(Math.max(index + delta, 0), PICKER_FILTER_ORDER.length - 1);
  return PICKER_FILTER_ORDER[nextIndex];
};

const comparePickerOptions = (left, right) =>
  String(left?.name ?? '').localeCompare(String(right?.name ?? ''), undefined, {
    sensitivity: 'base',
    numeric: true,
  });

export const sortPickerOptions = (options = []) =>
  [...options].sort((left, right) => comparePickerOptions(left, right));

export const getPickerTriggerMatch = (textUpToCursor) => {
  if (typeof textUpToCursor !== 'string' || textUpToCursor.length === 0) {
    return null;
  }

  const triggerCandidates = ['/', '$']
    .map((trigger) => ({
      trigger,
      triggerIndex: textUpToCursor.lastIndexOf(trigger),
    }))
    .filter(({ triggerIndex }) => triggerIndex !== -1)
    .sort((left, right) => right.triggerIndex - left.triggerIndex);

  for (const candidate of triggerCandidates) {
    const previousChar =
      candidate.triggerIndex > 0 ? textUpToCursor[candidate.triggerIndex - 1] : '';
    if (previousChar && !/\s/.test(previousChar)) {
      continue;
    }

    const query = textUpToCursor.slice(candidate.triggerIndex + 1);
    if (/[\s/{}$]/.test(query)) {
      continue;
    }

    return {
      ...candidate,
      query,
    };
  }

  return null;
};

export const isPickerInteractionInside = ({ dropdownRoot, editorRoot, target }) => {
  if (!target) {
    return false;
  }

  return Boolean(editorRoot?.contains?.(target) || dropdownRoot?.contains?.(target));
};

function normalizeAgentPickerOption(agent) {
  const id = agent?.id ?? agent?.agent_id ?? agent?.uuid;
  const name = agent?.name ?? agent?.title ?? agent?.display_name ?? agent?.displayName;

  if (!id || !name) {
    return null;
  }

  return {
    ...agent,
    id: String(id),
    name: String(name),
    description: agent?.description ?? agent?.summary ?? '',
    status: agent?.status ?? '',
    provider: agent?.provider ?? '',
    model: agent?.model ?? '',
    optionType: 'agent',
    optionKey: `agent:${id}`,
  };
}

function normalizeSkillPickerOption(skill) {
  const id = skill?.id ?? skill?.skill_id ?? skill?.uuid ?? skill?.slug;
  const name = skill?.name ?? skill?.title ?? skill?.slug;

  if (!id || !name) {
    return null;
  }

  return {
    ...skill,
    id: String(id),
    slug: skill?.slug ? String(skill.slug) : '',
    name: String(name),
    description: skill?.description ?? skill?.summary ?? '',
    files: Array.isArray(skill?.files) ? skill.files : [],
    optionType: 'skill',
    optionKey: `skill:${id}`,
  };
}

// Number of characters of surrounding context kept on each side of a keyword hit
// when building a snippet from a long body of text.
const SNIPPET_CONTEXT_RADIUS = 48;

// Case-insensitive count of how many times `query` occurs in `text`.
export const countKeywordOccurrences = (text, query) => {
  const haystack = String(text ?? '').toLowerCase();
  const needle = String(query ?? '').toLowerCase();
  if (!haystack || !needle) {
    return 0;
  }

  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
};

const getSkillFileEntries = (option) => (Array.isArray(option?.files) ? option.files : []);
const getSkillFileText = (file) => String(file?.content ?? file?.body ?? '');
const getSkillFilePath = (file) =>
  String(file?.file_path ?? file?.filePath ?? file?.path ?? file?.name ?? '');

// All strings a picker option can be matched against. For skills this includes
// the text and path of every attached skill file so a keyword that only lives
// inside a file still surfaces the skill.
export const getPickerOptionSearchValues = (option) => {
  const values = [
    option?.name,
    option?.id,
    option?.slug,
    option?.description,
    option?.provider,
    option?.model,
  ];

  if (option?.optionType === 'skill') {
    for (const file of getSkillFileEntries(option)) {
      values.push(getSkillFilePath(file));
      values.push(getSkillFileText(file));
    }
  }

  return values.filter(Boolean).map((value) => String(value));
};

export const getPickerOptionMatchCount = (option, query) => {
  if (!query) {
    return 0;
  }
  return getPickerOptionSearchValues(option).reduce(
    (total, value) => total + countKeywordOccurrences(value, query),
    0
  );
};

// Build highlight segments for a window of `text` centered on the first match of
// `query`. Returns `leadingEllipsis` / `trailingEllipsis` flags so the caller can
// render `…` when the window is clipped from a longer body of text.
export const buildKeywordSnippet = (text, query, radius = SNIPPET_CONTEXT_RADIUS) => {
  const source = String(text ?? '');
  const needle = String(query ?? '').toLowerCase();
  const plainResult = {
    segments: source ? [{ text: source, match: false }] : [],
    leadingEllipsis: false,
    trailingEllipsis: false,
  };

  if (!needle) {
    return plainResult;
  }

  const lower = source.toLowerCase();
  const firstMatch = lower.indexOf(needle);
  if (firstMatch === -1) {
    return plainResult;
  }

  const windowStart = Math.max(0, firstMatch - radius);
  const windowEnd = Math.min(source.length, firstMatch + needle.length + radius);

  const segments = [];
  let cursor = windowStart;
  let matchIndex = lower.indexOf(needle, windowStart);
  while (matchIndex !== -1 && matchIndex < windowEnd) {
    if (matchIndex > cursor) {
      segments.push({ text: source.slice(cursor, matchIndex), match: false });
    }
    const matchEnd = Math.min(matchIndex + needle.length, windowEnd);
    segments.push({ text: source.slice(matchIndex, matchEnd), match: true });
    cursor = matchEnd;
    matchIndex = lower.indexOf(needle, cursor);
  }
  if (cursor < windowEnd) {
    segments.push({ text: source.slice(cursor, windowEnd), match: false });
  }

  return {
    segments,
    leadingEllipsis: windowStart > 0,
    trailingEllipsis: windowEnd < source.length,
  };
};

// Highlight every occurrence of `query` across the whole string (no windowing) —
// used for short fields like the option name.
const highlightWholeText = (text, query) =>
  buildKeywordSnippet(text, query, Number.POSITIVE_INFINITY);

// Choose the most relevant supporting text for a skill row: the description when
// it contains the keyword, otherwise the first skill-file text/path that matches,
// falling back to the plain description.
export const getSkillPickerSnippet = (skill, query) => {
  const description = String(skill?.description ?? '');
  const needle = String(query ?? '').toLowerCase();

  if (!needle || description.toLowerCase().includes(needle)) {
    return { source: 'description', filePath: '', ...buildKeywordSnippet(description, query) };
  }

  for (const file of getSkillFileEntries(skill)) {
    const content = getSkillFileText(file);
    if (content.toLowerCase().includes(needle)) {
      return {
        source: 'file',
        filePath: getSkillFilePath(file),
        ...buildKeywordSnippet(content, query),
      };
    }
    const filePath = getSkillFilePath(file);
    if (filePath.toLowerCase().includes(needle)) {
      return { source: 'file', filePath, ...buildKeywordSnippet(filePath, query) };
    }
  }

  return { source: 'description', filePath: '', ...buildKeywordSnippet(description, '') };
};

const getSnippetBasename = (filePath) =>
  String(filePath ?? '')
    .split('/')
    .pop() ?? '';

// Inline renderer for the highlight segments produced by buildKeywordSnippet.
function KeywordSnippet({ snippet }) {
  if (!snippet || !Array.isArray(snippet.segments) || snippet.segments.length === 0) {
    return null;
  }

  return (
    <>
      {snippet.leadingEllipsis && '…'}
      {snippet.segments.map((segment, index) =>
        segment.match ? (
          <mark
            key={index}
            className="rounded-[3px] bg-amber-200/80 px-0.5 text-inherit dark:bg-amber-400/30"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        )
      )}
      {snippet.trailingEllipsis && '…'}
    </>
  );
}

KeywordSnippet.propTypes = {
  snippet: PropTypes.shape({
    segments: PropTypes.array,
    leadingEllipsis: PropTypes.bool,
    trailingEllipsis: PropTypes.bool,
  }),
};

function PickerMetaChip({ icon: Icon, children }) {
  return (
    <span className="inline-flex max-w-[150px] items-center gap-1 rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
      {Icon && <Icon className="h-2.5 w-2.5 shrink-0" aria-hidden />}
      <span className="truncate">{children}</span>
    </span>
  );
}

PickerMetaChip.propTypes = {
  icon: PropTypes.elementType,
  children: PropTypes.node,
};

// Capability meta chips for an agent (model / provider / RAG / tools). Skills
// intentionally render no meta chips — only the name + matched snippet.
function PickerOptionMeta({ option }) {
  if (option.optionType === 'skill') {
    return null;
  }

  const chips = [];

  if (option.model) {
    chips.push(
      <PickerMetaChip key="model" icon={Cpu}>
        {option.model}
      </PickerMetaChip>
    );
  }
  if (option.provider) {
    chips.push(<PickerMetaChip key="provider">{option.provider}</PickerMetaChip>);
  }
  const hasRag =
    Array.isArray(option.vectordb_collections) && option.vectordb_collections.length > 0;
  if (hasRag) {
    chips.push(
      <PickerMetaChip key="rag" icon={Database}>
        RAG
      </PickerMetaChip>
    );
  }
  const { categories: toolCategories, toolCount } = getAgentTools(option);
  if (toolCategories.length > 0 || toolCount > 0) {
    chips.push(
      <PickerMetaChip key="tools" icon={Wrench}>
        {toolCount > 0 ? `${toolCount} tool${toolCount === 1 ? '' : 's'}` : 'Tools'}
      </PickerMetaChip>
    );
  }

  if (chips.length === 0) {
    return null;
  }

  return <span className="mt-1.5 flex flex-wrap items-center gap-1">{chips}</span>;
}

PickerOptionMeta.propTypes = {
  option: PropTypes.object.isRequired,
};

// Filter tab chip (All / Agents / Skills) shown at the top of the "/" picker.
function PickerFilterChip({ id, label, icon: Icon, count, active, focused, tone, onSelect }) {
  const activeClass =
    tone === 'agent'
      ? 'border-transparent bg-emerald-500 text-white'
      : tone === 'skill'
        ? 'border-transparent bg-violet-500 text-white'
        : 'border-transparent bg-primary text-primary-foreground';

  return (
    <button
      type="button"
      // These are single-select filter tabs (see the role="tablist" wrapper). Focus
      // stays in the editor and the tabs are driven by arrow keys / clicks via a
      // custom model, so they are intentionally not in the tab order (no tabIndex).
      role="tab"
      aria-selected={active}
      onMouseDown={(event) => {
        event.preventDefault();
        onSelect(id);
      }}
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
        active
          ? activeClass
          : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
        // Keyboard focus is on the tab row: ring the active tab so it's clear the
        // arrow keys now move between tabs.
        focused && 'ring-2 ring-ring ring-offset-1 ring-offset-popover'
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      <span>{label}</span>
      <span className="tabular-nums opacity-70">{count}</span>
    </button>
  );
}

PickerFilterChip.propTypes = {
  id: PropTypes.oneOf(['all', 'agents', 'skills']).isRequired,
  label: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
  count: PropTypes.number.isRequired,
  active: PropTypes.bool,
  focused: PropTypes.bool,
  tone: PropTypes.oneOf(['all', 'agent', 'skill']),
  onSelect: PropTypes.func.isRequired,
};

export function SlashPickerDropdown({
  options,
  activeIndex,
  onSelect,
  isLoading,
  showRestrictionBanner,
  trigger = '/',
  query = '',
  filter = 'all',
  onFilterChange,
  tabsFocused = false,
  agentCount = 0,
  skillCount = 0,
}) {
  const activeOptionRef = useRef(null);
  const isSkillOnlyPicker = trigger === '$';
  const hasQuery = Boolean(String(query).trim());
  const showFilterTabs = !isSkillOnlyPicker && typeof onFilterChange === 'function';
  const optionSections = options.reduce((sections, option, optionIndex) => {
    const currentSection = sections[sections.length - 1];
    if (!currentSection || currentSection.optionType !== option.optionType) {
      sections.push({
        optionType: option.optionType,
        items: [],
      });
    }

    sections[sections.length - 1].items.push({ option, optionIndex });
    return sections;
  }, []);

  useLayoutEffect(() => {
    activeOptionRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex]);

  return (
    <div className="w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
      {showRestrictionBanner && !isSkillOnlyPicker && (
        <div className="border-b border-border">
          <div className="flex items-start gap-2 rounded-t-md border border-blue-200 bg-blue-50 px-3 py-2 dark:border-blue-800 dark:bg-blue-950/30">
            <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-blue-500" aria-hidden />
            <span className="text-xs leading-tight text-blue-700 dark:text-blue-300">
              You can select either an agent or skills but cannot select both.
            </span>
          </div>
        </div>
      )}
      {showFilterTabs && (
        <div className="flex items-center gap-1.5 border-b border-border px-3 py-2">
          <div
            role="tablist"
            aria-label="Filter agents and skills"
            className="flex items-center gap-1.5"
          >
            <PickerFilterChip
              id="all"
              label="All"
              icon={Layers}
              count={agentCount + skillCount}
              active={filter === 'all'}
              focused={tabsFocused && filter === 'all'}
              tone="all"
              onSelect={onFilterChange}
            />
            <PickerFilterChip
              id="agents"
              label="Agents"
              icon={Bot}
              count={agentCount}
              active={filter === 'agents'}
              focused={tabsFocused && filter === 'agents'}
              tone="agent"
              onSelect={onFilterChange}
            />
            <PickerFilterChip
              id="skills"
              label="Skills"
              icon={Wrench}
              count={skillCount}
              active={filter === 'skills'}
              focused={tabsFocused && filter === 'skills'}
              tone="skill"
              onSelect={onFilterChange}
            />
          </div>
          <span className="ml-auto truncate text-[11px] text-muted-foreground">
            {hasQuery ? (
              <span className="font-mono text-foreground">/{query}</span>
            ) : (
              <>
                <kbd className="font-mono text-foreground">/</kbd> to search
              </>
            )}
          </span>
        </div>
      )}
      <div data-picker-scroll className="max-h-[340px] overflow-y-auto px-1 pb-1">
        {isLoading && (
          <div className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            <span>{isSkillOnlyPicker ? 'Loading skills...' : 'Loading agents and skills...'}</span>
          </div>
        )}
        {!isLoading && options.length === 0 && (
          <div className="px-3 py-2.5 text-sm text-muted-foreground">
            {isSkillOnlyPicker ? 'No skills found' : 'No agents or skills found'}
          </div>
        )}
        {optionSections.map((section, sectionIndex) => {
          const isSkillSection = section.optionType === 'skill';
          return (
            <div key={`${section.optionType}-${sectionIndex}`}>
              <div className="sticky top-0 z-10 flex items-center gap-1.5 bg-popover px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {isSkillSection ? (
                  <Wrench className="h-3 w-3" aria-hidden />
                ) : (
                  <Bot className="h-3 w-3" aria-hidden />
                )}
                {isSkillSection ? 'Skills' : 'Agents'}
              </div>
              {section.items.map(({ option, optionIndex }) => {
                const isActive = optionIndex === activeIndex;
                const status = String(option.status || option.visibility || '').toLowerCase();
                const isSkill = option.optionType === 'skill';
                const matchCount = hasQuery ? getPickerOptionMatchCount(option, query) : 0;
                const nameSnippet = highlightWholeText(option.name, hasQuery ? query : '');
                const snippet = isSkill
                  ? getSkillPickerSnippet(option, hasQuery ? query : '')
                  : {
                      source: 'description',
                      filePath: '',
                      ...buildKeywordSnippet(option.description, hasQuery ? query : ''),
                    };
                const hasSnippetText =
                  Array.isArray(snippet.segments) && snippet.segments.length > 0;
                return (
                  <button
                    key={option.optionKey || `${option.optionType}:${option.id}`}
                    ref={isActive ? activeOptionRef : null}
                    type="button"
                    className={cn(
                      'flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                      'hover:bg-accent hover:text-accent-foreground',
                      'focus:bg-accent focus:text-accent-foreground focus:outline-none',
                      isActive && 'bg-accent text-accent-foreground'
                    )}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      onSelect(option);
                    }}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                        isSkill
                          ? 'bg-violet-500/10 text-violet-600 dark:text-violet-300'
                          : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                      )}
                    >
                      {isSkill ? (
                        <Wrench className="h-4 w-4" aria-hidden />
                      ) : (
                        <Bot className="h-4 w-4" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'min-w-0 truncate text-sm font-medium',
                            isSkill && 'font-mono text-[13px]'
                          )}
                        >
                          <KeywordSnippet snippet={nameSnippet} />
                        </span>
                        {!isSkill && status && (
                          <span
                            className={cn(
                              'h-1.5 w-1.5 shrink-0 rounded-full',
                              status === 'active' ? 'bg-emerald-500' : 'bg-muted-foreground/40'
                            )}
                            title={status}
                          />
                        )}
                        {hasQuery && matchCount > 0 && (
                          <span
                            className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary"
                            title={`${matchCount} ${matchCount === 1 ? 'occurrence' : 'occurrences'} of “${query}”`}
                          >
                            <Search className="h-2.5 w-2.5" aria-hidden />
                            {matchCount}
                          </span>
                        )}
                      </span>
                      {hasSnippetText && (
                        <span className="mt-0.5 block overflow-hidden text-xs leading-snug text-muted-foreground line-clamp-2">
                          {isSkill && snippet.source === 'file' && snippet.filePath && (
                            <span className="mr-1 font-mono text-[10px] text-muted-foreground/80">
                              {getSnippetBasename(snippet.filePath)}:
                            </span>
                          )}
                          <KeywordSnippet snippet={snippet} />
                        </span>
                      )}
                      <PickerOptionMeta option={option} />
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

SlashPickerDropdown.propTypes = {
  options: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string.isRequired,
      description: PropTypes.string,
      status: PropTypes.string,
      provider: PropTypes.string,
      model: PropTypes.string,
      optionType: PropTypes.oneOf(['agent', 'skill']).isRequired,
      optionKey: PropTypes.string,
    })
  ).isRequired,
  activeIndex: PropTypes.number.isRequired,
  onSelect: PropTypes.func.isRequired,
  isLoading: PropTypes.bool,
  showRestrictionBanner: PropTypes.bool,
  trigger: PropTypes.oneOf(['/', '$']),
  query: PropTypes.string,
  filter: PropTypes.oneOf(['all', 'agents', 'skills']),
  onFilterChange: PropTypes.func,
  tabsFocused: PropTypes.bool,
  agentCount: PropTypes.number,
  skillCount: PropTypes.number,
};

function AgentSlashPickerPlugin({
  agents,
  skills,
  isLoading = false,
  isAgentLoading,
  isSkillLoading,
  showRestrictionBanner = false,
  onAgentSelect,
  onSkillSelect,
  onSkillsSelect,
  isMentionMenuOpenRef,
}) {
  const [editor] = useLexicalComposerContext();
  const detailContext = useContext(MentionDetailContext);
  const isDetailOpen = Boolean(detailContext?.isDetailOpen);
  const [pickerState, setPickerState] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pickerFilter, setPickerFilter] = useState('all');
  // Which zone the keyboard is navigating: the results list, or the filter tab row
  // (All / Agents / Skills). Up from the first list item jumps to the tabs; Down
  // returns to the list.
  const [pickerZone, setPickerZone] = useState('list');
  const dropdownRef = useRef(null);
  const filteredOptionsRef = useRef([]);
  const activeIndexRef = useRef(0);
  const pickerZoneRef = useRef('list');
  const selectedOptionKeyRef = useRef(null);
  const selectedSkillOptionKeysRef = useRef('');
  const pickerQueryRef = useRef(null);

  const applyPickerState = useCallback((nextPickerState) => {
    setPickerState(nextPickerState);
    // Reset the tab filter each time the picker closes so it reopens on "All".
    if (!nextPickerState) {
      setPickerFilter('all');
    }
    const nextPickerQuery = nextPickerState
      ? `${nextPickerState.trigger}:${nextPickerState.query}`
      : null;
    if (pickerQueryRef.current !== nextPickerQuery) {
      pickerQueryRef.current = nextPickerQuery;
      if (nextPickerQuery !== null) {
        setActiveIndex(0);
        // Opening or re-querying starts keyboard focus back on the results list.
        pickerZoneRef.current = 'list';
        setPickerZone('list');
      }
    }
  }, []);

  const readPickerStateFromSelection = useCallback(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
      return null;
    }

    const anchor = selection.anchor;
    if (anchor.type !== 'text') {
      return null;
    }

    const node = anchor.getNode();
    const triggerMatch = getPickerTriggerMatch(node.getTextContent().slice(0, anchor.offset));
    if (!triggerMatch) {
      return null;
    }

    const domSelection = window.getSelection();
    if (!domSelection || domSelection.rangeCount === 0) {
      return null;
    }

    const rect = domSelection.getRangeAt(0).getBoundingClientRect();

    return {
      query: triggerMatch.query,
      trigger: triggerMatch.trigger,
      x: rect.left,
      y: rect.top,
      nodeKey: node.getKey(),
      triggerIndex: triggerMatch.triggerIndex,
    };
  }, []);

  const refreshPickerFromEditorState = useCallback(() => {
    const editorState = editor.getEditorState?.();
    if (!editorState) {
      return;
    }

    let nextPickerState = null;
    editorState.read(() => {
      nextPickerState = readPickerStateFromSelection();
    });
    applyPickerState(nextPickerState);
  }, [applyPickerState, editor, readPickerStateFromSelection]);

  const agentOptions = useMemo(
    () =>
      Array.isArray(agents)
        ? sortPickerOptions(
            agents.map((agent) => normalizeAgentPickerOption(agent)).filter(Boolean)
          )
        : [],
    [agents]
  );
  const skillOptions = useMemo(
    () =>
      Array.isArray(skills)
        ? sortPickerOptions(
            skills.map((skill) => normalizeSkillPickerOption(skill)).filter(Boolean)
          )
        : [],
    [skills]
  );
  const query = pickerState?.query ?? '';
  const combinedPickerLoading = Boolean(isLoading || isAgentLoading || isSkillLoading);
  const pickerLoading =
    pickerState?.trigger === '$' ? Boolean(isSkillLoading ?? isLoading) : combinedPickerLoading;
  // Options that match the current query (both types), before the tab filter.
  const queryMatchedOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const allOptions =
      pickerState?.trigger === '$' ? skillOptions : [...agentOptions, ...skillOptions];
    if (!normalizedQuery) {
      return allOptions;
    }

    return allOptions.filter((option) =>
      getPickerOptionSearchValues(option).some((value) =>
        value.toLowerCase().includes(normalizedQuery)
      )
    );
  }, [agentOptions, pickerState?.trigger, skillOptions, query]);

  const agentMatchCount = useMemo(
    () => queryMatchedOptions.filter((option) => option.optionType === 'agent').length,
    [queryMatchedOptions]
  );
  const skillMatchCount = useMemo(
    () => queryMatchedOptions.filter((option) => option.optionType === 'skill').length,
    [queryMatchedOptions]
  );

  // Apply the All / Agents / Skills tab filter (ignored for the skill-only "$" trigger).
  const filteredOptions = useMemo(() => {
    if (pickerState?.trigger === '$' || pickerFilter === 'all') {
      return queryMatchedOptions;
    }
    const wantedType = pickerFilter === 'agents' ? 'agent' : 'skill';
    return queryMatchedOptions.filter((option) => option.optionType === wantedType);
  }, [queryMatchedOptions, pickerFilter, pickerState?.trigger]);

  useLayoutEffect(() => {
    filteredOptionsRef.current = filteredOptions;
    activeIndexRef.current = activeIndex;
    pickerZoneRef.current = pickerZone;
  });

  useEffect(() => {
    setActiveIndex((current) => getBoundedPickerIndex(current, 0, filteredOptions.length));
  }, [filteredOptions.length]);

  // Reset the highlighted row to the top whenever the tab filter changes.
  useEffect(() => {
    setActiveIndex(0);
  }, [pickerFilter]);

  // Dismiss the picker whenever the mention detail modal opens — clicking an
  // existing agent/skill chip opens the modal, and the two shouldn't coexist.
  useEffect(() => {
    if (isDetailOpen) {
      setPickerState(null);
    }
  }, [isDetailOpen]);

  useEffect(() => {
    if (isMentionMenuOpenRef) {
      isMentionMenuOpenRef.current = Boolean(pickerState);
    }
    return () => {
      if (isMentionMenuOpenRef) {
        isMentionMenuOpenRef.current = false;
      }
    };
  }, [isMentionMenuOpenRef, pickerState]);

  useLayoutEffect(() => {
    const el = dropdownRef.current;
    if (!el || !pickerState) return;

    const gap = 6;
    const margin = 8;
    const lineHeight = 22;
    const vpWidth = window.innerWidth;
    const vpHeight = window.innerHeight;

    // Width + horizontal position: span the full composer section. Prefer the
    // composer surface (the padded input container) so the picker matches its full
    // width; fall back to the editor root, then a fixed width at the caret. Vertical
    // anchoring still uses the editor root (rootRect) below.
    const editorRoot = editor.getRootElement?.();
    const rootRect = editorRoot?.getBoundingClientRect();
    const surfaceRect = editorRoot?.closest?.('[data-composer-surface]')?.getBoundingClientRect();
    const widthRect = surfaceRect && surfaceRect.width > 0 ? surfaceRect : rootRect;
    if (widthRect && widthRect.width > 0) {
      el.style.width = `${widthRect.width}px`;
      el.style.left = `${widthRect.left}px`;
    } else {
      const fallbackWidth = Math.min(420, vpWidth - 16);
      el.style.width = `${fallbackWidth}px`;
      el.style.left = `${Math.max(margin, Math.min(pickerState.x, vpWidth - margin - fallbackWidth))}px`;
    }

    // Vertical position — STABLE placement that never covers the input:
    // The side (above vs below the input) is chosen from where the input sits in the
    // viewport, NOT from the dropdown height, so it never flips as the list length
    // changes while typing. The scrollable list is then capped to the space available on
    // that side, so the whole dropdown always fits beside the input without overlapping
    // it. The edge nearest the input is pinned; the dropdown grows away from it.
    const anchorTop = rootRect ? rootRect.top : pickerState.y;
    const anchorBottom = rootRect ? rootRect.bottom : pickerState.y + lineHeight;
    const placeAbove = anchorTop > vpHeight / 2;
    const availableSpace = placeAbove
      ? anchorTop - gap - margin
      : vpHeight - margin - (anchorBottom + gap);

    const scroll = el.querySelector('[data-picker-scroll]');
    if (scroll) {
      const fixedPartsHeight = el.offsetHeight - scroll.offsetHeight;
      const listMax = Math.max(80, Math.min(340, availableSpace - fixedPartsHeight));
      scroll.style.maxHeight = `${listMax}px`;
    }

    const elH = el.offsetHeight;
    const top = placeAbove ? anchorTop - gap - elH : anchorBottom + gap;
    el.style.top = `${Math.max(margin, top)}px`;
    el.style.visibility = 'visible';
  }, [editor, pickerState, filteredOptions.length, pickerLoading]);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      let nextPickerState = null;
      let nextAgent = null;
      let nextSkills = [];

      editorState.read(() => {
        const existingAgentNode = $nodesOfType(AgentMentionNode)[0];
        nextAgent = existingAgentNode?.getAgent?.() ?? null;
        nextSkills = dedupeSkills(
          $nodesOfType(SkillMentionNode)
            .map((node) => node?.getSkill?.())
            .filter(Boolean)
        );
        nextPickerState = readPickerStateFromSelection();
      });

      applyPickerState(nextPickerState);

      const nextOptionKey = nextAgent ? `agent:${nextAgent.id}` : null;
      if (selectedOptionKeyRef.current !== nextOptionKey) {
        selectedOptionKeyRef.current = nextOptionKey;
        onAgentSelect?.(nextAgent);
      }

      const nextSkillOptionKeys = nextSkills.map(getSkillOptionKey).sort().join('|');
      if (selectedSkillOptionKeysRef.current !== nextSkillOptionKeys) {
        selectedSkillOptionKeysRef.current = nextSkillOptionKeys;
        if (onSkillsSelect) {
          onSkillsSelect(nextSkills);
        } else {
          onSkillSelect?.(nextSkills[0] ?? null);
        }
      }
    });
  }, [
    applyPickerState,
    editor,
    onAgentSelect,
    onSkillSelect,
    onSkillsSelect,
    readPickerStateFromSelection,
  ]);

  useEffect(() => {
    const closeIfOutside = (event) => {
      const editorRoot = editor.getRootElement?.();
      if (
        isPickerInteractionInside({
          dropdownRoot: dropdownRef.current,
          editorRoot,
          target: event.target,
        })
      ) {
        return;
      }

      applyPickerState(null);
    };

    document.addEventListener('pointerdown', closeIfOutside, true);
    document.addEventListener('focusin', closeIfOutside, true);

    return () => {
      document.removeEventListener('pointerdown', closeIfOutside, true);
      document.removeEventListener('focusin', closeIfOutside, true);
    };
  }, [applyPickerState, editor]);

  useEffect(() => {
    const refreshFromEditorSelection = () => {
      window.setTimeout(refreshPickerFromEditorState, 0);
    };
    let currentRootElement = null;

    const removeRootListener = editor.registerRootListener((rootElement, previousRootElement) => {
      previousRootElement?.removeEventListener('click', refreshFromEditorSelection);
      previousRootElement?.removeEventListener('focus', refreshFromEditorSelection);
      currentRootElement?.removeEventListener('click', refreshFromEditorSelection);
      currentRootElement?.removeEventListener('focus', refreshFromEditorSelection);

      currentRootElement = rootElement;
      currentRootElement?.addEventListener('click', refreshFromEditorSelection);
      currentRootElement?.addEventListener('focus', refreshFromEditorSelection);
    });

    return () => {
      currentRootElement?.removeEventListener('click', refreshFromEditorSelection);
      currentRootElement?.removeEventListener('focus', refreshFromEditorSelection);
      removeRootListener();
    };
  }, [editor, refreshPickerFromEditorState]);

  const handleSelect = useCallback(
    (option) => {
      if (!option) {
        return;
      }

      editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;

        const anchor = selection.anchor;
        if (anchor.type !== 'text') return;
        const node = anchor.getNode();
        // Re-derive the trigger from the live selection instead of a captured
        // pickerState snapshot — this keeps click/Enter selection reliable even if
        // the picker state briefly lagged behind (the cause of dropped selections).
        const triggerMatch = getPickerTriggerMatch(node.getTextContent().slice(0, anchor.offset));
        if (!triggerMatch) return;

        const fullText = node.getTextContent();
        const before = fullText.slice(0, triggerMatch.triggerIndex);
        const after = fullText.slice(anchor.offset);
        const mentionNode =
          option.optionType === 'skill'
            ? $createSkillMentionNode(option)
            : $createAgentMentionNode(option);
        const afterNode = $createTextNode(after || ' ');

        if (before) {
          node.setTextContent(before);
          node.insertAfter(mentionNode);
        } else {
          node.replace(mentionNode);
        }

        mentionNode.insertAfter(afterNode);
        afterNode.select(after ? 0 : 1, after ? 0 : 1);

        if (option.optionType === 'skill') {
          for (const existingNode of $nodesOfType(AgentMentionNode)) {
            existingNode.remove();
          }
          for (const existingNode of $nodesOfType(SkillMentionNode)) {
            const existingSkill = existingNode?.getSkill?.();
            if (
              existingNode.getKey() !== mentionNode.getKey() &&
              getSkillOptionKey(existingSkill) === getSkillOptionKey(option)
            ) {
              existingNode.remove();
            }
          }
        } else {
          for (const existingNode of $nodesOfType(SkillMentionNode)) {
            existingNode.remove();
          }
          for (const existingNode of $nodesOfType(AgentMentionNode)) {
            if (existingNode.getKey() !== mentionNode.getKey()) {
              existingNode.remove();
            }
          }
        }
      });

      if (option.optionType === 'skill') {
        editor.getEditorState().read(() => {
          const skills = dedupeSkills(
            $nodesOfType(SkillMentionNode)
              .map((node) => node?.getSkill?.())
              .filter(Boolean)
          );
          selectedSkillOptionKeysRef.current = skills.map(getSkillOptionKey).sort().join('|');
          if (onSkillsSelect) {
            onSkillsSelect(skills);
          } else {
            onSkillSelect?.(skills[0] ?? null);
          }
        });
        selectedOptionKeyRef.current = null;
        onAgentSelect?.(null);
      } else {
        selectedSkillOptionKeysRef.current = '';
        if (onSkillsSelect) {
          onSkillsSelect([]);
        } else {
          onSkillSelect?.(null);
        }
        selectedOptionKeyRef.current = option.optionKey || `agent:${option.id}`;
        onAgentSelect?.(option);
      }
      setPickerState(null);
    },
    [editor, onAgentSelect, onSkillSelect, onSkillsSelect]
  );

  useEffect(() => {
    if (!pickerState) return undefined;
    // All picker navigation is handled by a single native capture-phase listener on
    // document. It runs before the editor's own key handling, so it reliably pre-empts
    // caret movement and newline insertion (a Lexical command can't do this consistently
    // for the arrow keys here). Two zones: the results list and the filter tab row.
    const rootEl = editor.getRootElement?.();
    const hasTabs = pickerState.trigger !== '$';

    const goToZone = (zone) => {
      pickerZoneRef.current = zone;
      setPickerZone(zone);
    };

    const handlePickerKeys = (event) => {
      // Only act while focus is inside this editor.
      if (rootEl && event.target !== rootEl && !rootEl.contains(event.target)) return;
      const { key } = event;

      if (key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setPickerState(null);
        return;
      }

      if (key === 'ArrowDown') {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        event.stopPropagation();
        if (pickerZoneRef.current === 'tabs') {
          // Drop from the tab row back into the results list.
          goToZone('list');
          setActiveIndex(0);
          return;
        }
        const len = filteredOptionsRef.current.length;
        if (len > 0) setActiveIndex((current) => getBoundedPickerIndex(current, 1, len));
        return;
      }

      if (key === 'ArrowUp') {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        event.stopPropagation();
        if (pickerZoneRef.current === 'tabs') return; // nothing above the tabs
        if (activeIndexRef.current <= 0) {
          // At the first item — jump up to the filter tabs (when this picker has them).
          if (hasTabs) goToZone('tabs');
          return;
        }
        const len = filteredOptionsRef.current.length;
        if (len > 0) setActiveIndex((current) => getBoundedPickerIndex(current, -1, len));
        return;
      }

      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        // Left/right only navigate the filter tabs, and only while focus is on them.
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        if (pickerZoneRef.current !== 'tabs') return;
        event.preventDefault();
        event.stopPropagation();
        const delta = key === 'ArrowRight' ? 1 : -1;
        setPickerFilter((current) => getAdjacentPickerFilter(current, delta));
        return;
      }

      if (key === 'Enter') {
        if (event.shiftKey) return; // shift+enter inserts a newline
        event.preventDefault();
        event.stopPropagation();
        if (pickerZoneRef.current === 'tabs') {
          // Enter on the tab row drops into the results list.
          goToZone('list');
          setActiveIndex(0);
          return;
        }
        const option =
          filteredOptionsRef.current[activeIndexRef.current] ?? filteredOptionsRef.current[0];
        if (option) handleSelect(option);
      }
    };

    document.addEventListener('keydown', handlePickerKeys, true);
    return () => {
      document.removeEventListener('keydown', handlePickerKeys, true);
    };
  }, [editor, handleSelect, pickerState]);

  if (!pickerState) return null;

  return createPortal(
    <div
      ref={dropdownRef}
      className="fixed z-[10000]"
      style={{ visibility: 'hidden', top: 0, left: 0 }}
    >
      <SlashPickerDropdown
        options={filteredOptions}
        activeIndex={pickerZone === 'tabs' ? -1 : activeIndex}
        onSelect={handleSelect}
        isLoading={pickerLoading}
        showRestrictionBanner={showRestrictionBanner}
        trigger={pickerState.trigger}
        query={query}
        filter={pickerFilter}
        onFilterChange={setPickerFilter}
        tabsFocused={pickerZone === 'tabs'}
        agentCount={agentMatchCount}
        skillCount={skillMatchCount}
      />
    </div>,
    document.body
  );
}

AgentSlashPickerPlugin.propTypes = {
  agents: PropTypes.array,
  skills: PropTypes.array,
  isLoading: PropTypes.bool,
  isAgentLoading: PropTypes.bool,
  isSkillLoading: PropTypes.bool,
  showRestrictionBanner: PropTypes.bool,
  onAgentSelect: PropTypes.func,
  onSkillSelect: PropTypes.func,
  onSkillsSelect: PropTypes.func,
  isMentionMenuOpenRef: PropTypes.object,
};

/**
 * Plugin that detects `@` typing and shows UserPickerDropdown at the cursor.
 * Inserts a UserMentionNode (displays @Name, serializes @email to backend).
 * Supports infinite-scroll pagination: next page loads when the list is scrolled to the bottom.
 */
const USER_MENTION_LIMIT = 30;

function AtMentionPlugin() {
  const [editor] = useLexicalComposerContext();
  const [mentionState, setMentionState] = useState(null);
  const [users, setUsers] = useState([]);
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
  // Keep latest-value refs in sync after every render (useLayoutEffect avoids the render-phase ref warning)
  useLayoutEffect(() => {
    filteredUsersRef.current = filteredUsers;
    activeIndexRef.current = activeIndex;
  });

  // Fetch users on mount with empty query — result stored as the permanent base list
  const { users: cachedUsers } = useUserSearch({ limit: USER_MENTION_LIMIT });

  useEffect(() => {
    if (cachedUsers.length === 0) return;
    const normalized = normalizeUsersResponse(cachedUsers);
    setBaseUsers(normalized);
    setUsers(normalized);
    setHasMore(normalized.length === USER_MENTION_LIMIT);
    setOffset(USER_MENTION_LIMIT);
    basePaginationRef.current = {
      offset: USER_MENTION_LIMIT,
      hasMore: normalized.length === USER_MENTION_LIMIT,
    };
  }, [cachedUsers]);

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

  // Enter key selects the active item — CRITICAL priority beats the send-message handler
  useEffect(() => {
    if (!mentionState) return;
    return editor.registerCommand(
      KEY_ENTER_COMMAND,
      (e) => {
        const filtered = filteredUsersRef.current;
        if (filtered.length === 0) return false;
        const user = filtered[activeIndexRef.current] ?? filtered[0];
        if (!user) return false;
        e?.preventDefault();
        handleSelect(user);
        return true;
      },
      COMMAND_PRIORITY_CRITICAL
    );
  }, [editor, mentionState, handleSelect]);

  if (!mentionState) return null;

  return createPortal(
    <div
      ref={dropdownRef}
      className="fixed z-[10000]"
      style={{ visibility: 'hidden', top: 0, left: 0 }}
    >
      <UserPickerDropdown
        users={filteredUsers}
        onSelect={handleSelect}
        onLoadMore={handleLoadMore}
        hasMore={hasMore}
        loadingMore={loadingMore}
        activeIndex={activeIndex}
      />
    </div>,
    document.body
  );
}

AtMentionPlugin.propTypes = {};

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

function CustomValueSyncPlugin({ value, mentionData, mentionTriggers = [], restore }) {
  const [editor] = useLexicalComposerContext();
  const appliedRestoreTokenRef = useRef(null);

  useEffect(() => {
    // A restore (editing a previously sent message that carried mentions) seeds the
    // agent/skill chips from the request instead of the live editor, and forces a
    // rebuild even when the text is unchanged/empty.
    const restoreToken = restore?.token ?? null;
    const isRestore = restoreToken !== null && restoreToken !== appliedRestoreTokenRef.current;

    const timeoutId = setTimeout(() => {
      editor.update(() => {
        const root = $getRoot();
        const currentText = root.getTextContent();
        const normalizedValue = value ?? '';

        // Build the valid mention keys set early so we can use it in the skip check below
        const validMentionKeys = new Set(mentionData?.map((item) => item.value) || []);
        const allowSlashMentions = Array.isArray(mentionTriggers) && mentionTriggers.includes('/');

        if (!isRestore && currentText === normalizedValue) {
          // Even when text matches, pasted {{VAR}} tokens may still be
          // plain text nodes rather than mention nodes.  Check both patterns.
          const pendingMentions =
            validMentionKeys.size > 0
              ? [
                  ...[...normalizedValue.matchAll(/\{\{([A-Z_][A-Z0-9_]*)\}\}/g)].map((m) => m[1]),
                  ...(allowSlashMentions
                    ? [...normalizedValue.matchAll(/(?<![A-Za-z0-9])\/([A-Z_][A-Z0-9_]*)/g)].map(
                        (m) => m[1]
                      )
                    : []),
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

        // Preserve agent/skill mention chips across an external text replacement
        // (e.g. prompt enhancement) — they carry no text, so the naive rebuild below
        // would drop them. On an explicit clear (empty value, e.g. after sending) they
        // are intentionally not preserved so the composer fully resets.
        // On a restore (editing a sent message that had mentions) the chips are seeded
        // from the request instead, so they reappear even with empty/changed text.
        let preservedAgent;
        let preservedSkills;
        if (isRestore) {
          appliedRestoreTokenRef.current = restoreToken;
          preservedAgent = restore?.agent ?? null;
          preservedSkills = dedupeSkills(Array.isArray(restore?.skills) ? restore.skills : []);
        } else {
          preservedAgent =
            normalizedValue.length > 0
              ? ($nodesOfType(AgentMentionNode)[0]?.getAgentDetail?.() ?? null)
              : null;
          preservedSkills =
            normalizedValue.length > 0
              ? dedupeSkills(
                  $nodesOfType(SkillMentionNode)
                    .map((node) => node?.getSkill?.())
                    .filter(Boolean)
                )
              : [];
        }

        root.clear();

        const paragraph = $createParagraphNode();

        if (preservedAgent) {
          paragraph.append($createAgentMentionNode(preservedAgent));
        }
        for (const preservedSkill of preservedSkills) {
          paragraph.append($createSkillMentionNode(preservedSkill));
        }

        if (normalizedValue.length > 0) {
          // Parse the text for configured vault mentions and create appropriate nodes.

          const braceRegex = /\{\{([A-Z_][A-Z0-9_]*)\}\}/g;
          const slashRegex = allowSlashMentions ? /\/([A-Z_][A-Z0-9_]*)/g : null;

          let index = 0;

          while (index < normalizedValue.length) {
            braceRegex.lastIndex = index;
            if (slashRegex) {
              slashRegex.lastIndex = index;
            }

            const braceMatch = braceRegex.exec(normalizedValue);
            const slashMatch = slashRegex ? slashRegex.exec(normalizedValue) : null;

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
  }, [editor, value, mentionData, mentionTriggers, restore]);

  return null;
}

CustomValueSyncPlugin.propTypes = {
  value: PropTypes.string,
  mentionData: PropTypes.array,
  mentionTriggers: PropTypes.arrayOf(PropTypes.string),
  restore: PropTypes.shape({
    token: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    agent: PropTypes.object,
    skills: PropTypes.array,
  }),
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
    agentOptions = [],
    agentOptionsLoading = false,
    onAgentSelect,
    skillOptions = [],
    skillOptionsLoading = false,
    onSkillSelect,
    onSkillsSelect,
    menuHeader = 'List',
    onVaultCreated,
    mentionRestore,
    testId,
    id,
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
    return ['{{'];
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
    const [CustomMentionNode, replacement] = createCustomMentionNodeConfig();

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
      nodes: [CustomMentionNode, replacement, UserMentionNode, AgentMentionNode, SkillMentionNode],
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
        <MentionDetailProvider>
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
                  id={id}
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
            <OnChangePlugin onChange={handleChange} ignoreSelectionChange />
            <CustomKeyboardPlugin onKeyDown={onKeyDown} isMentionMenuOpen={isMentionMenuOpen} />
            {mentionData.length > 0 && (
              <CustomTriggerTrackerPlugin
                hasTriggerRef={hasTriggerRef}
                mentionTriggers={triggers}
              />
            )}
            <CustomEditorRefPlugin editorRef={ref} editorInstanceRef={editorInstanceRef} />
            <CustomValueSyncPlugin
              value={value}
              mentionData={mentionData}
              mentionTriggers={triggers}
              restore={mentionRestore}
            />
            <VaultMentionConvertPlugin mentionData={mentionData} mentionTriggers={triggers} />
            <SelectionActionPlugin onAddToVault={handleAddToVault} />
            <ClipboardPlugin onFilePaste={onFilePaste} />
            <AtMentionPlugin />
            {(agentOptions.length > 0 ||
              agentOptionsLoading ||
              skillOptions.length > 0 ||
              skillOptionsLoading) && (
              <AgentSlashPickerPlugin
                agents={agentOptions}
                skills={skillOptions}
                isLoading={agentOptionsLoading || skillOptionsLoading}
                isAgentLoading={agentOptionsLoading}
                isSkillLoading={skillOptionsLoading}
                showRestrictionBanner={!agentOptionsLoading || !skillOptionsLoading}
                onAgentSelect={onAgentSelect}
                onSkillSelect={onSkillSelect}
                onSkillsSelect={onSkillsSelect}
                isMentionMenuOpenRef={isMentionMenuOpen}
              />
            )}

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
        </MentionDetailProvider>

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
  agentOptions: PropTypes.arrayOf(PropTypes.object),
  agentOptionsLoading: PropTypes.bool,
  onAgentSelect: PropTypes.func,
  skillOptions: PropTypes.arrayOf(PropTypes.object),
  skillOptionsLoading: PropTypes.bool,
  onSkillSelect: PropTypes.func,
  onSkillsSelect: PropTypes.func,
  menuHeader: PropTypes.string,
  onVaultCreated: PropTypes.func,
  mentionRestore: PropTypes.shape({
    token: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    agent: PropTypes.object,
    skills: PropTypes.array,
  }),
  id: PropTypes.string,
};

export default CustomMentionsEditor;
