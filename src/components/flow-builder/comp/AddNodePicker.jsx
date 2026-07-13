import { useState, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import {
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Clock,
  Bot,
  Database,
  Mail,
  Webhook,
  FileText,
  Globe,
  Zap,
  GitBranch,
  Terminal,
  X,
  Search,
  Layers,
  Cpu,
  RefreshCw,
  MousePointer,
  GitMerge,
  Braces,
  ScrollText,
  Filter,
  Plug,
  Bell,
  UserCheck,
  Shield,
  Wrench,
  Brain,
  MessageCircle,
  HardDrive,
  Building2,
  SplitSquareHorizontal,
  Code2,
  Network,
  Shuffle,
  Timer,
  Variable,
  BarChart3,
  ImageIcon,
  Microscope,
  FolderInput,
  Archive,
  Boxes,
  BotMessageSquare,
} from 'lucide-react';

// ─── Add-node picker ──────────────────────────────────────────────────────────
const PICKER_COLORS = {
  Bot: '#7c3aed',
  Webhook: '#6366f1',
  Zap: '#f59e0b',
  Globe: '#2563eb',
  Database: '#0891b2',
  Mail: '#06b6d4',
  FileText: '#f59e0b',
  GitBranch: '#0284c7',
  GitMerge: '#0284c7',
  Terminal: '#d97706',
  Cpu: '#d97706',
  Filter: '#16a34a',
  Code2: '#16a34a',
  Network: '#7c3aed',
  Braces: '#16a34a',
  Bell: '#be185d',
  UserCheck: '#ea580c',
  Shield: '#0369a1',
  Wrench: '#64748b',
  Brain: '#9333ea',
  MessageCircle: '#059669',
  Upload: '#e11d48',
  HardDrive: '#d97706',
  Building2: '#3b82f6',
  SplitSquareHorizontal: '#0284c7',
  Shuffle: '#0284c7',
  Timer: '#64748b',
  Variable: '#64748b',
  BarChart3: '#16a34a',
  ImageIcon: '#9333ea',
  Microscope: '#9333ea',
  FolderInput: '#e11d48',
  Archive: '#d97706',
  Boxes: '#2563eb',
  BotMessageSquare: '#059669',
  Plug: '#7c3aed',
  Layers: '#2563eb',
};
const PICKER_CATEGORIES = [
  {
    icon: SplitSquareHorizontal,
    bg: '#eff6ff',
    iconColor: '#0284c7',
    label: 'Control Flow',
    desc: 'Routing, branching, loops',
    iconKey: 'SplitSquareHorizontal',
  },
  {
    icon: Terminal,
    bg: '#fefce8',
    iconColor: '#d97706',
    label: 'Execution',
    desc: 'Run code & AI agents',
    iconKey: 'Terminal',
  },
  {
    icon: Filter,
    bg: '#f0fdf4',
    iconColor: '#16a34a',
    label: 'Data',
    desc: 'Transform & process data',
    iconKey: 'Filter',
  },
  {
    icon: Plug,
    bg: '#f5f3ff',
    iconColor: '#7c3aed',
    label: 'Integration',
    desc: 'External system calls',
    iconKey: 'Plug',
  },
  {
    icon: Zap,
    bg: '#fef9c3',
    iconColor: '#ca8a04',
    label: 'Trigger',
    desc: 'Start workflows',
    iconKey: 'Zap',
  },
  {
    icon: Bell,
    bg: '#fdf2f8',
    iconColor: '#be185d',
    label: 'Communication',
    desc: 'Notify & message users',
    iconKey: 'Bell',
  },
  {
    icon: UserCheck,
    bg: '#fff7ed',
    iconColor: '#ea580c',
    label: 'Interactive',
    desc: 'Human-in-loop actions',
    iconKey: 'UserCheck',
  },
  {
    icon: Shield,
    bg: '#f0f9ff',
    iconColor: '#0369a1',
    label: 'Logic',
    desc: 'Validation & rules',
    iconKey: 'Shield',
  },
  {
    icon: Wrench,
    bg: '#f8fafc',
    iconColor: '#64748b',
    label: 'Utility',
    desc: 'Helpers & control',
    iconKey: 'Wrench',
  },
  {
    icon: Brain,
    bg: '#faf5ff',
    iconColor: '#9333ea',
    label: 'Advanced Data',
    desc: 'AI + data intelligence',
    iconKey: 'Brain',
  },
  {
    icon: MessageCircle,
    bg: '#f0fdf4',
    iconColor: '#059669',
    label: 'Conversational',
    desc: 'NLP-based routing',
    iconKey: 'MessageCircle',
  },
  {
    icon: FolderInput,
    bg: '#fff1f2',
    iconColor: '#e11d48',
    label: 'File Handling',
    desc: 'File processing',
    iconKey: 'FolderInput',
  },
  {
    icon: HardDrive,
    bg: '#fef3c7',
    iconColor: '#d97706',
    label: 'Storage',
    desc: 'Persist & retrieve data',
    iconKey: 'HardDrive',
  },
  {
    icon: Boxes,
    bg: '#eff6ff',
    iconColor: '#2563eb',
    label: 'Concurrency',
    desc: 'Parallel execution',
    iconKey: 'Boxes',
  },
  {
    icon: Building2,
    bg: '#f0f4ff',
    iconColor: '#3b82f6',
    label: 'Microsoft / Bot',
    desc: 'Microsoft ecosystem',
    iconKey: 'Building2',
  },
];
const PICKER_FREQUENT = [
  {
    icon: Globe,
    bg: '#eff6ff',
    iconColor: '#2563eb',
    label: 'API Call',
    desc: 'Call external endpoints',
    iconKey: 'Globe',
  },
  {
    icon: Braces,
    bg: '#f0fdf4',
    iconColor: '#16a34a',
    label: 'Code Block',
    desc: 'Run inline code',
    iconKey: 'Braces',
  },
  {
    icon: MessageCircle,
    bg: '#f0fdf4',
    iconColor: '#059669',
    label: 'Chat Trigger',
    desc: 'Start from a chat message',
    iconKey: 'MessageCircle',
  },
  {
    icon: Filter,
    bg: '#f0fdf4',
    iconColor: '#16a34a',
    label: 'Transform',
    desc: 'Shape & map data',
    iconKey: 'Filter',
  },
  {
    icon: UserCheck,
    bg: '#fff7ed',
    iconColor: '#ea580c',
    label: 'Human Approval',
    desc: 'Pause for human review',
    iconKey: 'UserCheck',
  },
  {
    icon: GitBranch,
    bg: '#eff6ff',
    iconColor: '#0284c7',
    label: 'If / Else',
    desc: 'Branch on a condition',
    iconKey: 'GitBranch',
  },
];

// ─── Nodes grouped by category ─────────────────────────────────────────────────
const PICKER_NODES_BY_CATEGORY = {
  'Control Flow': [
    { icon: Shuffle, label: 'Router', desc: 'Route to multiple branches', iconKey: 'Shuffle' },
    {
      icon: GitBranch,
      label: 'If / Else',
      desc: 'Branch on a boolean condition',
      iconKey: 'GitBranch',
    },
    {
      icon: RefreshCw,
      label: 'While Loop',
      desc: 'Repeat steps while condition holds',
      iconKey: 'Wrench',
    },
    { icon: GitMerge, label: 'Join', desc: 'Merge parallel branches', iconKey: 'GitMerge' },
    {
      icon: SplitSquareHorizontal,
      label: 'Switch',
      desc: 'Multi-way branch on value',
      iconKey: 'SplitSquareHorizontal',
    },
    { icon: X, label: 'Break', desc: 'Exit a loop early', iconKey: 'Shield' },
    {
      icon: ChevronRight,
      label: 'Continue',
      desc: 'Skip to next loop iteration',
      iconKey: 'Shield',
    },
  ],
  Execution: [
    { icon: Braces, label: 'Code Block', desc: 'Write & run inline code', iconKey: 'Braces' },
    { icon: Bot, label: 'Agent Call', desc: 'Invoke an AI agent', iconKey: 'Bot' },
    { icon: Code2, label: 'Script Runner', desc: 'Execute an external script', iconKey: 'Code2' },
    { icon: Cpu, label: 'Function Executor', desc: 'Call a serverless function', iconKey: 'Cpu' },
    { icon: Terminal, label: 'CLI Task', desc: 'Run a shell command', iconKey: 'Terminal' },
  ],
  Data: [
    { icon: Shuffle, label: 'Transform', desc: 'Reshape data with a mapping', iconKey: 'Shuffle' },
    { icon: Filter, label: 'Filter', desc: 'Keep only matching records', iconKey: 'Filter' },
    { icon: Layers, label: 'Map', desc: 'Apply function to each item', iconKey: 'Layers' },
    {
      icon: BarChart3,
      label: 'Aggregate',
      desc: 'Sum, count, avg across records',
      iconKey: 'BarChart3',
    },
    { icon: Wrench, label: 'Formatter', desc: 'Format dates, numbers, strings', iconKey: 'Wrench' },
    { icon: Braces, label: 'Parser', desc: 'Parse JSON, CSV, XML', iconKey: 'Braces' },
  ],
  Integration: [
    { icon: Globe, label: 'API Call', desc: 'HTTP request to any endpoint', iconKey: 'Globe' },
    {
      icon: RefreshCw,
      label: 'Polling API',
      desc: 'Poll endpoint until result ready',
      iconKey: 'Globe',
    },
    { icon: Webhook, label: 'Webhook', desc: 'Receive inbound HTTP webhooks', iconKey: 'Webhook' },
    {
      icon: Database,
      label: 'Database Query',
      desc: 'Query SQL / NoSQL database',
      iconKey: 'Database',
    },
    {
      icon: Network,
      label: 'GraphQL Request',
      desc: 'Execute a GraphQL query',
      iconKey: 'Network',
    },
  ],
  Trigger: [
    {
      icon: MessageCircle,
      label: 'Chat Trigger',
      desc: 'Start flow from a chat message',
      iconKey: 'MessageCircle',
    },
    {
      icon: Webhook,
      label: 'Webhook Trigger',
      desc: 'Inbound HTTP request trigger',
      iconKey: 'Webhook',
    },
    { icon: Clock, label: 'Cron', desc: 'Recurring schedule trigger', iconKey: 'Timer' },
    { icon: Timer, label: 'Schedule', desc: 'One-time or interval schedule', iconKey: 'Timer' },
  ],
  Communication: [
    { icon: Bell, label: 'Notification', desc: 'Push in-app notification', iconKey: 'Bell' },
    { icon: Mail, label: 'Email', desc: 'Send a transactional email', iconKey: 'Mail' },
    {
      icon: Building2,
      label: 'Teams Notification',
      desc: 'Post to Microsoft Teams channel',
      iconKey: 'Building2',
    },
    {
      icon: Mail,
      label: 'Microsoft Email',
      desc: 'Send via Microsoft 365 / Outlook',
      iconKey: 'Mail',
    },
  ],
  Interactive: [
    {
      icon: UserCheck,
      label: 'Human Approval',
      desc: 'Pause for human review & approval',
      iconKey: 'UserCheck',
    },
    {
      icon: MousePointer,
      label: 'User Input',
      desc: 'Collect structured input from user',
      iconKey: 'UserCheck',
    },
  ],
  Logic: [
    {
      icon: Shield,
      label: 'Guardrails',
      desc: 'Safety & content policy checks',
      iconKey: 'Shield',
    },
    {
      icon: GitBranch,
      label: 'Condition',
      desc: 'Evaluate boolean expression',
      iconKey: 'GitBranch',
    },
    {
      icon: CheckCircle2,
      label: 'Validator',
      desc: 'Validate schema or field rules',
      iconKey: 'Shield',
    },
    {
      icon: Layers,
      label: 'Rule Engine',
      desc: 'Apply declarative business rules',
      iconKey: 'Shield',
    },
  ],
  Utility: [
    { icon: Timer, label: 'Delay', desc: 'Pause flow for a set duration', iconKey: 'Timer' },
    {
      icon: Variable,
      label: 'Set State',
      desc: 'Store a variable for later steps',
      iconKey: 'Variable',
    },
    { icon: ScrollText, label: 'Logger', desc: 'Emit structured log events', iconKey: 'Wrench' },
    {
      icon: Variable,
      label: 'Variable Setter',
      desc: 'Assign values to named variables',
      iconKey: 'Variable',
    },
    { icon: Clock, label: 'Timer', desc: 'Measure elapsed time between steps', iconKey: 'Timer' },
    {
      icon: BarChart3,
      label: 'Counter',
      desc: 'Increment / decrement a counter',
      iconKey: 'BarChart3',
    },
  ],
  'Advanced Data': [
    {
      icon: Microscope,
      label: 'Similarity Search',
      desc: 'Vector / semantic search',
      iconKey: 'Microscope',
    },
    { icon: Globe, label: 'Web Scraper', desc: 'Extract content from a webpage', iconKey: 'Globe' },
    {
      icon: Network,
      label: 'Website Crawler',
      desc: 'Crawl pages recursively',
      iconKey: 'Network',
    },
    { icon: Brain, label: 'AI Extract', desc: 'LLM-powered data extraction', iconKey: 'Brain' },
    {
      icon: ImageIcon,
      label: 'Image Generation',
      desc: 'Generate images with AI models',
      iconKey: 'ImageIcon',
    },
    {
      icon: Microscope,
      label: 'AI Research',
      desc: 'Deep research via AI agents',
      iconKey: 'Brain',
    },
    {
      icon: BarChart3,
      label: 'Data Enricher',
      desc: 'Augment records with external data',
      iconKey: 'BarChart3',
    },
  ],
  Conversational: [
    {
      icon: MessageCircle,
      label: 'Chat Trigger',
      desc: 'Start flow from chat message',
      iconKey: 'MessageCircle',
    },
    {
      icon: BotMessageSquare,
      label: 'Prompt Intent Router',
      desc: 'Route messages by intent',
      iconKey: 'BotMessageSquare',
    },
  ],
  'File Handling': [
    {
      icon: FolderInput,
      label: 'File Ingestion',
      desc: 'Upload & ingest files',
      iconKey: 'FolderInput',
    },
    {
      icon: FileText,
      label: 'Document Extractor',
      desc: 'Extract content from documents',
      iconKey: 'FileText',
    },
  ],
  Storage: [
    {
      icon: Archive,
      label: 'Vector Upsert',
      desc: 'Upsert embeddings to vector store',
      iconKey: 'Archive',
    },
    {
      icon: HardDrive,
      label: 'Workspace Storage',
      desc: 'Read / write workspace key-value',
      iconKey: 'HardDrive',
    },
    {
      icon: Database,
      label: 'Cache Storage',
      desc: 'Short-lived key-value cache',
      iconKey: 'Database',
    },
  ],
  Concurrency: [
    { icon: Boxes, label: 'Parallel Executor', desc: 'Run branches in parallel', iconKey: 'Boxes' },
    {
      icon: GitMerge,
      label: 'Result Aggregator',
      desc: 'Collect & merge parallel results',
      iconKey: 'GitMerge',
    },
  ],
  'Microsoft / Bot': [
    {
      icon: Building2,
      label: 'Teams Notification',
      desc: 'Post to Microsoft Teams channel',
      iconKey: 'Building2',
    },
    {
      icon: Mail,
      label: 'Microsoft Email',
      desc: 'Send via Outlook / Microsoft 365',
      iconKey: 'Mail',
    },
    {
      icon: BotMessageSquare,
      label: 'Bot Trigger',
      desc: 'Receive messages from a bot',
      iconKey: 'BotMessageSquare',
    },
  ],
};

const NODE_LABEL_TO_TYPE_MAP = {
  // Control Flow
  Router: 'router',
  'If / Else': 'if_else',
  'While Loop': 'while_loop',
  Join: 'join',
  Switch: 'switch',
  Break: 'break',
  Continue: 'continue',

  // Execution
  'Code Block': 'code',
  'Agent Call': 'agent',
  'Script Runner': 'script_runner',
  'Function Executor': 'function_executor',
  'CLI Task': 'cli_task',

  // Data
  Transform: 'transform',
  Filter: 'filter',
  Map: 'map',
  Aggregate: 'aggregate',
  Formatter: 'formatter',
  Parser: 'parser',

  // Integration
  'API Call': 'api_call',
  'Polling API': 'polling_api',
  Webhook: 'webhook',
  'Database Query': 'database_query',
  'GraphQL Request': 'graphql_request',

  // Trigger
  'Chat Trigger': 'chat_trigger',
  'Webhook Trigger': 'webhook_trigger',
  Cron: 'cron',
  Schedule: 'schedule',

  // Communication
  Notification: 'notification',
  Email: 'email',
  'Teams Notification': 'teams_notification',
  'Microsoft Email': 'microsoft_email',

  // Interactive
  'Human Approval': 'human_approval',
  'User Input': 'user_input',

  // Logic
  Guardrails: 'guardrails',
  Condition: 'condition',
  Validator: 'validator',
  'Rule Engine': 'rule_engine',

  // Utility
  Delay: 'delay',
  'Set State': 'set_state',
  Logger: 'logger',
  'Variable Setter': 'variable_setter',
  Timer: 'timer',
  Counter: 'counter',

  // Advanced Data
  'Similarity Search': 'similarity_search',
  'Web Scraper': 'web_scraper',
  'Website Crawler': 'website_crawler',
  'AI Extract': 'ai_extract',
  'Image Generation': 'image_generation',
  'AI Research': 'ai_research',
  'Data Enricher': 'data_enricher',

  // Conversational
  'Prompt Intent Router': 'prompt_intent_router',

  // File Handling
  'File Ingestion': 'file_ingestion',
  'Document Extractor': 'document_extractor',

  // Storage
  'Vector Upsert': 'vector_upsert',
  'Workspace Storage': 'workspace_storage',
  'Cache Storage': 'cache_storage',

  // Concurrency
  'Parallel Executor': 'parallel_executor',
  'Result Aggregator': 'result_aggregator',

  // Microsoft / Bot
  'Bot Trigger': 'bot_trigger',
};

export function AddNodePicker({ isOpen, onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const ref = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
      const resetPicker = setTimeout(() => {
        setQuery('');
        setSelectedCategory(null);
      }, 0);

      return () => clearTimeout(resetPicker);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Backspace' && query === '' && selectedCategory) {
        setSelectedCategory(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose, query, selectedCategory]);

  const q = query.toLowerCase();
  const allNodes = Object.values(PICKER_NODES_BY_CATEGORY).flat();
  const filtered = q
    ? allNodes.filter((t) => t.label.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q))
    : null;

  const pick = (tool) => {
    // Map the tool label to the actual node type that the builder understands
    const nodeType =
      NODE_LABEL_TO_TYPE_MAP[tool.label] || tool.label.toLowerCase().replace(/\s+/g, '_');

    // Call onAdd with the node type - the hook will handle creating the node
    onAdd(nodeType, null);
  };

  const openCategory = (categoryLabel) => {
    setSelectedCategory(categoryLabel);
    setQuery('');
  };

  const handleSearchAction = () => {
    if (query) {
      setQuery('');
      return;
    }

    if (selectedCategory) {
      setSelectedCategory(null);
      return;
    }

    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Close node picker"
        onClick={onClose}
      />
      <div
        ref={ref}
        className="relative bg-card rounded-[16px] flex flex-col overflow-hidden shadow-2xl"
        style={{
          width: 440,
          maxHeight: 500,
          animation: 'pickerIn 0.2s cubic-bezier(0.34,1.15,0.64,1)',
          border: '1px solid rgba(0,0,0,0.06)',
        }}
      >
        <style>{`@keyframes pickerIn{from{opacity:0;transform:scale(0.95) translateY(4px)}to{opacity:1;transform:scale(1) translateY(0)}}`}</style>
        <div className="px-3 pt-3 pb-2 flex-shrink-0">
          {selectedCategory ? (
            <div className="flex items-center gap-2 mb-2.5">
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="flex items-center justify-center size-7 rounded-[6px] text-muted-foreground hover:bg-muted transition-colors flex-shrink-0"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm font-semibold text-foreground">{selectedCategory}</span>
            </div>
          ) : null}
          <div className="flex items-center gap-2.5 border border-border rounded-[10px] px-3 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 transition-all">
            <Search size={15} className="text-muted-foreground flex-shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={selectedCategory ? `Search ${selectedCategory}...` : 'Search all nodes'}
              className="flex-1 text-sm text-foreground placeholder:text-muted-foreground outline-none bg-transparent"
            />
            <button type="button" onClick={handleSearchAction}>
              <X size={13} className="text-muted-foreground hover:text-muted-foreground" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {/* Show search results OR category content */}
          {filtered && (
            <>
              {filtered.length === 0 && (
                <div className="flex flex-col items-center gap-3 py-12">
                  <Search size={24} className="text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    No matches for &quot;{query}&quot;
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="rounded-[6px] border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    Clear search
                  </button>
                </div>
              )}
              {filtered.map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    type="button"
                    key={tool.label}
                    onClick={() => pick(tool)}
                    className="w-full flex items-center gap-3 px-2 py-2.5 rounded-[8px] hover:bg-background transition-colors text-left group"
                  >
                    <div
                      className="size-10 rounded-[10px] flex items-center justify-center flex-shrink-0"
                      style={{ background: tool.bg, border: '1px solid rgba(0,0,0,0.06)' }}
                    >
                      <Icon size={18} style={{ color: tool.iconColor }} />
                    </div>
                    <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                      <span className="text-sm font-medium text-foreground">{tool.label}</span>
                      <span className="text-xs text-muted-foreground line-clamp-1">
                        {tool.desc}
                      </span>
                    </div>
                    <ChevronRight
                      size={14}
                      className="text-muted-foreground group-hover:text-muted-foreground flex-shrink-0"
                    />
                  </button>
                );
              })}
            </>
          )}
          {!filtered && selectedCategory && (
            <>
              {/* Show nodes in selected category */}
              {(PICKER_NODES_BY_CATEGORY[selectedCategory] || []).map((node) => {
                const Icon = node.icon;
                return (
                  <button
                    type="button"
                    key={node.label}
                    onClick={() => pick(node)}
                    className="w-full flex items-center gap-3 px-2 py-2.5 rounded-[8px] hover:bg-background transition-colors text-left group"
                  >
                    <div
                      className="size-10 rounded-[10px] flex items-center justify-center flex-shrink-0"
                      style={{
                        background: PICKER_COLORS[node.iconKey] + '15',
                        border: '1px solid rgba(0,0,0,0.06)',
                      }}
                    >
                      <Icon size={18} style={{ color: PICKER_COLORS[node.iconKey] || '#64748b' }} />
                    </div>
                    <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                      <span className="text-sm font-medium text-foreground">{node.label}</span>
                      <span className="text-xs text-muted-foreground line-clamp-1">
                        {node.desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </>
          )}
          {!filtered && !selectedCategory && (
            <>
              {/* Show category list */}
              {PICKER_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                return (
                  <button
                    type="button"
                    key={cat.label}
                    onClick={() => openCategory(cat.label)}
                    className="w-full flex items-center gap-3 px-2 py-2.5 rounded-[10px] hover:bg-background transition-colors text-left group"
                  >
                    <div
                      className="size-11 rounded-[10px] flex items-center justify-center flex-shrink-0"
                      style={{ background: cat.bg, border: '1px solid rgba(0,0,0,0.06)' }}
                    >
                      <Icon size={20} style={{ color: cat.iconColor }} />
                    </div>
                    <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                      <span className="text-sm font-semibold text-foreground">{cat.label}</span>
                      <span className="text-xs text-muted-foreground line-clamp-1">{cat.desc}</span>
                    </div>
                    <ChevronRight
                      size={14}
                      className="text-muted-foreground group-hover:text-muted-foreground flex-shrink-0"
                    />
                  </button>
                );
              })}
              <div className="mt-2 mb-1.5 px-1">
                <span className="text-sm font-semibold text-muted-foreground tracking-wider uppercase">
                  Frequently Used
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PICKER_FREQUENT.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      type="button"
                      key={tool.label}
                      onClick={() => pick(tool)}
                      className="flex items-center gap-2.5 px-2.5 py-2.5 rounded-[10px] hover:bg-background border border-border hover:border-border transition-all text-left"
                    >
                      <div
                        className="size-9 rounded-[8px] flex items-center justify-center flex-shrink-0"
                        style={{ background: tool.bg, border: '1px solid rgba(0,0,0,0.06)' }}
                      >
                        <Icon size={16} style={{ color: tool.iconColor }} />
                      </div>
                      <div className="flex flex-col gap-0 min-w-0">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {tool.label}
                        </span>
                        <span className="text-xs text-muted-foreground truncate">{tool.desc}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

AddNodePicker.propTypes = {
  isOpen: PropTypes.bool,
  onAdd: PropTypes.func,
  onClose: PropTypes.func,
};
