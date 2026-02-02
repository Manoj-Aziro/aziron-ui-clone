/**
 * Document Action Configuration
 * Example configuration for setting up the document action registry
 * This file demonstrates how to configure the generic document action system
 */

import { Packer } from 'docx';

import { createDocumentActionRegistry } from '@/utils/document-actions';
import { generateDocumentPdfBlob } from '@/utils/generators/document-pdf-generator';
import { getTemplateComponent } from '@/utils/template-util';
import { DEV_ENV, DOCUMENT_FILE_TYPES } from '@/constants';
import { downloadDocx, downloadPdf } from '@/utils/download-util';

/**
 * Create and configure the document action registry
 * @param {Object} context - Application context (e.g., callbacks, state setters)
 * @returns {DocumentActionRegistry}
 */
export function createDocumentRegistry(context = {}) {
  const { onPreview, onShare, onPrint, setIsDownloading } = context;

  // Configuration for different action handlers
  const config = {
    // Download action configuration
    download: {
      generators: {
        // Register PDF generator for documents
        [DOCUMENT_FILE_TYPES.PDF]: async (data, options = {}, messageId = null) => {
          try {
            if (setIsDownloading) setIsDownloading(true, messageId);

            // Validate data
            if (!data) {
              throw new Error('Document data is required');
            }

            // Extract type and template from options
            const type = options.documentType || 'resume';
            const template = options.documentTemplate || 'professional';
            downloadPdf(data, type, template, options.originalFileName);
          } catch (error) {
            throw new Error(`PDF generation failed: ${error.message}`);
          } finally {
            if (setIsDownloading) setIsDownloading(false, messageId);
          }
        },

        // DOCX generator for documents
        [DOCUMENT_FILE_TYPES.DOCX]: async (data, options = {}, messageId = null) => {
          try {
            if (DEV_ENV) {
              console.log('🔵 DOWNLOAD DOCX Generator called with data:', data);
            }
            if (setIsDownloading) setIsDownloading(true, messageId);

            // Validate data
            if (!data) {
              throw new Error('Document data is required');
            }

            // Extract type and template from options
            const type = options.documentType || 'resume';
            const template = options.documentTemplate || 'professional';
            downloadDocx(data, type, template, options.originalFileName);
          } catch (error) {
            throw new Error(`DOCX generation failed: ${error.message}`);
          } finally {
            if (setIsDownloading) setIsDownloading(false, messageId);
          }
        },

        // Can add more generators for other file types
        // [DOCUMENT_FILE_TYPES.DOCX]: async (data, options) => { ... },
        // [DOCUMENT_FILE_TYPES.TXT]: async (data, options) => { ... },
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
        [DOCUMENT_FILE_TYPES.PDF]: async (data, options = {}) => {
          // Extract type and template from options (passed from extractActionMetadata)
          const type = options.documentType || 'resume';
          const template = options.documentTemplate || 'professional';
          const TemplateComponent = getTemplateComponent(type, template, 'download');

          if (!TemplateComponent) {
            throw new Error(`Template not found: ${type}.${template}.download`);
          }

          return await generateDocumentPdfBlob(data, TemplateComponent, {
            type,
            template,
          });
        },

        [DOCUMENT_FILE_TYPES.DOCX]: async (data, options = {}) => {
          if (DEV_ENV) {
            console.log('🟢 SHARE DOCX Generator called with data:', data);
          }

          // Extract type and template from options
          const type = options.documentType || 'resume';
          const template = options.documentTemplate || 'professional';
          const DocxTemplate = getTemplateComponent(type, template, 'docx');

          if (!DocxTemplate) {
            throw new Error(`DOCX template not found: ${type}.${template}.docx`);
          }

          // Generate DOCX document using template
          const doc = await DocxTemplate({ documentData: data });

          // Generate and return blob
          return await Packer.toBlob(doc);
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
