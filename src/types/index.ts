// ============================================================================
// Auth Types
// ============================================================================

export interface User {
  id: string;
  username: string;
  email: string;
  role?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  expiresAt: string | null;
  loading: boolean;
  status: 'idle' | 'loading' | 'success' | 'failure';
  error: string | null;
}

// ============================================================================
// Agent Types
// ============================================================================

export interface QuickPrompt {
  id: string;
  label: string;
  prompt: string;
}

export interface AgentConfig {
  temperature?: number;
  system_prompt?: string;
  mcp_tools_enabled?: boolean;
  tool_categories?: string[];
  allowed_tools?: string[];
  quick_prompts?: QuickPrompt[];
  max_tokens?: number;
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  provider: string;
  model: string;
  config: AgentConfig;
  created_at: string;
  updated_at: string;
  status: 'active' | 'inactive';
  visibility: 'private' | 'public';
  vectordb_collections?: string[];
  max_iterations: number;
  timeout: number;
  retry_count: number;
  isFlow?: boolean;
  user_id?: string;
}

// ============================================================================
// Chat Types
// ============================================================================

export interface FileAttachment {
  name: string;
  type: string;
  size: number;
  data: string; // Base64 encoded
  url?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'agent' | 'assistant';
  data: string;
  model?: string;
  error: boolean;
  fileAttachments?: FileAttachment[];
  metadata?: {
    provider?: string;
    model?: string;
    requestId?: string;
    toolExecutions?: ToolExecution[];
    vectorSearchResults?: VectorSearchResult[];
    adaptiveCard?: unknown;
    [key: string]: unknown;
  };
  created_at?: string;
}

export interface ToolExecution {
  tool: string;
  input: Record<string, unknown>;
  output: string;
  status: 'success' | 'error';
  timestamp: string;
}

export interface VectorSearchResult {
  content: string;
  score: number;
  metadata?: Record<string, unknown>;
}

export interface ChatState {
  messages: ChatMessage[];
  currentQuery: string;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
  conversationId: string | null;
}

export interface AgentChatsState {
  [agentId: string]: ChatState;
}

// ============================================================================
// Dashboard Chat Types
// ============================================================================

export interface DashboardMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  metadata?: {
    model?: string;
    provider?: string;
    toolCategory?: string;
    allowedTools?: string[];
    [key: string]: unknown;
  };
}

