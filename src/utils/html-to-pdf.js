/**
 * HTML to PDF Converter Utility
 * Converts HTML/React components to PDF using html2pdf.js
 */

import html2pdf from 'html2pdf.js';
import React from 'react';
import { createRoot } from 'react-dom/client';

/**
 * Render React component to HTML and convert to PDF blob
 * @param {React.Component} Component - React component to render
 * @param {Object} props - Props to pass to the component
 * @param {Object} options - PDF generation options
 * @returns {Promise<Blob>} PDF blob
 */
export async function renderComponentToPdf(Component, props = {}, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      // Create a temporary container
      const container = document.createElement('div');
      container.style.position = 'absolute';
      container.style.left = '-9999px';
      container.style.top = '-9999px';
      container.style.width = '794px'; // A4 width in pixels at 96 DPI
      document.body.appendChild(container);

      // Create root and render component
      const root = createRoot(container);

      root.render(React.createElement(Component, props));

      // Wait for render to complete
      setTimeout(async () => {
        try {
          // Debug: Check what was rendered
          console.log('Container HTML length:', container.innerHTML.length);
          console.log('Container first 1000 chars:', container.innerHTML.substring(0, 1000));
          console.log('Container has children:', container.children.length);

          // Default PDF options optimized for paginated documents
          const pdfOptions = {
            margin: [40, 40, 60, 40], // Top, Right, Bottom (extra for footer), Left
            filename: 'document.pdf',
            image: {
              type: 'jpeg',
              quality: 0.98,
            },
            html2canvas: {
              scale: 2,
              useCORS: true,
              logging: false,
              letterRendering: true,
              allowTaint: true,
              backgroundColor: '#ffffff',
            },
            jsPDF: {
              unit: 'pt',
              format: 'a4',
              orientation: 'portrait',
              compress: true,
            },
            pagebreak: {
              mode: ['css', 'legacy'],
              before: '.page-break-before',
              after: '.page-break-after',
              avoid: '.page-break-avoid',
            },
            ...options,
          };

          // Get the first child element (the actual rendered component)
          const elementToConvert = container.firstChild || container;

          // Generate PDF with custom page handling
          const worker = html2pdf().set(pdfOptions).from(elementToConvert);

          // Get the jsPDF instance to add headers/footers
          const pdfDoc = await worker.toPdf().get('pdf');
          const totalPages = pdfDoc.internal.getNumberOfPages();

          // Add footer to each page
          for (let i = 1; i <= totalPages; i++) {
            pdfDoc.setPage(i);

            // Add page number footer
            pdfDoc.setFontSize(10);
            pdfDoc.setTextColor(128, 128, 128);
            const pageText = `Page ${i} of ${totalPages}`;
            const pageWidth = pdfDoc.internal.pageSize.getWidth();
            const pageHeight = pdfDoc.internal.pageSize.getHeight();
            const textWidth = pdfDoc.getTextWidth(pageText);

            // Position footer at bottom right
            pdfDoc.text(pageText, pageWidth - textWidth - 40, pageHeight - 40);
          }

          // Get the blob
          const blob = pdfDoc.output('blob');

          // Cleanup
          root.unmount();
          document.body.removeChild(container);

          resolve(blob);
        } catch (error) {
          console.error('Error in PDF generation:', error);
          // Cleanup on error
          root.unmount();
          document.body.removeChild(container);
          reject(error);
        }
      }, 1500); // Shorter timeout since we're using static rendering
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Convert HTML element to PDF blob
 * @param {HTMLElement} element - HTML element to convert
 * @param {Object} options - PDF generation options
 * @returns {Promise<Blob>} PDF blob
 */
export async function convertElementToPdf(element, options = {}) {
  const pdfOptions = {
    margin: [10, 10, 10, 10],
    filename: 'document.pdf',
    image: {
      type: 'jpeg',
      quality: 0.98,
    },
    html2canvas: {
      scale: 2,
      useCORS: true,
      logging: false,
      letterRendering: true,
      allowTaint: true,
    },
    jsPDF: {
      unit: 'mm',
      format: 'a4',
      orientation: 'portrait',
      compress: true,
    },
    pagebreak: {
      mode: ['avoid-all', 'css', 'legacy'],
      before: '.page-break-before',
      after: '.page-break-after',
      avoid: '.page-break-avoid',
    },
    ...options,
  };

  const pdf = html2pdf().set(pdfOptions).from(element);
  return await pdf.outputPdf('blob');
}

/**
 * Download element as PDF
 * @param {HTMLElement} element - HTML element to convert
 * @param {string} filename - Filename for download
 * @param {Object} options - PDF generation options
 */
export async function downloadElementAsPdf(element, filename = 'document.pdf', options = {}) {
  const pdfOptions = {
    filename,
    ...options,
  };

  return await html2pdf().set(pdfOptions).from(element).save();
}
