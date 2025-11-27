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
import GenericDocumentTemplate from './templates/GenericDocumentTemplate';
import CVTemplate from './templates/downloads/CVTemplate';

export const APP_NAME = 'Aziron';
export const APP_DESCRIPTION =
  'Automate complex tasks by connecting agents, APIs, and services in one place. Build powerful workflows with drag-and-drop simplicity and AI-driven intelligence.';

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/api/v1/auth/login',
  },
  AGENTS: {
    GET: '/api/v1/agents',
    CREATE: '/api/v1/agents',
  },
  FLOWS: {
    GET: '/api/v1/flows',
  },
  CHAT: {
    POST_MESSAGE: (agentId) => `/api/v1/agents/${agentId}/message`,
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
};

export const SIDEBAR_ITEMS = {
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

export const FLOWS_DATA = [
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
};

export const PAGE_PADDING = 160; // header + footer space

/**
 * Template Component Registry
 * Centralized registry for all document templates with support for preview and download variants
 *
 * Structure:
 * {
 *   [documentType]: {
 *     [templateId]: {
 *       preview: Component,  // HTML-based component for in-app preview (React component)
 *       download: Component, // PDF-optimized component for downloads (@react-pdf/renderer component)
 *       metadata: {
 *         name: string,
 *         description: string,
 *         category: string
 *       }
 *     }
 *   }
 * }
 *
 * Usage:
 * - Backend sends: { documentType: 'cv', templateId: 'standard' }
 * - Preview: TEMPLATE_REGISTRY['cv']['standard'].preview
 * - Download: TEMPLATE_REGISTRY['cv']['standard'].download
 */
export const TEMPLATE_REGISTRY = {
  cv: {
    standard: {
      preview: GenericDocumentTemplate,
      download: CVTemplate,
      metadata: {
        name: 'Standard CV',
        description: 'Professional CV template with clean layout',
        category: 'resume',
      },
    },
    // Future CV templates can be added here:
    // modern: {
    //   preview: ModernCVPreview,
    //   download: ModernCVDownload,
    //   metadata: { ... }
    // },
  },
  // Future document types can be added here:
  // invoice: {
  //   standard: {
  //     preview: InvoicePreview,
  //     download: InvoiceDownload,
  //     metadata: { ... }
  //   }
  // },
  // report: {
  //   technical: {
  //     preview: TechnicalReportPreview,
  //     download: TechnicalReportDownload,
  //     metadata: { ... }
  //   }
  // }
};

/**
 * Helper function to get template component
 * @param {string} documentType - Type of document (e.g., 'cv', 'invoice')
 * @param {string} templateId - Template identifier (e.g., 'standard', 'modern')
 * @param {string} variant - 'preview' or 'download'
 * @returns {Component|null} Template component or null if not found
 */
export function getTemplateComponent(documentType, templateId = 'standard', variant = 'preview') {
  try {
    return TEMPLATE_REGISTRY[documentType]?.[templateId]?.[variant] || null;
  } catch (error) {
    console.error(`Template not found: ${documentType}.${templateId}.${variant}`, error);
    return null;
  }
}

/**
 * Helper function to get template metadata
 * @param {string} documentType - Type of document
 * @param {string} templateId - Template identifier
 * @returns {Object|null} Template metadata or null if not found
 */
export function getTemplateMetadata(documentType, templateId = 'standard') {
  return TEMPLATE_REGISTRY[documentType]?.[templateId]?.metadata || null;
}

/**
 * Get all available templates for a document type
 * @param {string} documentType - Type of document
 * @returns {Array} Array of template info objects
 */
export function getAvailableTemplates(documentType) {
  const templates = TEMPLATE_REGISTRY[documentType];
  if (!templates) return [];

  return Object.entries(templates).map(([templateId, config]) => ({
    id: templateId,
    ...config.metadata,
  }));
}

// Legacy registry for backward compatibility - will be deprecated
export const TEMPLATE_COMPONENTS_REGISTRY = {
  GenericDocumentTemplate: GenericDocumentTemplate,
  CVTemplate: CVTemplate,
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
];

// Allowed file extensions for upload (for input accept attribute)
export const ALLOWED_FILE_EXTENSIONS = '.pdf,.txt,.csv,.xls,.xlsx,.doc,.docx';
