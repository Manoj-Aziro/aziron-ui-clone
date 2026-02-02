import type { ComponentType } from 'react';
import {
  ComputerIcon,
  ConnectorsIcon,
  KeyIcon,
  ResourcesIcon,
  StorageIcon,
  TemplatesIcon,
  TextFileIcon,
  UsageIcon,
  WorkflowIcon,
} from '@/components/icons/sidebar-icons';
import professionalTemplate from './templates/resume/preview/professionalTemplate';
import professionalDlTemplate from './templates/resume/download/pdf/professionalDlTemplate';
import professionalDlDocxTemplate from './templates/resume/download/docx/professionalDlTemplate';

export const APP_NAME = 'Aziron';
export const APP_DESCRIPTION =
  'Automate complex tasks by connecting agents, APIs, and services in one place. Build powerful workflows with drag-and-drop simplicity and AI-driven intelligence.';

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/api/v1/auth/login',
  },
  AGENTS: {
    CREATE: '/api/v1/agents',
    GET_ALL: '/api/v1/agents',
    GET_ONE: (agentId: string) => `/api/v1/agents/${agentId}`,
    UPDATE: (agentId: string) => `/api/v1/agents/${agentId}`,
  },
  FLOWS: {
    GET: '/api/v1/flows',
  },
  CHAT: {
    POST_MESSAGE: (agentId: string) => `/api/v1/agents/${agentId}/message`,
  },
  DISCOVERY: {
    MODELS: '/api/v1/search/discovery/models',
    TOOLS: '/api/v1/search/discovery/tools',
  },
  DATABASES: {
    VECTOR: '/api/v1/vectordb',
  },
  SEARCH: {
    MESSAGE: '/api/v1/search',
  },
  CONVERSATIONS: {
    LIST: '/api/v1/conversations',
    GET_ONE: (conversationId: string) => `/api/v1/conversations/${conversationId}`,
  },
} as const;

interface SidebarItem {
  label: string;
  icon: ComponentType<React.SVGProps<SVGSVGElement>>;
  isActive: boolean;
  to: string;
  description?: string;
}

interface SidebarGroup {
  GROUP_LABEL: string;
  ITEMS: SidebarItem[];
}

export const SIDEBAR_ITEMS: Record<string, SidebarGroup> = {
  BUILD: {
    GROUP_LABEL: 'BUILD',
    ITEMS: [
      {
        label: 'Flows',
        icon: WorkflowIcon,
        isActive: false,
        to: 'flows',
        description: 'Create and manage your flows, run history and run issues',
      },
      {
        label: 'Agents',
        icon: ComputerIcon,
        isActive: false,
        to: '/dashboard',
        description: 'Create and oversee your team of virtual professionals.',
      },
    ],
  },
  PLATFORM: {
    GROUP_LABEL: 'PLATFORM',
    ITEMS: [
      {
        label: 'Storage',
        icon: StorageIcon,
        isActive: false,
        to: 'storage',
      },
      {
        label: 'Logs',
        icon: TextFileIcon,
        isActive: false,
        to: 'logs',
      },
      {
        label: 'Environmental Variables',
        icon: KeyIcon,
        isActive: false,
        to: 'environmental-variables',
      },
      {
        label: 'Connectors',
        icon: ConnectorsIcon,
        isActive: false,
        to: 'connectors',
      },
      {
        label: 'Templates',
        icon: TemplatesIcon,
        isActive: false,
        to: 'templates',
      },
    ],
  },
  MANAGE: {
    GROUP_LABEL: 'MANAGE',
    ITEMS: [
      {
        label: 'Usage',
        icon: UsageIcon,
        isActive: false,
        to: 'usage',
      },
      {
        label: 'Resources',
        icon: ResourcesIcon,
        isActive: false,
        to: 'resources',
      },
    ],
  },
};

interface FlowData {
  id: number;
  title: string;
  description: string;
  date: string;
  icons: string[];
}

