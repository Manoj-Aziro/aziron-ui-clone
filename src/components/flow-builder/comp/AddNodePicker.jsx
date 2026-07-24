import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  Brain,
  BrainCircuit,
  Braces,
  CalendarClock,
  Clock,
  Cloud,
  CloudDownload,
  Code2,
  CornerDownLeft,
  Cpu,
  Database,
  DatabaseZap,
  Eraser,
  FileInput,
  FileText,
  Film,
  FolderInput,
  Gauge,
  GitBranch,
  GitMerge,
  Globe,
  HardDrive,
  Image,
  Keyboard,
  Lightbulb,
  LineChart,
  List,
  Mail,
  MailCheck,
  MessageCircle,
  Microscope,
  Network,
  Package,
  PackageOpen,
  Play,
  Plug,
  Plus,
  Radio,
  RefreshCw,
  Repeat,
  RotateCw,
  Route,
  Save,
  ScanSearch,
  Search,
  SearchX,
  Shield,
  Shuffle,
  Sparkles,
  Split,
  Table,
  Terminal,
  Timer,
  UserCheck,
  UserSearch,
  Users,
  Variable,
  Wand2,
  Waypoints,
  Webhook,
  X,
  Zap,
} from 'lucide-react';

const CATEGORY_META = {
  Triggers: { color: '#f59e0b', icon: Zap, desc: 'Start workflows' },
  'Control Flow': { color: '#0284c7', icon: Split, desc: 'Routing, loops & branches' },
  Logic: { color: '#2563eb', icon: GitBranch, desc: 'Conditions & rules' },
  AI: { color: '#7c3aed', icon: Brain, desc: 'LLM-powered intelligence' },
  Data: { color: '#16a34a', icon: Shuffle, desc: 'Transform & process data' },
  Execution: { color: '#d97706', icon: Terminal, desc: 'Run code' },
  Integration: { color: '#6366f1', icon: Plug, desc: 'External system calls' },
  Communication: { color: '#db2777', icon: Bell, desc: 'Notify & message' },
  Interactive: { color: '#ea580c', icon: UserCheck, desc: 'Human-in-the-loop' },
  'File Handling': { color: '#e11d48', icon: FolderInput, desc: 'File processing' },
  Storage: { color: '#b45309', icon: HardDrive, desc: 'Persist & retrieve' },
  'Data Science': { color: '#0891b2', icon: Microscope, desc: 'DataFrames, models & charts' },
  'Machine Learning': { color: '#9333ea', icon: Cpu, desc: 'Registry, notebooks & inference' },
  Safety: { color: '#0369a1', icon: Shield, desc: 'Validation & guardrails' },
  Timing: { color: '#64748b', icon: Timer, desc: 'Intervals & delays' },
};

