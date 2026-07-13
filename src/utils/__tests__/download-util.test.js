import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetDownloadTemplateComponent = vi.fn();

vi.mock('../template-util', () => ({
  getDownloadTemplateComponent: (...args) => mockGetDownloadTemplateComponent(...args),
}));

vi.mock('@/constants', () => ({
  DOCUMENT_ACTION_TYPES: { DOWNLOAD: 'download' },
}));

const mockPdfToBlob = vi.fn();
const mockPdf = vi.fn(() => ({ toBlob: mockPdfToBlob }));
vi.mock('@react-pdf/renderer', () => ({
  pdf: (...args) => mockPdf(...args),
}));

const mockPackerToBlob = vi.fn();
vi.mock('docx', () => ({
  Packer: { toBlob: (...args) => mockPackerToBlob(...args) },
}));

import { downloadBlob, downloadDocx, downloadPdf } from '../download-util';

describe('download-util', () => {
  let errorSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    // jsdom URL stubs
    window.URL.createObjectURL = vi.fn(() => 'blob:url');
    window.URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  describe('downloadPdf', () => {
    it('logs an error and bails when documentData is missing', async () => {
      await downloadPdf(null, 'resume', 'professional');
      expect(errorSpy).toHaveBeenCalledWith('No document data available for PDF download');
      expect(mockGetDownloadTemplateComponent).not.toHaveBeenCalled();
    });

    it('logs an error when no template component is found', async () => {
      mockGetDownloadTemplateComponent.mockResolvedValue(null);
      await downloadPdf({ metadata: {} }, 'resume', 'professional');
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Download template not found'));
      expect(mockPdf).not.toHaveBeenCalled();
    });

    it('generates and downloads a pdf using originalFileName', async () => {
      const Template = () => null;
      mockGetDownloadTemplateComponent.mockResolvedValue(Template);
      const blob = new Blob(['pdf'], { type: 'application/pdf' });
      mockPdfToBlob.mockResolvedValue(blob);
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      await downloadPdf({ metadata: {} }, 'resume', 'professional', 'myfile.txt');

      expect(mockPdf).toHaveBeenCalled();
      expect(window.URL.createObjectURL).toHaveBeenCalledWith(blob);
      expect(clickSpy).toHaveBeenCalled();
      clickSpy.mockRestore();
    });

    it('derives filename from metadata.title when no originalFileName', async () => {
      const Template = () => null;
      mockGetDownloadTemplateComponent.mockResolvedValue(Template);
      mockPdfToBlob.mockResolvedValue(new Blob(['x']));
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      await downloadPdf({ metadata: { title: 'My Doc' } }, 'resume', 'professional');
      expect(clickSpy).toHaveBeenCalled();
      clickSpy.mockRestore();
    });

    it('derives filename from metadata.filename and falls back to "document"', async () => {
      const Template = () => null;
      mockGetDownloadTemplateComponent.mockResolvedValue(Template);
      mockPdfToBlob.mockResolvedValue(new Blob(['x']));
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      await downloadPdf({ metadata: { filename: 'cv.pdf' } }, 'resume', 'professional');
      await downloadPdf({}, 'resume', 'professional');
      expect(clickSpy).toHaveBeenCalledTimes(2);
      clickSpy.mockRestore();
    });

    it('catches errors thrown during pdf generation', async () => {
      const Template = () => null;
      mockGetDownloadTemplateComponent.mockResolvedValue(Template);
      mockPdfToBlob.mockRejectedValue(new Error('boom'));

      await downloadPdf({ metadata: {} }, 'resume', 'professional');
      expect(errorSpy).toHaveBeenCalledWith('Failed to download as PDF:', expect.any(Error));
    });
  });

  describe('downloadDocx', () => {
    it('logs an error and bails when documentData is missing', async () => {
      await downloadDocx(undefined, 'resume', 'professional');
      expect(errorSpy).toHaveBeenCalledWith('No document data available for DOCX download');
    });

    it('logs an error when no docx template is found', async () => {
      mockGetDownloadTemplateComponent.mockResolvedValue(null);
      await downloadDocx({ metadata: {} }, 'resume', 'professional');
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('DOCX template not found'));
      expect(mockPackerToBlob).not.toHaveBeenCalled();
    });

    it('generates and downloads a docx', async () => {
      const docObj = { sections: [] };
      const DocxTemplate = vi.fn().mockResolvedValue(docObj);
      mockGetDownloadTemplateComponent.mockResolvedValue(DocxTemplate);
      const blob = new Blob(['docx']);
      mockPackerToBlob.mockResolvedValue(blob);
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      await downloadDocx({ metadata: { title: 'Resume' } }, 'resume', 'professional', 'name.docx');

      expect(DocxTemplate).toHaveBeenCalledWith({
        documentData: { metadata: { title: 'Resume' } },
      });
      expect(mockPackerToBlob).toHaveBeenCalledWith(docObj);
      expect(window.URL.createObjectURL).toHaveBeenCalledWith(blob);
      expect(clickSpy).toHaveBeenCalled();
      clickSpy.mockRestore();
    });

    it('catches errors thrown during docx generation', async () => {
      const DocxTemplate = vi.fn().mockRejectedValue(new Error('docx-fail'));
      mockGetDownloadTemplateComponent.mockResolvedValue(DocxTemplate);

      await downloadDocx({ metadata: {} }, 'resume', 'professional');
      expect(errorSpy).toHaveBeenCalledWith('Failed to download as DOCX:', expect.any(Error));
    });
  });

  describe('downloadBlob', () => {
    it('creates a link, clicks it, and revokes the url', () => {
      const blob = new Blob(['data']);
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const appendSpy = vi.spyOn(document.body, 'appendChild');
      const removeSpy = vi.spyOn(HTMLAnchorElement.prototype, 'remove');

      downloadBlob(blob, 'out.pdf');

      expect(window.URL.createObjectURL).toHaveBeenCalledWith(blob);
      expect(appendSpy).toHaveBeenCalled();
      expect(clickSpy).toHaveBeenCalled();
      expect(removeSpy).toHaveBeenCalled();
      expect(window.URL.revokeObjectURL).toHaveBeenCalledWith('blob:url');

      clickSpy.mockRestore();
      appendSpy.mockRestore();
      removeSpy.mockRestore();
    });
  });
});
