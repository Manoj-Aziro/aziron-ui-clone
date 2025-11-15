/**
 * HTML to PDF Converter Utility
 * Renders React components (especially PaginatedDocument) and converts to PDF
 */

import React from 'react';
import { createRoot } from 'react-dom/client';

import PaginatedDocument from '@/components/document/PaginatedDocument';

/**
 * Render a React component in a hidden container and capture as PDF
 * @param {React.Component} Component - React component to render
 * @param {Object} props - Props to pass to the component
 * @returns {Promise<Blob>} PDF blob
 */
export async function renderComponentToPdf(data, Template) {
  return new Promise((resolve, reject) => {
    try {
      // Create a hidden container
      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.left = '-9999px';
      container.style.top = '0';
      container.style.width = '100vw';
      container.style.height = '100vh';
      container.style.overflow = 'hidden';
      container.style.zIndex = '-1000';
      document.body.appendChild(container);

      // Create root and render component
      const root = createRoot(container);

      root.render(
        React.createElement(PaginatedDocument, {
          Template: Template,
          documentData: data,
        })
      );

      // Wait for rendering and pagination to complete
      setTimeout(async () => {
        try {
          // Find all rendered pages using the current data-page attribute
          const pages = container.querySelectorAll('[data-page]');

          if (pages.length === 0) {
            throw new Error('No pages were rendered. Check component and data.');
          }

          console.log(`Rendering ${pages.length} pages to PDF...`);

          // Dynamically import jsPDF and html2canvas
          const { jsPDF } = await import('jspdf');
          const html2canvas = (await import('html2canvas')).default;

          // Create PDF
          const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'pt',
            format: 'a4',
            compress: true,
          });

          const pdfWidth = pdf.internal.pageSize.getWidth();
          const pdfHeight = pdf.internal.pageSize.getHeight();

          // Process each page
          for (let i = 0; i < pages.length; i++) {
            const page = pages[i];

            console.log(`Capturing page ${i + 1}/${pages.length}...`);

            // Capture page as canvas with optimized quality for smaller file size
            const canvas = await html2canvas(page, {
              scale: 1.5, // Reduced from 2 to 1.5 for smaller file size while maintaining quality
              useCORS: true,
              logging: false,
              letterRendering: true,
              allowTaint: true,
              backgroundColor: '#ffffff',
            });

            // Convert canvas to image with optimized compression
            const imgData = canvas.toDataURL('image/jpeg', 0.85); // Reduced from 0.98 to 0.85 for better compression

            // Add new page if not first
            if (i > 0) {
              pdf.addPage();
            }

            // Calculate dimensions to fit PDF page while maintaining aspect ratio
            const imgWidth = pdfWidth;
            const imgHeight = (canvas.height * pdfWidth) / canvas.width;

            // Center vertically if image is shorter than page
            const yOffset = imgHeight < pdfHeight ? (pdfHeight - imgHeight) / 2 : 0;

            // Add image to PDF with compression
            pdf.addImage(imgData, 'JPEG', 0, yOffset, imgWidth, imgHeight, undefined, 'MEDIUM');
          }

          console.log('PDF generation complete!');

          // Cleanup
          root.unmount();
          document.body.removeChild(container);

          // Return as blob
          const blob = pdf.output('blob');
          resolve(blob);
        } catch (error) {
          console.error('PDF generation error:', error);
          // Cleanup on error
          try {
            root.unmount();
            document.body.removeChild(container);
          } catch {
            // Ignore cleanup errors
          }
          reject(new Error(`Failed to generate PDF: ${error.message}`));
        }
      }, 1000); // Wait for component to complete rendering (especially for PaginatedDocument)
    } catch (error) {
      reject(error);
    }
  });
}
