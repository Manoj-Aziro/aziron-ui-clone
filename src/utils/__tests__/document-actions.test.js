import { describe, it, expect, vi, beforeEach } from 'vitest';

import {
  DocumentActionHandler,
  DownloadActionHandler,
  PreviewActionHandler,
  ShareActionHandler,
  PrintActionHandler,
  DocumentActionRegistry,
  createDocumentActionRegistry,
  handleAdaptiveCardAction,
  extractActionMetadata,
} from '../document-actions';

describe('Document Actions', () => {
  describe('DownloadActionHandler', () => {
    let handler;

    let mockGenerator;

    beforeEach(() => {
      mockGenerator = vi
        .fn()
        .mockResolvedValue(new window.Blob(['test'], { type: 'application/pdf' }));

      handler = new DownloadActionHandler({
        generators: {
          pdf: mockGenerator,
        },
      });
    });

    it('should execute download action', async () => {
      const actionData = {
        action: 'download',

        parsedData: {
          name: 'test.pdf',

          type: 'application/pdf',

          data: { content: 'test' },
        },
      };

      await handler.execute(actionData);

      expect(mockGenerator).toHaveBeenCalledWith(
        { content: 'test' },

        expect.objectContaining({
          originalFileName: 'test.pdf',

          originalFileType: 'pdf',
        }),

        null
      );
    });

    it('should validate action data', () => {
      const validData = {
        parsedData: { data: { content: 'test' } },
      };

      expect(handler.validate(validData)).toBe(true);

      const invalidData = {};

      expect(handler.validate(invalidData)).toBe(false);
    });

    it('should throw error for missing generator', async () => {
      const actionData = {
        action: 'download',

        parsedData: {
          type: 'application/unknown',

          data: {},
        },
      };

      await expect(handler.execute(actionData)).rejects.toThrow('No generator found');
    });

    it('should handle blob data', () => {
      const blob = new window.Blob(['test']);

      const data = { blob };

      expect(handler.validate(data)).toBe(true);
    });

    it('should pass messageId to generator', async () => {
      const actionData = {
        action: 'download',

        parsedData: {
          type: 'application/pdf',

          data: {},
        },
      };

      await handler.execute(actionData, 'msg-123');

      expect(mockGenerator).toHaveBeenCalledWith({}, expect.any(Object), 'msg-123');
    });
  });

  describe('PreviewActionHandler', () => {
    let handler;

    let mockOnPreview;

    beforeEach(() => {
      mockOnPreview = vi.fn().mockResolvedValue(true);

      handler = new PreviewActionHandler({
        onPreview: mockOnPreview,
      });
    });

    it('should execute preview action', async () => {
      const actionData = {
        action: 'preview',

        parsedData: {
          data: { content: 'test' },
        },
      };

      await handler.execute(actionData);

      expect(mockOnPreview).toHaveBeenCalledWith(actionData);
    });

    it('should validate action data with parsedData', () => {
      const validData = {
        parsedData: { data: {} },
      };

      expect(handler.validate(validData)).toBe(true);
    });

    it('should validate action data with data', () => {
      const validData = {
        data: { content: 'test' },
      };

      expect(handler.validate(validData)).toBe(true);
    });

    it('should throw error when onPreview is not configured', async () => {
      const handlerWithoutCallback = new PreviewActionHandler({});

      const actionData = {
        parsedData: { data: {} },
      };

      await expect(handlerWithoutCallback.execute(actionData)).rejects.toThrow(
        'Preview callback not configured'
      );
    });

    it('should throw error for invalid data', async () => {
      const invalidData = { action: 'preview' };

      await expect(handler.execute(invalidData)).rejects.toThrow('Invalid action data');
    });
  });

  describe('ShareActionHandler', () => {
    let handler;

    beforeEach(() => {
      handler = new ShareActionHandler({});

      // Mock navigator.share

      globalThis.navigator.share = vi.fn().mockResolvedValue(undefined);

      globalThis.navigator.canShare = vi.fn().mockReturnValue(true);
    });

    it('should execute share action', async () => {
      const actionData = {
        action: 'share',

        parsedData: {
          name: 'test.pdf',

          type: 'application/pdf',

          data: {},
        },
      };

      await handler.execute(actionData);

      expect(navigator.share).toHaveBeenCalled();
    });

    it('should validate action data', () => {
      const validData = {
        parsedData: { data: {} },
      };

      expect(handler.validate(validData)).toBe(true);

      const invalidData = { parsedData: {} };

      expect(handler.validate(invalidData)).toBe(false);
    });

    it('should handle share API not available', async () => {
      globalThis.navigator.share = undefined;

      const actionData = {
        parsedData: {
          name: 'test.pdf',

          data: {},
        },
      };

      await expect(handler.execute(actionData)).rejects.toThrow();
    });
  });

  describe('PrintActionHandler', () => {
    let handler;

    let mockOnPrint;

    beforeEach(() => {
      mockOnPrint = vi.fn().mockResolvedValue(true);

      handler = new PrintActionHandler({
        onPrint: mockOnPrint,
      });
    });

    it('should execute print action', async () => {
      const actionData = {
        action: 'print',

        parsedData: {
          data: { content: 'test' },
        },
      };

      await handler.execute(actionData);

      expect(mockOnPrint).toHaveBeenCalledWith(actionData);
    });

    it('should validate action data', () => {
      const validData = {
        parsedData: { data: {} },
      };

      expect(handler.validate(validData)).toBe(true);
    });

    it('should throw error when onPrint is not configured', async () => {
      const handlerWithoutCallback = new PrintActionHandler({});

      const actionData = {
        parsedData: { data: {} },
      };

      await expect(handlerWithoutCallback.execute(actionData)).rejects.toThrow(
        'Print callback not configured'
      );
    });
  });

  describe('DocumentActionRegistry', () => {
    let registry;

    let mockDownloadGenerator;

    let mockOnPreview;

    beforeEach(() => {
      mockDownloadGenerator = vi.fn().mockResolvedValue(new window.Blob(['test']));

      mockOnPreview = vi.fn().mockResolvedValue(true);

      registry = new DocumentActionRegistry({
        onPreview: mockOnPreview,

        generators: {
          pdf: mockDownloadGenerator,
        },
      });
    });

    it('should register handlers on initialization', () => {
      expect(registry.handlers.size).toBeGreaterThan(0);

      expect(registry.handlers.has('download')).toBe(true);

      expect(registry.handlers.has('preview')).toBe(true);

      expect(registry.handlers.has('share')).toBe(true);

      expect(registry.handlers.has('print')).toBe(true);
    });

    it('should execute download action', async () => {
      const actionData = {
        action: 'download',

        parsedData: {
          type: 'application/pdf',

          data: {},
        },
      };

      await registry.execute('download', actionData);

      expect(mockDownloadGenerator).toHaveBeenCalled();
    });

    it('should execute preview action', async () => {
      const actionData = {
        action: 'preview',

        parsedData: {
          data: {},
        },
      };

      await registry.execute('preview', actionData);

      expect(mockOnPreview).toHaveBeenCalledWith(actionData);
    });

    it('should throw error for unknown action type', async () => {
      await expect(registry.execute('unknown', {})).rejects.toThrow(
        'No handler registered for action: unknown'
      );
    });

    it('should register custom handler', () => {
      const customHandler = {
        execute: vi.fn().mockResolvedValue(true),
      };

      registry.registerHandler('custom', customHandler);

      expect(registry.handlers.has('custom')).toBe(true);
    });

    it('should execute custom handler', async () => {
      const customHandler = {
        execute: vi.fn().mockResolvedValue(true),
      };

      registry.registerHandler('custom', customHandler);

      await registry.execute('custom', { data: 'test' });

      expect(customHandler.execute).toHaveBeenCalledWith({ data: 'test' }, null);
    });

    it('should pass messageId to handlers', async () => {
      const actionData = {
        action: 'preview',

        parsedData: { data: {} },
      };

      await registry.execute('preview', actionData, 'msg-456');

      expect(mockOnPreview).toHaveBeenCalledWith(actionData);
    });
  });

  describe('createDocumentActionRegistry', () => {
    it('should create a registry instance', () => {
      const registry = createDocumentActionRegistry({});

      expect(registry).toBeInstanceOf(DocumentActionRegistry);
    });

    it('should pass config to registry', () => {
      const config = {
        onPreview: vi.fn(),

        generators: { pdf: vi.fn() },
      };

      const registry = createDocumentActionRegistry(config);

      expect(registry.config).toEqual(config);
    });
  });

  describe('handleAdaptiveCardAction', () => {
    let registry;

    let mockOnPreview;

    beforeEach(() => {
      mockOnPreview = vi.fn().mockResolvedValue(true);

      registry = createDocumentActionRegistry({
        onPreview: mockOnPreview,
      });
    });

    it('should handle valid action', async () => {
      const actionData = {
        action: 'preview',

        parsedData: { data: {} },
      };

      await handleAdaptiveCardAction(actionData, registry);

      expect(mockOnPreview).toHaveBeenCalled();
    });

    it('should throw error for missing action', async () => {
      const actionData = { parsedData: {} };

      await expect(handleAdaptiveCardAction(actionData, registry)).rejects.toThrow(
        'Invalid action data: missing action type'
      );
    });

    it('should pass messageId', async () => {
      const actionData = {
        action: 'preview',

        parsedData: { data: {} },
      };

      await handleAdaptiveCardAction(actionData, registry, 'msg-789');

      expect(mockOnPreview).toHaveBeenCalled();
    });
  });

  describe('extractActionMetadata', () => {
    it('should extract action from actionData', () => {
      const actionData = {
        action: 'download',

        parsedData: { name: 'test.pdf' },
      };

      const metadata = extractActionMetadata(actionData);

      expect(metadata.action).toBe('download');

      expect(metadata.fileName).toBe('test.pdf');
    });

    it('should extract file name from parsedData', () => {
      const actionData = {
        action: 'preview',

        parsedData: {
          name: 'document.pdf',

          data: {},
        },
      };

      const metadata = extractActionMetadata(actionData);

      expect(metadata.fileName).toBe('document.pdf');
    });

    it('should extract file type from parsedData', () => {
      const actionData = {
        action: 'download',

        parsedData: {
          type: 'application/pdf',

          data: {},
        },
      };

      const metadata = extractActionMetadata(actionData);

      expect(metadata.fileType).toBe('application/pdf');
    });

    it('should extract document type and template', () => {
      const actionData = {
        action: 'download',

        documentType: 'resume',

        documentTemplate: 'modern',

        parsedData: { data: {} },
      };

      const metadata = extractActionMetadata(actionData);

      expect(metadata.documentType).toBe('resume');

      expect(metadata.documentTemplate).toBe('modern');
    });

    it('should handle missing fields gracefully', () => {
      const actionData = {
        action: 'preview',
      };

      const metadata = extractActionMetadata(actionData);

      expect(metadata.action).toBe('preview');

      expect(metadata.fileName).toBeUndefined();

      expect(metadata.fileType).toBeUndefined();
    });

    it('should extract originalFile data', () => {
      const actionData = {
        action: 'preview',

        originalFile: {
          name: 'original.pdf',

          data: 'base64data',
        },

        parsedData: { data: {} },
      };

      const metadata = extractActionMetadata(actionData);

      expect(metadata.originalFile).toEqual({
        name: 'original.pdf',

        data: 'base64data',
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle handler execution errors', async () => {
      const registry = createDocumentActionRegistry({
        onPreview: () => {
          throw new Error('Preview failed');
        },
      });

      const actionData = {
        action: 'preview',

        parsedData: { data: {} },
      };

      await expect(registry.execute('preview', actionData)).rejects.toThrow('Preview failed');
    });

    it('should handle async handler errors', async () => {
      const registry = createDocumentActionRegistry({
        onPreview: async () => {
          throw new Error('Async preview failed');
        },
      });

      const actionData = {
        action: 'preview',

        parsedData: { data: {} },
      };

      await expect(registry.execute('preview', actionData)).rejects.toThrow('Async preview failed');
    });
  });

  describe('Base DocumentActionHandler', () => {
    it('should throw error when execute is not implemented', async () => {
      const handler = new (class extends DocumentActionHandler {})();

      await expect(handler.execute({})).rejects.toThrow(
        'execute() must be implemented by subclass'
      );
    });

    it('should validate object data', () => {
      const handler = new (class extends DocumentActionHandler {})();

      expect(handler.validate({ data: 'test' })).toBe(true);

      expect(handler.validate(null)).toBe(false);

      expect(handler.validate('string')).toBe(false);
    });
  });
});
