/**
 * Generic PDF Generator Utility
 * Provides flexible PDF generation capabilities for various document types
 * Uses @react-pdf/renderer as the underlying engine
 */

import React from 'react';
import { pdf, StyleSheet } from '@react-pdf/renderer';

/**
 * Default PDF styles
 * Can be overridden or extended for specific document types
 */
export const defaultPdfStyles = StyleSheet.create({
  page: {
    display: 'flex',
    flexDirection: 'column',
    paddingVertical: 40,
    paddingHorizontal: 30,
    fontSize: 12,
    fontFamily: 'Helvetica',
    lineHeight: 1.625,
    backgroundColor: '#ffffff',
  },
  container: {
    flexDirection: 'column',
  },
  header: {
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#D1D5DB',
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 4,
  },
  text: {
    marginBottom: 4,
    color: '#1F2937',
  },
  bold: {
    fontWeight: 'bold',
  },
  listItem: {
    marginLeft: 12,
    marginBottom: 2,
  },
  section: {
    marginBottom: 16,
  },
  footer: {
    position: 'absolute',
    bottom: 20,
    left: 30,
    right: 30,
    fontSize: 10,
    color: '#6B7280',
    textAlign: 'right',
  },
});

/**
 * PDF Generator class
 * Provides methods to generate PDF documents from React components
 */
export class PdfGenerator {
  constructor(config = {}) {
    this.config = {
      defaultStyles: defaultPdfStyles,
      ...config,
    };
  }

  /**
   * Generate a PDF blob from a React component
   * @param {React.Component} component - The React PDF component
   * @param {Object} options - Generation options
   * @returns {Promise<Blob>}
   */
  async generateBlob(component, options = {}) {
    try {
      const blob = await pdf(component).toBlob();
      return blob;
    } catch (error) {
      throw new Error(`Failed to generate PDF blob: ${error.message}`);
    }
  }

  /**
   * Generate a PDF and return as data URL
   * @param {React.Component} component - The React PDF component
   * @returns {Promise<string>}
   */
  async generateDataUrl(component) {
    try {
      const blob = await this.generateBlob(component);
      return URL.createObjectURL(blob);
    } catch (error) {
      throw new Error(`Failed to generate PDF data URL: ${error.message}`);
    }
  }

  /**
   * Generate a PDF and download it
   * @param {React.Component} component - The React PDF component
   * @param {string} fileName - The file name for download
   * @returns {Promise<void>}
   */
  async download(component, fileName = 'document.pdf') {
    try {
      const blob = await this.generateBlob(component);

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.style.display = 'none';

      document.body.appendChild(link);
      link.click();

      // Cleanup
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      throw new Error(`Failed to download PDF: ${error.message}`);
    }
  }

  /**
   * Get the styles for PDF generation
   * Merges default styles with custom styles
   * @param {Object} customStyles - Custom styles to merge
   * @returns {Object}
   */
  getStyles(customStyles = {}) {
    if (!customStyles || Object.keys(customStyles).length === 0) {
      return this.config.defaultStyles;
    }

    // Merge custom styles with defaults
    return StyleSheet.create({
      ...this.config.defaultStyles,
      ...customStyles,
    });
  }
}

/**
 * Create a singleton PDF generator instance
 */
let pdfGeneratorInstance = null;

/**
 * Get the global PDF generator instance
 * @param {Object} config - Optional configuration
 * @returns {PdfGenerator}
 */
export function getPdfGenerator(config) {
  if (!pdfGeneratorInstance || config) {
    pdfGeneratorInstance = new PdfGenerator(config);
  }
  return pdfGeneratorInstance;
}

/**
 * Helper function to generate a file name with timestamp
 * @param {string} baseName - Base name for the file
 * @param {string} extension - File extension (default: 'pdf')
 * @param {Object} data - Optional data to extract name from
 * @returns {string}
 */
export function generateFileName(baseName = 'document', extension = 'pdf', data = null) {
  // Try to extract a meaningful name from data
  let name = baseName;

  if (data) {
    // Common patterns for extracting names from data
    if (data.fileName || data.filename) {
      name = data.fileName || data.filename;
    } else if (data.title) {
      name = data.title;
    } else if (data.name) {
      name = data.name;
    } else if (data.personal && data.personal.name) {
      // For resume-like data
      name = data.personal.name;
    }
  }

  // Clean the name (remove special characters)
  name = name.replace(/[^a-zA-Z0-9-_]/g, '-').toLowerCase();

  // Add timestamp for uniqueness
  const timestamp = new Date().toISOString().split('T')[0];

  // Ensure extension doesn't have a dot
  const ext = extension.startsWith('.') ? extension.slice(1) : extension;

  // Return formatted filename
  return `${name}-${timestamp}.${ext}`;
}

/**
 * Utility function to create a PDF generator for a specific component type
 * This is useful for creating specialized generators (e.g., resume generator, report generator)
 * @param {Function} ComponentClass - The React PDF component class
 * @param {Object} componentProps - Props to pass to the component
 * @param {Object} defaultStyles - Default styles for this document type
 * @returns {Object} Generator object with methods
 */
export function createPdfGeneratorFor(ComponentClass, componentProps = {}, defaultStyles = null) {
  const generator = getPdfGenerator(defaultStyles ? { defaultStyles } : undefined);

  return {
    generateBlob: async (options = {}) => {
      const styles = generator.getStyles(options.styles);

      const component = React.createElement(ComponentClass, {
        ...componentProps,
        styles,
        ...options.componentProps,
      });

      return await generator.generateBlob(component, options);
    },
    download: async (fileName = 'document.pdf', options = {}) => {
      const styles = generator.getStyles(options.styles);

      const component = React.createElement(ComponentClass, {
        ...componentProps,
        styles,
        ...options.componentProps,
      });

      return await generator.download(component, fileName);
    },
  };
}

/**
 * Export the default generator instance
 */
export default getPdfGenerator();
