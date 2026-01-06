import { describe, it, expect } from 'vitest';

import { createDocumentPreviewAdaptiveCard } from '../document-preview';

describe('createDocumentPreviewAdaptiveCard', () => {
  const mockDocumentData = {
    personalInfo: {
      name: 'John Doe',

      email: 'john@example.com',
    },

    experience: [
      {
        company: 'Tech Corp',

        position: 'Senior Developer',

        duration: '2020-2023',
      },
    ],

    metadata: {
      title: 'John_Doe_Resume.pdf',

      size: 1024 * 300,

      type: 'resume',

      viewType: 'preview',
    },
  };

  describe('Card Structure', () => {
    it('should create a valid adaptive card structure', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      expect(card).toBeDefined();

      expect(card.type).toBe('AdaptiveCard');

      expect(card.$schema).toBe('http://adaptivecards.io/schemas/adaptive-card.json');

      expect(card.version).toBe('1.3');

      expect(card.body).toBeInstanceOf(Array);
    });

    it('should have ColumnSet for file info display', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      expect(columnSet).toBeDefined();

      expect(columnSet.columns).toHaveLength(2);
    });

    it('should have ActionSet with download and preview buttons', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      expect(actionSet).toBeDefined();

      expect(actionSet.actions).toHaveLength(2);

      const downloadAction = actionSet.actions.find((a) => a.title === 'Download');

      const previewAction = actionSet.actions.find((a) => a.title === 'Preview');

      expect(downloadAction).toBeDefined();

      expect(previewAction).toBeDefined();
    });
  });

  describe('File Name Handling', () => {
    it('should use fileName from metadata', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const fileNameBlock = columnSet.columns[1].items[0];

      expect(fileNameBlock.text).toBe('John_Doe_Resume.pdf');
    });

    it('should use fileNameOverride when provided', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,

        fileName: 'CustomName.pdf',
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const fileNameBlock = columnSet.columns[1].items[0];

      expect(fileNameBlock.text).toBe('CustomName.pdf');
    });

    it('should fallback to "Document" when no name is available', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: { data: {} },
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const fileNameBlock = columnSet.columns[1].items[0];

      expect(fileNameBlock.text).toBe('Document');
    });

    it('should use filename from metadata.filename', () => {
      const data = {
        metadata: {
          filename: 'resume_v2.pdf',
        },
      };

      const card = createDocumentPreviewAdaptiveCard({
        documentData: data,
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const fileNameBlock = columnSet.columns[1].items[0];

      expect(fileNameBlock.text).toBe('resume_v2.pdf');
    });
  });

  describe('File Size Handling', () => {
    it('should format file size in KB', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const sizeBlock = columnSet.columns[1].items[1];

      expect(sizeBlock.text).toBe('300 KB');
    });

    it('should handle fileSizeOverride', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,

        fileSize: 1024 * 512,
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const sizeBlock = columnSet.columns[1].items[1];

      expect(sizeBlock.text).toBe('512 KB');
    });

    it('should return at least 1 KB for very small files', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: { metadata: { size: 100 } },
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const sizeBlock = columnSet.columns[1].items[1];

      expect(sizeBlock.text).toBe('1 KB');
    });

    it('should handle zero size', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: { metadata: { size: 0 } },
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const sizeBlock = columnSet.columns[1].items[1];

      expect(sizeBlock.text).toBe('1 KB');
    });

    it('should parse string file size', () => {
      const data = {
        metadata: {
          size: '204800',
        },
      };

      const card = createDocumentPreviewAdaptiveCard({
        documentData: data,
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const sizeBlock = columnSet.columns[1].items[1];

      expect(sizeBlock.text).toBe('200 KB');
    });
  });

  describe('File Type Handling', () => {
    it('should use fileType from metadata', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const downloadAction = actionSet.actions[0];

      expect(downloadAction.data.parsedData.type).toBe('application/pdf');
    });

    it('should handle fileTypeOverride', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,

        fileType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const downloadAction = actionSet.actions[0];

      expect(downloadAction.data.parsedData.type).toBe(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
    });

    it('should convert resume type to PDF', () => {
      const data = {
        metadata: {
          type: 'resume',
        },
      };

      const card = createDocumentPreviewAdaptiveCard({
        documentData: data,
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const downloadAction = actionSet.actions[0];

      expect(downloadAction.data.parsedData.type).toBe('application/pdf');
    });

    it('should default to PDF when no type specified', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: { data: {} },
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const downloadAction = actionSet.actions[0];

      expect(downloadAction.data.parsedData.type).toBe('application/pdf');
    });
  });

  describe('Action Data Structure', () => {
    it('should include correct data in download action', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const downloadAction = actionSet.actions[0];

      expect(downloadAction.data.action).toBe('download');

      expect(downloadAction.data.parsedData).toBeDefined();

      expect(downloadAction.data.parsedData.name).toBe('John_Doe_Resume.pdf');

      expect(downloadAction.data.parsedData.data).toEqual(mockDocumentData);

      expect(downloadAction.data.parsedData.metadata).toEqual(mockDocumentData.metadata);
    });

    it('should include correct data in preview action', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const previewAction = actionSet.actions[1];

      expect(previewAction.data.action).toBe('preview');

      expect(previewAction.data.parsedData).toBeDefined();

      expect(previewAction.data.parsedData.data).toEqual(mockDocumentData);
    });

    it('should include originalFile in preview action when provided', () => {
      const originalFileBase64 = 'data:application/pdf;base64,JVBERi0xLjQK...';

      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,

        originalFileBase64,
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const previewAction = actionSet.actions[1];

      expect(previewAction.data.originalFile).toBeDefined();

      expect(previewAction.data.originalFile.data).toBe(originalFileBase64);

      expect(previewAction.data.originalFile.name).toBe('John_Doe_Resume.pdf');
    });

    it('should not include originalFile when not provided', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const previewAction = actionSet.actions[1];

      expect(previewAction.data.originalFile).toBeUndefined();
    });
  });

  describe('Metadata Override', () => {
    it('should use metadataOverride when provided', () => {
      const metadataOverride = {
        title: 'Overridden.pdf',

        size: 1024 * 100,

        type: 'custom',
      };

      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,

        metadata: metadataOverride,
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const fileNameBlock = columnSet.columns[1].items[0];

      const sizeBlock = columnSet.columns[1].items[1];

      expect(fileNameBlock.text).toBe('Overridden.pdf');

      expect(sizeBlock.text).toBe('100 KB');
    });

    it('should merge metadata with documentData metadata', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,

        metadata: { customField: 'value' },
      });

      const actionSet = card.body.find((item) => item.type === 'ActionSet');

      const downloadAction = actionSet.actions[0];

      expect(downloadAction.data.parsedData.metadata).toBeDefined();
    });
  });

  describe('Empty or Null Inputs', () => {
    it('should handle empty documentData', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: {},
      });

      expect(card).toBeDefined();

      expect(card.type).toBe('AdaptiveCard');
    });

    it('should handle null documentData', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: null,
      });

      expect(card).toBeDefined();

      expect(card.type).toBe('AdaptiveCard');
    });

    it('should handle undefined parameters', () => {
      const card = createDocumentPreviewAdaptiveCard();

      expect(card).toBeDefined();

      expect(card.type).toBe('AdaptiveCard');
    });
  });

  describe('Icon Display', () => {
    it('should include document icon emoji', () => {
      const card = createDocumentPreviewAdaptiveCard({
        documentData: mockDocumentData,
      });

      const columnSet = card.body.find((item) => item.type === 'ColumnSet');

      const iconBlock = columnSet.columns[0].items[0];

      expect(iconBlock.text).toBe('📄');

      expect(iconBlock.size).toBe('Large');
    });
  });
});