const NODE_CATALOG = [
  {
    type: 'chat_trigger',
    label: 'Chat Trigger',
    cat: 'Triggers',
    icon: MessageCircle,
    desc: 'Entry point for flows started from the Prompt UI',
  },
  {
    type: 'webhook',
    label: 'Webhook Trigger',
    cat: 'Triggers',
    icon: Webhook,
    desc: 'Start on an inbound HTTP request to the flow webhook',
  },
  {
    type: 'cron',
    label: 'Cron Scheduler',
    cat: 'Triggers',
    icon: Clock,
    desc: 'Trigger on a cron expression or one-time schedule',
  },
  {
    type: 'schedule',
    label: 'Schedule Trigger',
    cat: 'Triggers',
    icon: CalendarClock,
    desc: 'Trigger flow execution on a schedule',
  },
  {
    type: 'bot_trigger',
    label: 'Azure Bot Trigger',
    cat: 'Triggers',
    icon: Bot,
    desc: 'Entry point for flows triggered from Microsoft Teams',
  },
  {
    type: 'router',
    label: 'Router',
    cat: 'Control Flow',
    icon: Shuffle,
    desc: 'Route execution to different paths by condition',
  },
  {
    type: 'loop',
    label: 'Loop Node',
    cat: 'Control Flow',
    icon: Repeat,
    desc: 'For, while, foreach, cycles and retry loop patterns',
  },
  {
    type: 'parallel_executor',
    label: 'Parallel Executor',
    cat: 'Control Flow',
    icon: Boxes,
    desc: 'Run multiple node tasks concurrently',
  },
  {
    type: 'prompt_intent_router',
    label: 'Prompt Intent Router',
    cat: 'Control Flow',
    icon: Route,
    desc: 'Classify the prompt with an LLM and route by intent',
  },
  {
    type: 'result_aggregator',
    label: 'Result Aggregator',
    cat: 'Control Flow',
    icon: GitMerge,
    desc: 'Merge outputs from parallel branches into one object',
  },
  {
    type: 'if_else',
    label: 'If / Else',
    cat: 'Logic',
    icon: GitBranch,
    desc: 'Conditional branching using CEL expressions',
  },
  {
    type: 'while',
    label: 'While Loop',
    cat: 'Logic',
    icon: RotateCw,
    desc: 'Loop while a CEL condition holds true',
  },
  {
    type: 'ai_extract',
    label: 'AI Extract',
    cat: 'AI',
    icon: Brain,
    desc: 'Extract structured data from text with schema validation',
  },
  {
    type: 'ai_research',
    label: 'AI Web Research',
    cat: 'AI',
    icon: Microscope,
    desc: 'Multi-source AI web research with fact checking',
  },
  {
    type: 'image_generation',
    label: 'Generate Image',
    cat: 'AI',
    icon: Image,
    desc: 'Generate images with GPT Image, DALL-E or Stable Diffusion',
  },
  {
    type: 'profile_matcher',
    label: 'Profile Matcher',
    cat: 'AI',
    icon: UserSearch,
    desc: 'Rank vector-DB profiles against a job description',
  },
  {
    type: 'similarity_search',
    label: 'Similarity Search',
    cat: 'AI',
    icon: ScanSearch,
    desc: 'Semantic similarity search over a vector database',
  },
  {
    type: 'vector_upsert',
    label: 'Vector Upsert',
    cat: 'AI',
    icon: Database,
    desc: 'Embed documents and upsert them into a vector store',
  },
  {
    type: 'data_source',
    label: 'Data Source',
    cat: 'Data',
    icon: Database,
    desc: 'Load data from files, databases and other sources',
  },
  {
    type: 'transform',
    label: 'Data Transform',
    cat: 'Data',
    icon: Shuffle,
    desc: 'Transform and reshape data in many ways',
  },
  {
    type: 'join',
    label: 'Join / Merge',
    cat: 'Data',
    icon: GitMerge,
    desc: 'Join or merge data from multiple sources',
  },
  {
    type: 'set_state',
    label: 'Set State',
    cat: 'Data',
    icon: Variable,
    desc: 'Define global variables shared across the flow',
  },
  {
    type: 'web_scraper',
    label: 'Web Scraper',
    cat: 'Data',
    icon: Globe,
    desc: 'Scrape page content using CSS selectors',
  },
  {
    type: 'website_crawler',
    label: 'Website Crawler',
    cat: 'Data',
    icon: Network,
    desc: 'Recursively crawl a site and extract content',
  },
  {
    type: 'code_block',
    label: 'Code Block',
    cat: 'Execution',
    icon: Braces,
    desc: 'Run JavaScript, Python, Bash or Go with context access',
  },
  {
    type: 'code',
    label: 'Code Execution',
    cat: 'Execution',
    icon: Code2,
    desc: 'Execute code in various programming languages',
  },
  {
    type: 'api_call',
    label: 'API Call',
    cat: 'Integration',
    icon: Globe,
    desc: 'Make HTTP requests to external APIs',
  },
  {
    type: 'polling_api',
    label: 'Polling API',
    cat: 'Integration',
    icon: RefreshCw,
    desc: 'Poll an API on an interval until it signals final',
  },
  {
    type: 'notification',
    label: 'Notification',
    cat: 'Communication',
    icon: Bell,
    desc: 'Stream real-time progress notifications to clients',
  },
  {
    type: 'email',
    label: 'Email Notification',
    cat: 'Communication',
    icon: Mail,
    desc: 'Send email with HTML, templates and attachments',
  },
  {
    type: 'microsoft_email',
    label: 'Microsoft 365 Email',
    cat: 'Communication',
    icon: MailCheck,
    desc: 'Send from a Microsoft 365 mailbox via Graph API',
  },
  {
    type: 'teams_notification',
    label: 'Teams Notification',
    cat: 'Communication',
    icon: Users,
    desc: 'Send a proactive message to a Teams user or channel',
  },
  {
    type: 'display_media',
    label: 'Display Media',
    cat: 'Communication',
    icon: Film,
    desc: 'Render an image or video artifact inline in chat',
  },
  {
    type: 'human_approval',
    label: 'Human Approval',
    cat: 'Interactive',
    icon: UserCheck,
    desc: 'Pause for human approval before continuing',
  },
  {
    type: 'input',
    label: 'User Input',
    cat: 'Interactive',
    icon: Keyboard,
    desc: 'Pause and collect input from the user',
  },
  {
    type: 'document_extractor',
    label: 'Document Extractor',
    cat: 'File Handling',
    icon: FileText,
    desc: 'Extract text from DOCX, PDF and TXT files',
  },
  {
    type: 'file_ingestion',
    label: 'File Ingestion',
    cat: 'File Handling',
    icon: FolderInput,
    desc: 'Receive uploads and route by detected file type',
  },
  {
    type: 'workspace_storage',
    label: 'Workspace Storage',
    cat: 'Storage',
    icon: HardDrive,
    desc: 'Read and write files in Aziron workspace storage',
  },
  {
    type: 'onedrive_get_file',
    label: 'OneDrive: Get File',
    cat: 'Storage',
    icon: CloudDownload,
    desc: 'Download a file from OneDrive via Graph API',
  },
  {
    type: 'onedrive_list_files',
    label: 'OneDrive: List Files',
    cat: 'Storage',
    icon: Cloud,
    desc: 'List files in a OneDrive folder via Graph API',
  },
  {
    type: 'ds_load',
    label: 'DS Load',
    cat: 'Data Science',
    icon: FileInput,
    desc: 'Load a CSV or JSON dataset into the DS session',
  },
  {
    type: 'ds_transform',
    label: 'DS Transform',
    cat: 'Data Science',
    icon: Table,
    desc: 'Filter, groupby, sort, rename, fillna a DataFrame',
  },
  {
    type: 'ds_feature',
    label: 'DS Feature Engineering',
    cat: 'Data Science',
    icon: Wand2,
    desc: 'Engineer features: lags, rolling stats, encoding',
  },
  {
    type: 'ds_split',
    label: 'DS Split',
    cat: 'Data Science',
    icon: Split,
    desc: 'Split a DataFrame into train, test and validation',
  },
  {
    type: 'ds_train',
    label: 'DS Train',
    cat: 'Data Science',
    icon: BrainCircuit,
    desc: 'Train a sklearn / XGBoost / LightGBM model',
  },
  {
    type: 'ds_infer',
    label: 'DS Infer',
    cat: 'Data Science',
    icon: Cpu,
    desc: 'Run inference - Chronos forecasting or sklearn predict',
  },
  {
    type: 'ds_evaluate',
    label: 'DS Evaluate',
    cat: 'Data Science',
    icon: Gauge,
    desc: 'Evaluate a trained model and return metrics',
  },
  {
    type: 'ds_explain',
    label: 'DS Explain',
    cat: 'Data Science',
    icon: Lightbulb,
    desc: 'Explain a model via SHAP or feature importance',
  },
  {
    type: 'ds_stats',
    label: 'DS Stats',
    cat: 'Data Science',
    icon: BarChart3,
    desc: 'Descriptive stats, aggregations and correlations',
  },
  {
    type: 'ds_plot',
    label: 'DS Plot',
    cat: 'Data Science',
    icon: LineChart,
    desc: 'Render a chart and return it as a base64 PNG',
  },
  {
    type: 'ds_embed',
    label: 'DS Embed',
    cat: 'Data Science',
    icon: Waypoints,
    desc: 'Generate SentenceTransformer embeddings as a column',
  },
  {
    type: 'ds_model_load',
    label: 'DS Model Load',
    cat: 'Data Science',
    icon: Package,
    desc: 'Load a pre-trained model into the session',
  },
  {
    type: 'ds_save_model',
    label: 'DS Save Model',
    cat: 'Data Science',
    icon: Save,
    desc: 'Serialize a trained model to disk for reuse',
  },
  {
    type: 'ds_session_clear',
    label: 'DS Session Clear',
    cat: 'Data Science',
    icon: Eraser,
    desc: 'Free all DataFrames and models for this run',
  },
  {
    type: 'ml_register_model',
    label: 'ML Register Model',
    cat: 'Machine Learning',
    icon: DatabaseZap,
    desc: 'Register a trained model artifact at stage dev',
  },
  {
    type: 'ml_promote_model',
    label: 'ML Promote Model',
    cat: 'Machine Learning',
    icon: ArrowUpCircle,
    desc: 'Promote a model to the next stage after approval',
  },
  {
    type: 'ml_list_models',
    label: 'ML List Models',
    cat: 'Machine Learning',
    icon: List,
    desc: 'Query the ML Registry, filter by stage',
  },
  {
    type: 'ml_load_registered_model',
    label: 'ML Load Registered Model',
    cat: 'Machine Learning',
    icon: PackageOpen,
    desc: 'Resolve and load a registered model',
  },
  {
    type: 'ml_notebook_run',
    label: 'ML Notebook Run',
    cat: 'Machine Learning',
    icon: Play,
    desc: 'Run a marimo notebook headlessly',
  },
  {
    type: 'ml_notebook_stream_run',
    label: 'ML Notebook Run (Streaming)',
    cat: 'Machine Learning',
    icon: Radio,
    desc: 'Stream notebook panels into chat as they render',
  },
  {
    type: 'model_predict',
    label: 'Model Predict',
    cat: 'Machine Learning',
    icon: Sparkles,
    desc: 'Run inference on a registered model',
  },
  {
    type: 'guardrails',
    label: 'Guardrails',
    cat: 'Safety',
    icon: Shield,
    desc: 'Validate input for PII, jailbreaks and misuse',
  },
  {
    type: 'setInterval',
    label: 'Set Interval',
    cat: 'Timing',
    icon: Timer,
    desc: 'Run a target node repeatedly at an interval',
  },
];

