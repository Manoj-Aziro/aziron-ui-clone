import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const downloadPdfMock = vi.hoisted(() => vi.fn());

vi.mock('@/utils/download-util', () => ({
  downloadPdf: (...args) => downloadPdfMock(...args),
}));

vi.mock('@/components/chat/ChatMessageItem', () => ({
  default: ({ onDocumentDownload, onFileAttachmentClick, isStreaming, vaultKeys }) => (
    <div>
      <span data-testid="streaming-flag">{String(isStreaming)}</span>
      <span data-testid="vault-keys">{vaultKeys.join(',')}</span>
      <button
        type="button"
        onClick={() =>
          onDocumentDownload({
            data: { doc: 'A' },
            metadata: { type: 'resume', template: 'modern' },
            name: 'resume.pdf',
          })
        }
      >
        download-with-meta
      </button>
      <button
        type="button"
        onClick={() =>
          onDocumentDownload({
            data: { doc: 'B' },
            metadata: {},
            name: 'fallback.pdf',
          })
        }
      >
        download-fallback
      </button>
      <button type="button" onClick={() => onDocumentDownload({ data: { broken: true } })}>
        download-error
      </button>
      <button type="button" onClick={() => onDocumentDownload({ id: 'raw-doc', name: 'raw.pdf' })}>
        download-raw
      </button>
      <button
        type="button"
        onClick={() => onFileAttachmentClick?.({ id: 'file-1', name: 'report.pdf' })}
      >
        preview-file
      </button>
    </div>
  ),
}));

import ChatMessage from '../chat-message';

describe('ChatMessage', () => {
  beforeEach(() => {
    downloadPdfMock.mockReset();
  });

  it('passes default flags and downloads document with metadata', async () => {
    render(<ChatMessage message={{ id: 'm-1', role: 'assistant', content: 'Hello' }} />);

    expect(screen.getByTestId('streaming-flag')).toHaveTextContent('false');
    expect(screen.getByTestId('vault-keys')).toHaveTextContent('');

    fireEvent.click(screen.getByRole('button', { name: 'download-with-meta' }));

    expect(downloadPdfMock).toHaveBeenCalledWith({ doc: 'A' }, 'resume', 'modern', 'resume.pdf');
  });

  it('uses fallback type/template and catches download errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    downloadPdfMock.mockRejectedValueOnce(new Error('download failed'));

    render(
      <ChatMessage
        message={{ id: 'm-2', role: 'assistant', content: 'Hi' }}
        isStreaming
        vaultKeys={['vault_1']}
      />
    );

    expect(screen.getByTestId('streaming-flag')).toHaveTextContent('true');
    expect(screen.getByTestId('vault-keys')).toHaveTextContent('vault_1');

    fireEvent.click(screen.getByRole('button', { name: 'download-fallback' }));
    expect(downloadPdfMock).toHaveBeenCalledWith(
      { doc: 'B' },
      'resume',
      'professional',
      'fallback.pdf'
    );

    fireEvent.click(screen.getByRole('button', { name: 'download-raw' }));
    expect(downloadPdfMock).toHaveBeenCalledWith(
      { id: 'raw-doc', name: 'raw.pdf' },
      'resume',
      'professional',
      'raw.pdf'
    );

    fireEvent.click(screen.getByRole('button', { name: 'download-error' }));

    // Wait a microtask for the async handler catch to run.
    await Promise.resolve();
    expect(errorSpy).toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it('forwards sent file attachment clicks to the shared chat item', () => {
    const onFileAttachmentClick = vi.fn();

    render(
      <ChatMessage
        message={{ id: 'm-3', role: 'user', content: 'See file' }}
        onFileAttachmentClick={onFileAttachmentClick}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'preview-file' }));

    expect(onFileAttachmentClick).toHaveBeenCalledWith({ id: 'file-1', name: 'report.pdf' });
  });
});
