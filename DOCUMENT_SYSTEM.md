# Generic Document System

## Overview

A fully generic document system that handles any document type (resumes, invoices, reports, letters, etc.) with a unified data structure, rendering pipeline, and action framework. This system replaces the old resume-specific code with a scalable, extensible architecture.

## Table of Contents

1. [Architecture](#architecture)
2. [Data Structure](#data-structure)
3. [Section Types](#section-types)
4. [Components](#components)
5. [Usage Examples](#usage-examples)
6. [Configuration](#configuration)
7. [Benefits](#benefits)
8. [Migration Guide](#migration-guide)

---

## Architecture

### Directory Structure

```
src/
├── services/
│   └── mockDocumentService.js           # Document processing service
├── templates/
│   ├── GenericDocumentTemplate.jsx      # Generic HTML template
│   └── pdf/
│       └── GenericDocumentPDF.jsx       # Generic PDF template
├── components/
│   ├── document/
│   │   └── PaginatedDocument.jsx        # Generic pagination component
│   └── file-upload-preview.jsx          # File upload with preview
├── utils/
│   ├── document-actions.js              # Generic action framework
│   ├── pdf-generator.js                 # Generic PDF utilities
│   └── generators/
│       └── document-pdf-generator.js    # Generic PDF generator
└── config/
    └── document-actions-config.js       # Action configuration
```

### Key Components

#### 1. Generic Action Framework (`document-actions.js`)
- **DocumentActionType**: Enum for action types (DOWNLOAD, PREVIEW, SHARE, PRINT)
- **DocumentFileType**: Enum for file types (PDF, DOCX, DOC, TXT)
- **DocumentActionHandler**: Base class for all action handlers
- **Specialized Handlers**: DownloadActionHandler, PreviewActionHandler, ShareActionHandler, PrintActionHandler
- **DocumentActionRegistry**: Central registry for managing actions
- **Helper Functions**:
  - `executeDocumentAction()` - Execute document actions
  - `extractActionMetadata()` - Extract metadata from adaptive card actions

#### 2. Generic PDF Generator (`pdf-generator.js`)
- **PdfGenerator**: Generic class for PDF generation
  - `generateBlob()` - Generate PDF as Blob
  - `generateDataUrl()` - Generate PDF as data URL
  - `download()` - Download PDF file
- **createPdfGeneratorFor()**: Factory function for creating specialized generators
- **generateFileName()**: Helper for filename generation with timestamps

#### 3. Templates
- **GenericDocumentTemplate**: HTML template for any document type
- **GenericDocumentPDF**: PDF template using @react-pdf/renderer

#### 4. Pagination
- **PaginatedDocument**: Generic pagination for any document template with dynamic height calculation and content splitting

---

## Data Structure

The system uses a unified, flexible data structure that works for any document type:

```javascript
{
  // Document metadata
  metadata: {
    type: 'resume',           // 'resume', 'invoice', 'report', 'letter', etc.
    title: 'Document Title',
    author: 'Author Name',
    createdDate: '2025-10-21',
    version: '1.0',
    template: 'professional',
  },

  // Header/branding (optional)
  header: {
    logo: 'https://example.com/logo.png',
    organizationName: 'Organization Name',
    tagline: 'Optional Tagline',
  },

  // Main content sections (flexible array)
  sections: [
    {
      id: 'unique-id',
      type: 'keyValue' | 'paragraph' | 'timeline' | 'tags' | 'list' | 'cards',
      title: 'Section Title',
      visible: true,
      data: {}, // Structure depends on type
    },
    // ... more sections
  ],

  // Footer information (optional)
  footer: {
    text: 'Footer text',
    contactInfo: 'Contact information',
  },
}
```

---

## Section Types

### 1. **keyValue** - Key-Value Pairs
For contact info, metadata, specifications, etc.

```javascript
{
  id: 'contact',
  type: 'keyValue',
  title: 'Contact Information',
  visible: true,
  data: {
    Name: 'John Doe',
    Email: 'john@example.com',
    Phone: '+1 234 567 8900',
    Location: 'New York, NY',
  },
}
```

### 2. **paragraph** - Text Content
For summaries, descriptions, objectives, etc.

```javascript
{
  id: 'summary',
  type: 'paragraph',
  title: 'Professional Summary',
  visible: true,
  data: 'Experienced software engineer with 10+ years of expertise in full-stack development...',
}
```

### 3. **timeline** - Chronological Data
For experience, education, project history, etc.

```javascript
{
  id: 'experience',
  type: 'timeline',
  title: 'Work Experience',
  visible: true,
  data: [
    {
      title: 'Senior Software Engineer',
      organization: 'Tech Corp',
      location: 'San Francisco, CA',
      startDate: 'Jan 2020',
      endDate: 'Present',
      description: 'Lead development of enterprise applications',
      highlights: [
        'Architected microservices platform serving 1M+ users',
        'Reduced deployment time by 60% through CI/CD optimization',
        'Mentored team of 5 junior engineers',
      ],
    },
  ],
}
```

### 4. **tags** - Tags/Labels
For skills, categories, keywords, etc.

```javascript
{
  id: 'skills',
  type: 'tags',
  title: 'Technical Skills',
  visible: true,
  data: ['JavaScript', 'React', 'Node.js', 'Python', 'AWS', 'Docker'],
}
```

### 5. **list** - Simple Lists
For certifications, references, items with metadata, etc.

```javascript
{
  id: 'certifications',
  type: 'list',
  title: 'Certifications',
  visible: true,
  data: [
    {
      name: 'AWS Certified Solutions Architect',
      issuer: 'Amazon Web Services',
      date: '2023',
    },
    {
      name: 'Certified Kubernetes Administrator',
      issuer: 'CNCF',
      date: '2022',
    },
  ],
}
```

### 6. **cards** - Card Layout
For projects, products, portfolio items, etc.

```javascript
{
  id: 'projects',
  type: 'cards',
  title: 'Featured Projects',
  visible: true,
  data: [
    {
      title: 'E-Commerce Platform',
      description: 'Built scalable microservices platform for online retail',
      tags: ['React', 'Node.js', 'MongoDB', 'AWS'],
      metadata: {
        status: 'Production',
        year: '2023',
        users: '50,000+',
      },
    },
  ],
}
```

---

## Components

### HTML Preview with PaginatedDocument

```javascript
import PaginatedDocument from '@/components/document/PaginatedDocument';
import GenericDocumentTemplate from '@/templates/GenericDocumentTemplate';

<PaginatedDocument
  Template={GenericDocumentTemplate}
  documentData={documentData}
  styleConfig={{
    documentWrapper: 'bg-gray-100 flex flex-col items-center py-5',
    page: 'w-[794px] bg-white shadow-lg p-[40px] mb-5 min-h-[1122px]',
    logoContainer: 'mb-4',
    logo: 'h-24 w-24',
    header: 'mb-1 pb-4 border-b border-gray-300',
    nameSection: 'mb-5',
    name: 'text-[32pt] font-bold text-[#05339C] mb-2',
    contactInfo: 'mt-1',
    contactItem: 'text-[11pt] text-gray-700 mb-0.5',
    content: 'py-2',
    section: 'mb-6',
    sectionTitle: 'text-xl font-semibold text-[#05339C] mt-4 mb-2',
    text: 'text-gray-700 mb-1',
    paragraph: 'text-gray-700 mb-2 text-justify',
    keyValueContainer: 'mb-2',
    timelineContainer: 'space-y-4',
    timelineItem: 'mb-4',
    timelineTitle: 'font-semibold text-gray-900 mb-1',
    timelineDescription: 'text-gray-700 mb-1',
    list: 'space-y-1 mt-1',
    listItem: 'ps-4 ml-4 list-disc text-gray-700',
    tagsContainer: 'flex flex-wrap gap-2 mt-2',
    tag: 'px-3 py-1 bg-gray-100 text-gray-700 rounded text-sm',
    cardsContainer: 'space-y-3',
    card: 'p-4 bg-gray-50 rounded',
    cardTitle: 'font-semibold text-gray-900 mb-1',
  }}
/>
```

### PDF Generation

```javascript
import { createPdfGeneratorFor } from '@/utils/pdf-generator';
import GenericDocumentPDF from '@/templates/pdf/GenericDocumentPDF';

// Create generator
const pdfGenerator = createPdfGeneratorFor(
  GenericDocumentPDF,
  { documentData: myDocumentData }
);

// Generate and download
await pdfGenerator.download('my-document.pdf');

// Or generate blob
const blob = await pdfGenerator.generateBlob();
```

---

## Usage Examples

### Example 1: Resume Document

```javascript
const resumeData = {
  metadata: {
    type: 'resume',
    title: 'John Doe - Software Engineer',
    author: 'John Doe',
    createdDate: '2025-10-21',
    version: '1.0',
    template: 'professional',
  },
  header: {
    logo: 'https://example.com/logo.png',
  },
  sections: [
    {
      id: 'personal',
      type: 'keyValue',
      title: 'John Doe',
      visible: true,
      data: {
        Email: 'john.doe@email.com',
        Phone: '+1 234 567 8900',
        Location: 'San Francisco, CA',
        LinkedIn: 'linkedin.com/in/johndoe',
      },
    },
    {
      id: 'summary',
      type: 'paragraph',
      title: 'Professional Summary',
      visible: true,
      data: 'Senior Software Engineer with 10+ years of experience...',
    },
    {
      id: 'experience',
      type: 'timeline',
      title: 'Work Experience',
      visible: true,
      data: [
        {
          title: 'Senior Software Engineer',
          organization: 'Tech Corp',
          startDate: 'Jan 2020',
          endDate: 'Present',
          highlights: [
            'Led development of microservices platform',
            'Improved performance by 40%',
          ],
        },
      ],
    },
    {
      id: 'skills',
      type: 'tags',
      title: 'Skills',
      visible: true,
      data: ['JavaScript', 'React', 'Node.js', 'AWS'],
    },
  ],
  footer: {
    text: 'Page {pageNumber}',
  },
};
```

### Example 2: Invoice Document

```javascript
const invoiceData = {
  metadata: {
    type: 'invoice',
    title: 'Invoice #INV-2024-001',
    author: 'ABC Company',
    createdDate: '2025-10-21',
    version: '1.0',
  },
  header: {
    logo: 'https://example.com/company-logo.png',
    organizationName: 'ABC Company',
    tagline: 'Professional Services',
  },
  sections: [
    {
      id: 'invoice-details',
      type: 'keyValue',
      title: 'Invoice Details',
      visible: true,
      data: {
        'Invoice Number': 'INV-2024-001',
        'Invoice Date': 'October 21, 2025',
        'Due Date': 'November 21, 2025',
        'Payment Terms': 'Net 30',
      },
    },
    {
      id: 'bill-to',
      type: 'keyValue',
      title: 'Bill To',
      visible: true,
      data: {
        Company: 'Client Corp',
        Address: '123 Main St',
        City: 'New York, NY 10001',
        Email: 'billing@clientcorp.com',
      },
    },
    {
      id: 'items',
      type: 'list',
      title: 'Items',
      visible: true,
      data: [
        {
          name: 'Consulting Services',
          description: '40 hours @ $150/hr',
          amount: '$6,000.00',
        },
        {
          name: 'Development Services',
          description: '80 hours @ $120/hr',
          amount: '$9,600.00',
        },
      ],
    },
    {
      id: 'totals',
      type: 'keyValue',
      title: 'Total',
      visible: true,
      data: {
        Subtotal: '$15,600.00',
        Tax: '$1,248.00',
        Total: '$16,848.00',
      },
    },
  ],
  footer: {
    text: 'Thank you for your business!',
    contactInfo: 'contact@abccompany.com | +1 234 567 8900',
  },
};
```

### Example 3: Quarterly Report

```javascript
const reportData = {
  metadata: {
    type: 'report',
    title: 'Q3 2025 Business Review',
    author: 'Executive Team',
    createdDate: '2025-10-21',
    version: '1.0',
  },
  header: {
    logo: 'https://example.com/company-logo.png',
    organizationName: 'Tech Innovations Inc.',
    tagline: 'Q3 2025 Performance Report',
  },
  sections: [
    {
      id: 'executive-summary',
      type: 'paragraph',
      title: 'Executive Summary',
      visible: true,
      data: 'Q3 2025 demonstrated strong performance across all key metrics...',
    },
    {
      id: 'key-metrics',
      type: 'keyValue',
      title: 'Key Performance Metrics',
      visible: true,
      data: {
        Revenue: '$12.5M (+25% YoY)',
        'New Customers': '2,450 (+18% YoY)',
        'Customer Retention': '94%',
        'Net Promoter Score': '72',
      },
    },
    {
      id: 'highlights',
      type: 'timeline',
      title: 'Q3 Highlights',
      visible: true,
      data: [
        {
          title: 'Product Launch',
          organization: 'Product Team',
          startDate: 'July 2025',
          description: 'Successfully launched new enterprise feature set',
          highlights: [
            'Acquired 500+ enterprise customers',
            'Achieved 95% satisfaction rating',
            'Generated $2M in additional revenue',
          ],
        },
      ],
    },
    {
      id: 'focus-areas',
      type: 'tags',
      title: 'Strategic Focus Areas',
      visible: true,
      data: [
        'Product Innovation',
        'Customer Experience',
        'Market Expansion',
        'Operational Efficiency',
      ],
    },
  ],
  footer: {
    text: 'Confidential - For Internal Use Only',
    contactInfo: 'analytics@company.com',
  },
};
```

---

## Configuration

### Document Actions Config

```javascript
// src/config/document-actions-config.js
import { DocumentActionRegistry } from '@/utils/document-actions';
import documentPdfGenerator from '@/utils/generators/document-pdf-generator';

export function createDocumentRegistry({ onPreview, setIsDownloading, dispatch }) {
  const registry = new DocumentActionRegistry();

  // Register download handler
  registry.register('download', async (metadata) => {
    setIsDownloading(true);
    try {
      await documentPdfGenerator.download(metadata.data, {
        fileName: metadata.fileName,
      });
    } finally {
      setIsDownloading(false);
    }
  });

  // Register preview handler
  registry.register('preview', (metadata) => {
    onPreview(metadata);
  });

  // Register PDF generators by document type
  registry.registerPdfGenerator(
    DocumentFileType.PDF,
    documentPdfGenerator.generateBlob
  );

  return registry;
}
```

### Using the Registry

```javascript
import { createDocumentRegistry } from '@/config/document-actions-config';
import { 
  handleAdaptiveCardAction as executeDocumentAction, 
  extractActionMetadata 
} from '@/utils/document-actions';

// Create registry with callbacks
const documentRegistry = useMemo(
  () => createDocumentRegistry({
    onPreview: (actionData) => {
      setPreviewData(actionData.data);
      if (!isExpanded) onToggleExpand?.();
    },
    setIsDownloading: setIsDownloadingPDF,
    dispatch,
  }),
  [isExpanded, onToggleExpand, dispatch]
);

// Handle adaptive card action
const handleAdaptiveCardAction = useCallback(
  async (actionData) => {
    const normalized = extractActionMetadata(actionData);
    await executeDocumentAction(normalized, documentRegistry);
  },
  [documentRegistry]
);
```

---

## Benefits

### Comparison: Before vs After

#### Before (Resume-Specific System)
- ❌ Hardcoded resume structure
- ❌ Separate components needed for each document type
- ❌ Difficult to add new fields or sections
- ❌ Inconsistent rendering between preview and PDF
- ❌ Tightly coupled code
- ❌ Limited scalability

#### After (Generic Document System)
- ✅ Single unified data structure for all documents
- ✅ One set of components handles everything
- ✅ Easy to add new section types
- ✅ Guaranteed consistency across preview and PDF
- ✅ Loosely coupled, modular architecture
- ✅ Fully scalable and maintainable
- ✅ Type-safe with clear contracts
- ✅ Extensible through base classes and registries

### Key Advantages

1. **Scalability**: Easy to add new document types without code changes
2. **Maintainability**: Single source of truth for rendering logic
3. **Consistency**: Same data structure for preview and PDF
4. **Flexibility**: Dynamic section types support any content
5. **Reusability**: Components work across all document types
6. **Extensibility**: Registry pattern allows easy feature additions
7. **Type Safety**: Clear data contracts and validation

---

## Migration Guide

### Updated Imports

#### Before (Old)
```javascript
import ResumeUploadCard from '@/components/resume/resume-upload-card';
import resumeService from '@/services/resumeService';
```

#### After (New)
```javascript
import mockDocumentService from '@/services/mockDocumentService';
import PaginatedDocument from '@/components/document/PaginatedDocument';
import GenericDocumentTemplate from '@/templates/GenericDocumentTemplate';
```

### Migration Checklist

- [x] Create generic action framework (`document-actions.js`)
- [x] Create generic PDF generator (`pdf-generator.js`)
- [x] Create generic templates (HTML and PDF)
- [x] Create pagination component (`PaginatedDocument.jsx`)
- [x] Create document PDF generator
- [x] Update configuration system
- [x] Rename `resumeService.js` to `mockDocumentService.js`
- [x] Remove `ResumeUploadCard` component
- [x] Remove resume-specific logic from `agent-chat-sidebar.jsx`
- [x] Make file upload generic for all agents
- [x] Remove resume-specific variables and naming
- [x] Update all function names to be generic
- [ ] Test complete flow: upload → preview → download
- [ ] Add unit tests for framework
- [ ] Add more section types (table, image, nested)
- [ ] Support for template variations

### Testing Steps

1. **Upload Document**
   - Upload a document file to any agent
   - Verify adaptive card appears with action buttons

2. **Preview Document**
   - Click Preview button
   - Verify preview panel opens with paginated document
   - Check all section types render correctly
   - Test close button functionality

3. **Download Document**
   - Click Download button
   - Verify PDF downloads successfully
   - Open PDF and verify formatting matches preview

4. **Test Different Document Types**
   - Upload resume, invoice, report
   - Verify each renders correctly
   - Check pagination works for long documents

---

## Future Enhancements

### Planned Features

1. **Additional Section Types**
   - Table sections for tabular data
   - Image sections for photos/diagrams
   - Nested sections for hierarchical data
   - Chart sections for data visualization

2. **Template System**
   - Multiple template styles (professional, modern, minimal)
   - Custom color themes
   - Font customization
   - Layout variations

3. **Export Formats**
   - DOCX export
   - HTML export
   - Markdown export
   - Plain text export

4. **Advanced Features**
   - Document versioning
   - Collaborative editing
   - Digital signatures
   - Approval workflows
   - Template library
   - Cloud storage integration (Google Drive, Dropbox)
   - Analytics (views, downloads, shares)

5. **Performance Optimizations**
   - Lazy loading for large documents
   - Virtual scrolling for pagination
   - Caching strategies
   - Progressive rendering

---

## API Reference

### Document Data Structure

```typescript
interface DocumentData {
  metadata: {
    type: string;
    title: string;
    author: string;
    createdDate: string;
    version: string;
    template?: string;
  };
  header?: {
    logo?: string;
    organizationName?: string;
    tagline?: string;
  };
  sections: Section[];
  footer?: {
    text?: string;
    contactInfo?: string;
  };
}

interface Section {
  id: string;
  type: 'keyValue' | 'paragraph' | 'timeline' | 'tags' | 'list' | 'cards';
  title: string;
  visible: boolean;
  data: any; // Type depends on section type
}
```

### Component Props

```typescript
// PaginatedDocument
interface PaginatedDocumentProps {
  Template: React.ComponentType<any>;
  documentData: DocumentData;
  styleConfig: StyleConfig;
}

// GenericDocumentTemplate
interface GenericDocumentTemplateProps {
  documentData: DocumentData;
  styleConfig: StyleConfig;
}
```

---

## Contributing

When adding new section types:

1. Define the data structure
2. Add rendering logic in `GenericDocumentTemplate.jsx`
3. Add PDF rendering in `GenericDocumentPDF.jsx`
4. Add example to documentation
5. Write tests
6. Update type definitions

---

## Support

For issues or questions:
- Check the examples in this document
- Review the implementation files
- Test with provided sample data

---

**Last Updated**: October 21, 2025  
**Version**: 2.0  
**Status**: ✅ Production Ready