const FREQUENT_TYPES = [
  'chat_trigger',
  'api_call',
  'code_block',
  'if_else',
  'transform',
  'human_approval',
];
const CATEGORY_NAMES = Object.keys(CATEGORY_META);
export const ADD_NODE_PICKER_NODE_COUNT = NODE_CATALOG.length;
export const ADD_NODE_PICKER_CATALOG_LENGTH = NODE_CATALOG.length;
const TINT_SUFFIX = '1f';

const getCategory = (name) => ({
  name,
  ...CATEGORY_META[name],
  nodes: NODE_CATALOG.filter((node) => node.cat === name),
});

const CATEGORIES = CATEGORY_NAMES.map(getCategory);
const NODE_BY_TYPE = NODE_CATALOG.reduce((acc, node) => {
  acc[node.type] = node;
  return acc;
}, {});
const FREQUENT = FREQUENT_TYPES.map((type) => NODE_BY_TYPE[type]).filter(Boolean);

const Kbd = ({ children }) => (
  <span className="inline-flex min-w-[18px] items-center justify-center rounded-[5px] border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
    {children}
  </span>
);

const HighlightedText = ({ text, query }) => {
  if (!query) return text;
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  if (index < 0) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded bg-primary/20 px-0.5 text-inherit">
        {text.slice(index, index + query.length)}
      </mark>
      {text.slice(index + query.length)}
    </>
  );
};

