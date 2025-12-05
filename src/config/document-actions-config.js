/**
 * Document Action Configuration
 * Example configuration for setting up the document action registry
 * This file demonstrates how to configure the generic document action system
 */

import { Document, Packer } from 'docx';

import { createDocumentActionRegistry, DocumentFileType } from '@/utils/document-actions';
import documentPdfGenerator from '@/utils/generators/document-pdf-generator';
import { convertDataToDocxParagraphs } from '@/templates/resume/download/docx/professionalDlTemplate';
import { getTemplateComponent } from '@/utils/template-util';
import { DEV_ENV } from '@/constants';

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
        [DocumentFileType.PDF]: async (data, options = {}, messageId = null) => {
          try {
            if (setIsDownloading) setIsDownloading(true, messageId);

            // Validate data
            if (!data) {
              throw new Error('Document data is required');
            }

            // Extract type and template from options (passed from extractActionMetadata)
            const type = options.documentType || 'resume';
            const template = options.documentTemplate || 'professional';
            const TemplateComponent = getTemplateComponent(type, template, 'download');

            if (!TemplateComponent) {
              throw new Error(`Template not found: ${type}.${template}.download`);
            }

            const blob = await documentPdfGenerator.generateBlob(data, TemplateComponent, {
              type,
              template,
            });
            return blob;
          } catch (error) {
            throw new Error(`PDF generation failed: ${error.message}`);
          } finally {
            if (setIsDownloading) setIsDownloading(false, messageId);
          }
        },

        // DOCX generator for documents
        [DocumentFileType.DOCX]: async (data, _options, messageId = null) => {
          try {
            if (DEV_ENV) {
              console.log('🔵 DOWNLOAD DOCX Generator called with data:', data);
            }
            if (setIsDownloading) setIsDownloading(true, messageId);

            // Validate data
            if (!data) {
              throw new Error('Document data is required');
            }

            // Convert document data to DOCX paragraphs
            const paragraphs = convertDataToDocxParagraphs(data);

            // Create DOCX document with text content
            const doc = new Document({
              sections: [
                {
                  properties: {},
                  children: paragraphs,
                },
              ],
            });

            // Generate blob
            const blob = await Packer.toBlob(doc);
            return blob;
          } catch (error) {
            throw new Error(`DOCX generation failed: ${error.message}`);
          } finally {
            if (setIsDownloading) setIsDownloading(false, messageId);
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
          // Extract type and template from options (passed from extractActionMetadata)
          const type = options.documentType || 'resume';
          const template = options.documentTemplate || 'professional';
          const TemplateComponent = getTemplateComponent(type, template, 'download');

          if (!TemplateComponent) {
            throw new Error(`Template not found: ${type}.${template}.download`);
          }

          return await documentPdfGenerator.generateBlob(data, TemplateComponent, {
            type,
            template,
          });
        },

        [DocumentFileType.DOCX]: async (data) => {
          if (DEV_ENV) {
            console.log('🟢 SHARE DOCX Generator called with data:', data);
          }
          // Convert document data to DOCX paragraphs
          const paragraphs = convertDataToDocxParagraphs(data);
          // Create DOCX document with text content
          const doc = new Document({
            sections: [
              {
                properties: {},
                children: paragraphs,
              },
            ],
          });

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
