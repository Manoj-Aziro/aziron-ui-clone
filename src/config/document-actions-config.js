/**
 * Document Action Configuration
 * Example configuration for setting up the document action registry
 * This file demonstrates how to configure the generic document action system
 */

import { createDocumentActionRegistry, DocumentFileType } from '@/utils/document-actions';
import documentPdfGenerator from '@/utils/generators/document-pdf-generator';
import GenericDocumentTemplate from '@/templates/GenericDocumentTemplate';

// Template Component Registry - maps string identifiers to actual template components
const TEMPLATE_COMPONENTS = {
  GenericDocumentTemplate: GenericDocumentTemplate,
  // Add more templates here as needed
  // InvoiceTemplate: InvoiceTemplate,
  // ReportTemplate: ReportTemplate,
};

/**
 * Create and configure the document action registry
 * @param {Object} context - Application context (e.g., callbacks, state setters)
 * @returns {DocumentActionRegistry}
 */
export function createDocumentRegistry(context = {}) {
  const { onPreview, onShare, onPrint, setIsDownloading, dispatch } = context;

  // Configuration for different action handlers
  const config = {
    // Download action configuration
    download: {
      generators: {
        // Register PDF generator for resumes
        [DocumentFileType.PDF]: async (data, options = {}) => {
          try {
            if (setIsDownloading) setIsDownloading(true);

            // Validate data
            if (!data) {
              throw new Error('Document data is required');
            }

            // Resolve template component from type identifier
            const componentType = options.pdfComponentType || 'GenericDocumentTemplate';
            const TemplateComponent = TEMPLATE_COMPONENTS[componentType];

            if (!TemplateComponent) {
              throw new Error(`Unknown template component type: ${componentType}`);
            }

            // Use the document PDF generator (now uses HTML-to-PDF conversion)
            const blob = await documentPdfGenerator.generateBlob(data, TemplateComponent);
            return blob;
          } catch (error) {
            throw new Error(`PDF generation failed: ${error.message}`);
          } finally {
            if (setIsDownloading) setIsDownloading(false);
          }
        },

        // Can add more generators for other file types
        // [DocumentFileType.DOCX]: async (data, options) => { ... },
        // [DocumentFileType.TXT]: async (data, options) => { ... },
      },
    },

    // Preview action configuration
    preview: {
      onPreview: (actionData) => {
        if (onPreview) {
          return onPreview(actionData);
        }
        throw new Error('Preview handler not configured');
      },
    },

    // Share action configuration
    share: {
      generators: {
        [DocumentFileType.PDF]: async (data, options = {}) => {
          const componentType = options.pdfComponentType || 'GenericDocumentTemplate';
          const TemplateComponent = TEMPLATE_COMPONENTS[componentType];

          if (!TemplateComponent) {
            throw new Error(`Unknown template component type: ${componentType}`);
          }

          return await documentPdfGenerator.generateBlob(data, TemplateComponent);
        },
      },
      onShare: (actionData) => {
        if (onShare) {
          return onShare(actionData);
        }
        // Fallback: will try Web Share API
      },
    },

    // Print action configuration
    print: {
      onPrint: (actionData) => {
        if (onPrint) {
          return onPrint(actionData);
        }
        // Fallback: uses window.print()
      },
    },
  };

  return createDocumentActionRegistry(config);
}

/**
 * Example: How to use the registry in a component
 *
 * ```javascript
 * import { createDocumentRegistry } from '@/config/document-actions-config';
 * import { handleAdaptiveCardAction, extractActionMetadata } from '@/utils/document-actions';
 *
 * function MyComponent() {
 *   const [isDownloading, setIsDownloading] = useState(false);
 *   const [previewData, setPreviewData] = useState(null);
 *
 *   // Create registry with context
 *   const registry = useMemo(() => createDocumentRegistry({
 *     onPreview: (actionData) => {
 *       setPreviewData(actionData.data);
 *     },
 *     setIsDownloading,
 *   }), []);
 *
 *   // Handle adaptive card actions
 *   const handleAction = async (actionData) => {
 *     try {
 *       const normalized = extractActionMetadata(actionData);
 *       await handleAdaptiveCardAction(normalized, registry);
 *     } catch (error) {
 *       console.error('Action failed:', error);
 *     }
 *   };
 *
 *   return (
 *     <AdaptiveCardHost
 *       payload={cardPayload}
 *       onAction={handleAction}
 *     />
 *   );
 * }
 * ```
 */

export default createDocumentRegistry;