function SectionLabel({ children }) {
  return (
    <div className="px-3 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </div>
  );
}

function ActiveAccent({ color, show }) {
  if (!show) return null;

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-[14%] bottom-[14%] w-[3px] rounded-full transition-transform duration-200"
      style={{ background: color }}
    />
  );
}

const getActiveSurfaceStyle = (color, active) =>
  active
    ? {
        background: `${color}1a`,
        boxShadow: `inset 0 0 0 1px ${color}29`,
      }
    : undefined;

const getEntryOptionId = (entry) => {
  if (entry?.kind === 'category') {
    return `node-picker-category-${entry.category.name.toLowerCase().replace(/\s+/g, '-')}`;
  }
  if (entry?.kind === 'node') {
    return `node-picker-node-${entry.node.type.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  }
  return undefined;
};

function NodeRow({ id, node, query, active, onSelect, onHover }) {
  const Icon = node.icon;
  const color = CATEGORY_META[node.cat]?.color || '#64748b';

  return (
    <button
      id={id}
      type="button"
      role="option"
      aria-selected={active}
      onMouseEnter={onHover}
      onFocus={onHover}
      onClick={() => onSelect(node)}
      className="group relative flex w-full items-center gap-3 rounded-xl py-2.5 pl-4 pr-3 text-left transition-all duration-200 hover:bg-muted/60"
      style={getActiveSurfaceStyle(color, active)}
    >
      <ActiveAccent color={color} show={active} />
      <span
        className="relative grid size-10 flex-shrink-0 place-items-center rounded-[11px] transition-transform duration-200 group-hover:scale-[1.06] group-hover:-rotate-[1.5deg]"
        style={{ background: `${color}${TINT_SUFFIX}`, boxShadow: `inset 0 0 0 1px ${color}2b` }}
      >
        <Icon size={18} style={{ color }} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[13.5px] font-semibold text-foreground">
          <HighlightedText text={node.label} query={query} />
        </span>
        <span className="truncate text-[11.5px] text-muted-foreground">
          <HighlightedText text={node.desc} query={query} />
        </span>
      </span>
      <code className="hidden flex-shrink-0 rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground md:block">
        {node.type}
      </code>
      <CornerDownLeft
        className="flex-shrink-0 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
        size={14}
      />
    </button>
  );
}

function CategoryRow({ id, category, active, onSelect, onHover }) {
  const Icon = category.icon;

  return (
    <button
      id={id}
      type="button"
      role="option"
      aria-selected={active}
      onMouseEnter={onHover}
      onFocus={onHover}
      onClick={() => onSelect(category.name)}
      className="group relative flex w-full items-center gap-3 rounded-xl py-2.5 pl-4 pr-3 text-left transition-all duration-200 hover:bg-muted/60"
      style={getActiveSurfaceStyle(category.color, active)}
    >
      <ActiveAccent color={category.color} show={active} />
      <span
        className="grid size-11 flex-shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-[1.06] group-hover:-rotate-[1.5deg]"
        style={{
          background: `${category.color}${TINT_SUFFIX}`,
          boxShadow: `inset 0 0 0 1px ${category.color}2b`,
        }}
      >
        <Icon size={20} style={{ color: category.color }} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold text-foreground">{category.name}</span>
        <span className="truncate text-[11.5px] text-muted-foreground">{category.desc}</span>
      </span>
      <span
        className="flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
        style={{ background: `${category.color}${TINT_SUFFIX}`, color: category.color }}
      >
        {category.nodes.length}
      </span>
    </button>
  );
}

function FrequentNodeCard({ id, node, active, onSelect, onHover }) {
  const Icon = node.icon;
  const color = CATEGORY_META[node.cat]?.color || '#64748b';

  return (
    <button
      id={id}
      type="button"
      role="option"
      aria-selected={active}
      onMouseEnter={onHover}
      onFocus={onHover}
      onClick={() => onSelect(node)}
      className="group relative flex min-w-0 items-center gap-2.5 rounded-xl border border-border px-2.5 py-2.5 text-left transition-all duration-200 hover:bg-muted/60"
      style={getActiveSurfaceStyle(color, active)}
    >
      <ActiveAccent color={color} show={active} />
      <span
        className="grid size-9 flex-shrink-0 place-items-center rounded-[10px] transition-transform duration-200 group-hover:scale-[1.06] group-hover:-rotate-[1.5deg]"
        style={{ background: `${color}${TINT_SUFFIX}`, boxShadow: `inset 0 0 0 1px ${color}2b` }}
      >
        <Icon size={16} style={{ color }} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[12.5px] font-semibold text-foreground">{node.label}</span>
        <span className="truncate text-[11px] text-muted-foreground">{node.desc}</span>
      </span>
    </button>
  );
}

export function AddNodePicker({ isOpen, onAdd, onClose }) {
  if (!isOpen) return null;

  return <AddNodePickerDialog onAdd={onAdd} onClose={onClose} />;
}

function AddNodePickerDialog({ onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef(null);
  const listboxId = 'add-node-picker-options';

  const trimmedQuery = query.trim();
  const activeCategory = selectedCategory
    ? CATEGORIES.find((cat) => cat.name === selectedCategory)
    : null;

  const visibleEntries = useMemo(() => {
    if (trimmedQuery) {
      const q = trimmedQuery.toLowerCase();
      return NODE_CATALOG.filter(
        (node) =>
          node.label.toLowerCase().includes(q) ||
          node.desc.toLowerCase().includes(q) ||
          node.type.toLowerCase().includes(q)
      ).map((node) => ({ kind: 'node', node }));
    }

    if (activeCategory) {
      return activeCategory.nodes.map((node) => ({ kind: 'node', node }));
    }

    return CATEGORIES.map((cat) => ({ kind: 'category', category: cat })).concat(
      FREQUENT.map((node) => ({ kind: 'node', node }))
    );
  }, [activeCategory, trimmedQuery]);

  useEffect(() => {
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(focusTimer);
  }, []);

  const handleQueryChange = useCallback((event) => {
    setQuery(event.target.value);
    setActiveIndex(-1);
  }, []);

  const clearQuery = useCallback(() => {
    setQuery('');
    setActiveIndex(-1);
  }, []);

  const pickNode = useCallback(
    (node) => {
      onAdd(node.type, null);
    },
    [onAdd]
  );

  const openCategory = useCallback((categoryName) => {
    setSelectedCategory(categoryName);
    setQuery('');
    setActiveIndex(-1);
    inputRef.current?.focus();
  }, []);

  const goBack = useCallback(() => {
    setSelectedCategory(null);
    setQuery('');
    setActiveIndex(-1);
    inputRef.current?.focus();
  }, []);

  const handleKeyDown = useCallback(
    (event) => {
      const stopHandledEvent = () => {
        event.preventDefault();
        event.stopPropagation();
      };

      if (event.key === 'Escape') {
        stopHandledEvent();
        onClose();
        return;
      }

      if (event.key === 'ArrowDown') {
        stopHandledEvent();
        setActiveIndex((current) =>
          visibleEntries.length ? (current + 1 + visibleEntries.length) % visibleEntries.length : -1
        );
        return;
      }

      if (event.key === 'ArrowUp') {
        stopHandledEvent();
        setActiveIndex((current) =>
          visibleEntries.length
            ? current < 0
              ? visibleEntries.length - 1
              : (current - 1 + visibleEntries.length) % visibleEntries.length
            : -1
        );
        return;
      }

      if (event.key === 'Enter' && activeIndex >= 0) {
        stopHandledEvent();
        const entry = visibleEntries[activeIndex];
        if (entry?.kind === 'category') openCategory(entry.category.name);
        if (entry?.kind === 'node') pickNode(entry.node);
        return;
      }

      if (event.key === 'ArrowRight' && visibleEntries[activeIndex]?.kind === 'category') {
        stopHandledEvent();
        openCategory(visibleEntries[activeIndex].category.name);
        return;
      }

      if (
        (event.key === 'ArrowLeft' || (event.key === 'Backspace' && !query)) &&
        selectedCategory
      ) {
        stopHandledEvent();
        goBack();
      }
    },
    [activeIndex, goBack, onClose, openCategory, pickNode, query, selectedCategory, visibleEntries]
  );

  const inCategory = Boolean(activeCategory && !trimmedQuery);
  const activeOptionId =
    activeIndex >= 0 && activeIndex < visibleEntries.length
      ? getEntryOptionId(visibleEntries[activeIndex])
      : undefined;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-slate-950/30 backdrop-blur-[3px]"
        aria-label="Close node picker"
        onClick={onClose}
      />
      <div
        className="relative flex w-[484px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[18px] border border-border bg-popover shadow-2xl animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-200"
        style={{
          height: 'min(580px, calc(100vh - 80px))',
          boxShadow:
            '0 24px 70px -18px rgb(15 23 42 / 0.32), 0 8px 24px -12px rgb(15 23 42 / 0.18)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Add a node"
        onKeyDownCapture={handleKeyDown}
      >
        <div className="flex-shrink-0 border-b border-border px-3 pb-2.5 pt-3">
          <div className="mb-2.5 flex items-center gap-2">
            {inCategory ? (
              <button
                type="button"
                onClick={goBack}
                className="grid size-7 flex-shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted"
                aria-label="Back to categories"
              >
                <ArrowLeft size={16} />
              </button>
            ) : (
              <span className="grid size-7 flex-shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
                <Plus size={16} />
              </span>
            )}
            <div className="flex flex-col leading-tight">
              <span className="text-[13px] font-semibold text-foreground">
                {inCategory ? activeCategory.name : 'Add a node'}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {inCategory
                  ? `${activeCategory.nodes.length} nodes`
                  : `${ADD_NODE_PICKER_NODE_COUNT} node types · ${CATEGORIES.length} categories`}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="ml-auto grid size-7 flex-shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted"
              aria-label="Close node picker"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 transition-all focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10">
            <Search size={15} className="flex-shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={handleQueryChange}
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-label="Search nodes"
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-expanded="true"
              aria-activedescendant={activeOptionId}
              placeholder={
                inCategory
                  ? `Search ${activeCategory.name}...`
                  : `Search all ${ADD_NODE_PICKER_NODE_COUNT} nodes...`
              }
              className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
            />
            {query ? (
              <button
                type="button"
                onClick={clearQuery}
                className="grid size-5 place-items-center rounded-md text-muted-foreground hover:bg-muted"
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            ) : (
              <Kbd>/</Kbd>
            )}
          </div>
        </div>

        <div
          id={listboxId}
          role="listbox"
          aria-label="Node picker options"
          aria-activedescendant={activeOptionId}
          className="flow-node-picker__scroll min-h-0 flex-1 overflow-y-auto px-2 py-1.5"
        >
          {trimmedQuery ? (
            <>
              {visibleEntries.length ? (
                <SectionLabel>
                  {visibleEntries.length} result{visibleEntries.length === 1 ? '' : 's'}
                </SectionLabel>
              ) : (
                <div className="flex flex-col items-center gap-3 py-14">
                  <SearchX size={26} className="text-muted-foreground" />
                  <p className="text-[13px] text-muted-foreground">
                    No nodes match &quot;{query}&quot;
                  </p>
                  <button
                    type="button"
                    onClick={clearQuery}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    Clear search
                  </button>
                </div>
              )}
              {visibleEntries.map((entry, index) => (
                <NodeRow
                  key={entry.node.type}
                  id={getEntryOptionId(entry)}
                  node={entry.node}
                  query={trimmedQuery}
                  active={activeIndex === index}
                  onHover={() => setActiveIndex(index)}
                  onSelect={pickNode}
                />
              ))}
            </>
          ) : inCategory ? (
            visibleEntries.map((entry, index) => (
              <NodeRow
                key={entry.node.type}
                id={getEntryOptionId(entry)}
                node={entry.node}
                active={activeIndex === index}
                onHover={() => setActiveIndex(index)}
                onSelect={pickNode}
              />
            ))
          ) : (
            <>
              <SectionLabel>Categories</SectionLabel>
              {CATEGORIES.map((category, index) => (
                <CategoryRow
                  key={category.name}
                  id={getEntryOptionId({ kind: 'category', category })}
                  category={category}
                  active={activeIndex === index}
                  onHover={() => setActiveIndex(index)}
                  onSelect={openCategory}
                />
              ))}
              <SectionLabel>Frequently Used</SectionLabel>
              <div className="grid grid-cols-1 gap-1.5 pb-1 sm:grid-cols-2">
                {FREQUENT.map((node, offset) => {
                  const index = CATEGORIES.length + offset;
                  return (
                    <FrequentNodeCard
                      key={node.type}
                      id={getEntryOptionId({ kind: 'node', node })}
                      node={node}
                      active={activeIndex === index}
                      onHover={() => setActiveIndex(index)}
                      onSelect={pickNode}
                    />
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-shrink-0 items-center gap-3 border-t border-border px-3.5 py-2 text-[10.5px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            navigate
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd>
            select
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            <Kbd>
              <ArrowRight size={10} />
            </Kbd>
            open
          </span>
          <span className="ml-auto flex items-center gap-1">
            <Kbd>esc</Kbd>
            close
          </span>
        </div>
        <style>{`
          .flow-node-picker__scroll::-webkit-scrollbar {
            width: 10px;
          }
          .flow-node-picker__scroll::-webkit-scrollbar-thumb {
            background: hsl(var(--border));
            border-radius: 999px;
            border: 3px solid transparent;
            background-clip: content-box;
          }
          @media (prefers-reduced-motion: reduce) {
            .flow-node-picker__scroll *,
            .flow-node-picker__scroll *::before,
            .flow-node-picker__scroll *::after {
              transition-duration: 1ms !important;
              animation-duration: 1ms !important;
            }
          }
        `}</style>
      </div>
    </div>
  );
}