export const FLOWS_DATA: FlowData[] = [
  {
    id: 1,
    title: 'Intelligent Log Analysis & Incident Response',
    description:
      'AI-powered log analysis with automated incident response — detect, prioritize, and resolve issues faster.',
    date: 'Aug 12, 2025',
    icons: ['settings', 'play', 'logs'],
  },
  {
    id: 2,
    title: 'Enterprise Search & Knowledge Base',
    description:
      'Unified AI-powered search and knowledge base — instantly find answers, documents, and insights across your enterprise.',
    date: 'Aug 12, 2025',
    icons: ['settings', 'play', 'logs'],
  },
  {
    id: 3,
    title: 'Ceph Infrastructure Automation Flow',
    description:
      'Chef automates infrastructure management by defining configurations as code, ensuring consistency, scalability, and faster deployments.',
    date: 'Aug 12, 2025',
    icons: ['settings', 'play', 'logs'],
  },
  {
    id: 4,
    title: 'Chef & Kubernetes infrastructure deployment',
    description:
      'Chef automates infrastructure provisioning and configuration, while Kubernetes orchestrates and scales containerized applications across clusters.',
    date: 'Aug 12, 2025',
    icons: ['settings', 'play', 'logs'],
  },
];

export const PAGE_HEIGHT = 842; // px for reduced A4 display (~75% of full size)
export const PAGE_WIDTH = 595; // px for reduced A4 display (~75% of full size)

export const DOCUMENT_STYLE = {
  headerBorder: 'D1D5DB',
  titleColor: '05339C',
} as const;

export const PAGE_PADDING = 160; // header + footer space

interface TemplateMetadata {
  name: string;
  description: string;
  category: string;
  supportedFormats: string[];
}

interface TemplateVariant {
  preview: ComponentType<unknown>;
  download: {
    pdf: ComponentType<unknown>;
    docx: (data: unknown) => Promise<Blob>;
  };
  metadata: TemplateMetadata;
}

/**
 * Template Component Registry
 * Centralized registry for all document templates with support for preview and download variants
 */
export const TEMPLATE_REGISTRY: Record<string, Record<string, TemplateVariant>> = {
  resume: {
    professional: {
      preview: professionalTemplate,
      download: {
        pdf: professionalDlTemplate,
        docx: professionalDlDocxTemplate,
      },
      metadata: {
        name: 'Professional Resume',
        description: 'Professional Resume template with clean layout',
        category: 'resume',
        supportedFormats: ['pdf', 'docx'],
      },
    },
  },
};

export const MAX_FILE_SIZE_MB = 5;

// Allowed file types for upload (MIME types)
export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

// Allowed file extensions for upload (for input accept attribute)
export const ALLOWED_FILE_EXTENSIONS = '.pdf,.txt,.csv,.xls,.xlsx,.doc,.docx';

/**
 * Document file types enumeration
 */
export const DOCUMENT_FILE_TYPES = {
  PDF: 'pdf',
  DOCX: 'docx',
  DOC: 'doc',
  TXT: 'txt',
  HTML: 'html',
  JSON: 'json',
  XML: 'xml',
  CSV: 'csv',
} as const;

// MIME type mapping to file extensions
export const MIME_TYPES_MAP: Record<string, string> = {
  'application/pdf': DOCUMENT_FILE_TYPES.PDF,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    DOCUMENT_FILE_TYPES.DOCX,
  'application/msword': DOCUMENT_FILE_TYPES.DOC,
  'text/plain': DOCUMENT_FILE_TYPES.TXT,
  'text/html': DOCUMENT_FILE_TYPES.HTML,
  'application/json': DOCUMENT_FILE_TYPES.JSON,
  'application/xml': DOCUMENT_FILE_TYPES.XML,
  'text/xml': DOCUMENT_FILE_TYPES.XML,
  'text/csv': DOCUMENT_FILE_TYPES.CSV,
} as const;

export const DEV_ENV = import.meta.env.DEV;

/**
 * Document action types enumeration
 */
export const DOCUMENT_ACTION_TYPES = {
  DOWNLOAD: 'download',
  PREVIEW: 'preview',
  SHARE: 'share',
  PRINT: 'print',
  EDIT: 'edit',
  DELETE: 'delete',
} as const;

export const MB = 1 * 1024 * 1024;

// Type exports for external use
export type { SidebarItem, SidebarGroup, FlowData, TemplateMetadata, TemplateVariant };