export interface Conversation {
  id: string;
  createdAt: string;
  updatedAt: string;
  messages: DashboardMessage[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}

export interface DashboardChatState {
  conversations: Record<string, Conversation>;
  conversationOrder: string[];
  activeConversationId: string | null;
  hydrated: boolean;
}

// ============================================================================
// Document Viewer Types
// ============================================================================

export interface DocumentFile {
  name: string;
  type: string;
  data: string; // Base64
  size: number;
}

export interface DocumentViewerState {
  isOpen: boolean;
  originalFile: DocumentFile | null;
  convertedData: unknown | null;
  zoom: number;
  currentPage: number;
}

// ============================================================================
// Model, Tool, Database Types
// ============================================================================

export interface Model {
  id: string;
  name: string;
  provider: string;
  description?: string;
  contextWindow?: number;
  maxTokens?: number;
  supportedFeatures?: string[];
}

export interface ModelSection {
  provider: string;
  models: Model[];
}

export interface Tool {
  id: string;
  name: string;
  description: string;
  category: string;
  parameters?: Record<string, unknown>;
  required?: string[];
}

export interface ToolCategory {
  category: string;
  tools: Tool[];
}

export interface VectorDatabase {
  id: string;
  name: string;
  description?: string;
  type: string;
  collections?: VectorCollection[];
}

export interface VectorCollection {
  id: string;
  name: string;
  dimension?: number;
  count?: number;
  metadata?: Record<string, unknown>;
}

// ============================================================================
// Flow Types
// ============================================================================

export interface Flow {
  id: string;
  name: string;
  description: string;
  agents: string[]; // Agent IDs
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  status: 'active' | 'inactive';
}

export interface FlowNotification {
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
  agentName?: string;
  timestamp: string;
}

// ============================================================================
// API Response Types
// ============================================================================

export interface ApiResponse<T> {
  data: T;
  message?: string;
  status?: string;
}

export interface ApiError {
  message: string;
  code?: string;
  details?: unknown;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

// ============================================================================
// Redux Store Types
// ============================================================================

export interface RootState {
  auth: AuthState;
  chat: AgentChatsState;
  dashboardChat: DashboardChatState;
  documentViewer: DocumentViewerState;
  counter: CounterState;
}

export interface CounterState {
  value: number;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
}

// ============================================================================
// Template Types
// ============================================================================

export interface Template {
  id: string;
  name: string;
  description: string;
  type: 'resume' | 'document' | 'other';
  content: string;
  created_at: string;
  updated_at: string;
}

export interface ResumeData {
  personalInfo: {
    name: string;
    email: string;
    phone: string;
    location?: string;
    linkedin?: string;
    github?: string;
    website?: string;
  };
  summary?: string;
  experience: ExperienceItem[];
  education: EducationItem[];
  skills: string[];
  projects?: ProjectItem[];
  certifications?: CertificationItem[];
}

export interface ExperienceItem {
  company: string;
  position: string;
  location?: string;
  startDate: string;
  endDate: string | 'Present';
  description: string[];
}

export interface EducationItem {
  institution: string;
  degree: string;
  field?: string;
  location?: string;
  startDate: string;
  endDate: string | 'Present';
  gpa?: string;
  honors?: string[];
}

export interface ProjectItem {
  name: string;
  description: string;
  technologies: string[];
  link?: string;
  date?: string;
}

export interface CertificationItem {
  name: string;
  issuer: string;
  date: string;
  expiryDate?: string;
  credentialId?: string;
}

// ============================================================================
// Environmental Variables Types
// ============================================================================

export interface EnvironmentVariable {
  id: string;
  key: string;
  value: string;
  description?: string;
  encrypted: boolean;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// Knowledge Hub Types
// ============================================================================

export interface KnowledgeResource {
  id: string;
  title: string;
  description: string;
  type: 'document' | 'link' | 'video' | 'other';
  url?: string;
  content?: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

// ============================================================================
// Usage/Analytics Types
// ============================================================================

export interface UsageMetrics {
  totalTokens: number;
  totalRequests: number;
  totalCost: number;
  periodStart: string;
  periodEnd: string;
  breakdown: {
    provider: string;
    model: string;
    tokens: number;
    requests: number;
    cost: number;
  }[];
}

// ============================================================================
// Form Types
// ============================================================================

export interface FormField {
  name: string;
  label: string;
  type: 'text' | 'email' | 'password' | 'number' | 'select' | 'textarea' | 'checkbox';
  placeholder?: string;
  required?: boolean;
  options?: { label: string; value: string }[];
  validation?: Record<string, unknown>;
}

// ============================================================================
// UI State Types
// ============================================================================

export interface SidebarState {
  isOpen: boolean;
  activeSection?: string;
}

export interface ThemeState {
  mode: 'light' | 'dark' | 'system';
}

// ============================================================================
// Utility Types
// ============================================================================

export type AsyncStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

export type Nullable<T> = T | null;

export type Optional<T> = T | undefined;

export type ID = string;

export type Timestamp = string; // ISO 8601 format

// ============================================================================
// Streaming Types
// ============================================================================

export interface StreamEvent {
  type: 'start' | 'chunk' | 'tool_execution' | 'vector_search' | 'error' | 'end';
  data: unknown;
  timestamp: string;
}

export interface StreamChunk {
  content: string;
  messageId?: string;
}

// ============================================================================
// Connector Types
// ============================================================================

export interface Connector {
  id: string;
  name: string;
  type: string;
  description?: string;
  config: Record<string, unknown>;
  status: 'connected' | 'disconnected' | 'error';
  created_at: string;
  updated_at: string;
}

// ============================================================================
// Storage Types
// ============================================================================

export interface StorageItem {
  id: string;
  name: string;
  type: 'file' | 'folder';
  size?: number;
  path: string;
  created_at: string;
  updated_at: string;
  mimeType?: string;
}

// ============================================================================
// Log Types
// ============================================================================

export interface LogEntry {
  id: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  timestamp: string;
  source?: string;
  metadata?: Record<string, unknown>;
}
