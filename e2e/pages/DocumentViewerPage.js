// @ts-check
/** @typedef {import('@playwright/test').Page} Page */

export class DocumentViewerPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;

    // Viewer panel
    this.heading = page.getByRole('heading', { name: 'Converted Document' });
    this.closeBtn = page.getByRole('button', { name: 'Close preview' });
    this.loadingSpinner = page.getByLabel('Loading converted document');
    this.documentArea = page.getByRole('document').first();

    // Controls toolbar (used for visibility assertions)
    this.toolbar = page.getByRole('toolbar', { name: 'Document controls' });

    // Zoom
    this.zoomOut = page.getByTestId('doc-controls-zoom-out');
    this.zoomDisplay = page.getByTestId('doc-controls-zoom-display');
    this.zoomIn = page.getByTestId('doc-controls-zoom-in');

    // Page navigation
    this.pageInput = page.getByTestId('doc-controls-page-input');
    this.pageTotal = page.getByTestId('doc-controls-page-total');

    // Keyboard shortcuts
    this.keyboardShortcutsBtn = page.getByTestId('doc-controls-keyboard-shortcuts');
    this.keyboardShortcutsModal = page.getByRole('dialog').filter({ hasText: /keyboard/i });

    // Download
    this.downloadTrigger = page.getByTestId('doc-controls-download-trigger');
    this.downloadPdf = page.getByTestId('doc-controls-download-pdf');
    this.downloadDocx = page.getByTestId('doc-controls-download-docx');
    this.downloadBtn = page.getByTestId('doc-controls-download-btn');
  }
}
