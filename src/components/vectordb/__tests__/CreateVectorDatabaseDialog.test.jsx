import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { CreateVectorDatabaseDialog } from '../CreateVectorDatabaseDialog';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
}));

vi.mock('@/constants', () => ({
  MAX_FILE_SIZE_MB: 5,
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    post: (...args) => mocks.post(...args),
  },
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogTitle: ({ children, ...props }) => <h2 {...props}>{children}</h2>,
  DialogDescription: ({ children, ...props }) => <p {...props}>{children}</p>,
  DialogFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/label', () => ({
  Label: ({ children, ...props }) => <label {...props}>{children}</label>,
}));

vi.mock('@/components/ui/textarea', () => ({
  Textarea: (props) => <textarea {...props} />,
}));

describe('CreateVectorDatabaseDialog', () => {
  const originalRandom = Math.random;

  beforeEach(() => {
    vi.clearAllMocks();
    Math.random = vi.fn(() => 0.5);
  });

  afterAll(() => {
    Math.random = originalRandom;
  });

  it('renders dialog and validates required fields', async () => {
    render(<CreateVectorDatabaseDialog open onOpenChange={vi.fn()} onDatabaseCreated={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByText('Database name is required.')).toBeInTheDocument();
    expect(screen.getByText('Description is required.')).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('creates database without files and calls onDatabaseCreated', async () => {
    const onDatabaseCreated = vi.fn();
    const onOpenChange = vi.fn();

    mocks.post.mockResolvedValueOnce({
      data: {
        data: {
          id: 'db-1',
          collection_name: 'remote_collection',
        },
      },
    });

    render(
      <CreateVectorDatabaseDialog
        open
        onOpenChange={onOpenChange}
        onDatabaseCreated={onDatabaseCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), {
      target: { value: ' Customer Support KB ' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: ' Important docs ' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/vectordb', {
        name: 'Customer Support KB',
        description: 'Important docs',
        provider: 'qdrant',
        collection: 'customer_support_kb_5500000000',
      });
    });

    expect(onDatabaseCreated).toHaveBeenCalledWith({
      databaseId: 'db-1',
      createdDatabase: { id: 'db-1', collection_name: 'remote_collection' },
      collectionName: 'remote_collection',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('uploads selected files after database creation', async () => {
    mocks.post
      .mockResolvedValueOnce({
        data: {
          data: {
            id: 'db-upload',
            collection: 'col_upload',
          },
        },
      })
      .mockResolvedValue({ data: { ok: true } });

    render(<CreateVectorDatabaseDialog open onOpenChange={vi.fn()} onDatabaseCreated={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'Docs' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Desc' } });

    const firstFile = new File(['a'], 'a.txt', { type: 'text/plain' });
    const secondFile = new File(['b'], 'b.csv', { type: 'text/csv' });

    fireEvent.change(screen.getByLabelText('Upload Files'), {
      target: { files: [firstFile, secondFile] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledTimes(3);
    });

    expect(mocks.post).toHaveBeenNthCalledWith(
      2,
      '/api/v1/vectordb/db-upload/upload',
      expect.any(FormData),
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    expect(mocks.post).toHaveBeenNthCalledWith(
      3,
      '/api/v1/vectordb/db-upload/upload',
      expect.any(FormData),
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
  });

  it('shows file size validation error and keeps files empty', async () => {
    render(<CreateVectorDatabaseDialog open onOpenChange={vi.fn()} onDatabaseCreated={vi.fn()} />);

    const oversized = new File(['oversize'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversized, 'size', { value: 6 * 1024 * 1024 });

    fireEvent.change(screen.getByLabelText('Upload Files'), {
      target: { files: [oversized] },
    });

    expect(await screen.findByText('File "big.pdf" exceeds 5MB size limit.')).toBeInTheDocument();
    expect(screen.queryByText('big.pdf')).not.toBeInTheDocument();
  });

  it('shows file type validation error', async () => {
    render(<CreateVectorDatabaseDialog open onOpenChange={vi.fn()} onDatabaseCreated={vi.fn()} />);

    const invalid = new File(['x'], 'x.json', { type: 'application/json' });

    fireEvent.change(screen.getByLabelText('Upload Files'), {
      target: { files: [invalid] },
    });

    expect(
      await screen.findByText('Invalid file type. Allowed: PDF, TXT, CSV, Excel, DOC/DOCX')
    ).toBeInTheDocument();
  });

  it('blocks submit when file error exists', async () => {
    render(<CreateVectorDatabaseDialog open onOpenChange={vi.fn()} onDatabaseCreated={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'Docs' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Desc' } });

    const invalid = new File(['x'], 'x.json', { type: 'application/json' });
    fireEvent.change(screen.getByLabelText('Upload Files'), {
      target: { files: [invalid] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(
      await screen.findByText('Invalid file type. Allowed: PDF, TXT, CSV, Excel, DOC/DOCX')
    ).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('handles create failure without closing or firing success callback', async () => {
    const onDatabaseCreated = vi.fn();
    const onOpenChange = vi.fn();

    mocks.post.mockRejectedValueOnce({
      response: {
        data: {
          message: 'backend create failed',
        },
      },
    });

    render(
      <CreateVectorDatabaseDialog
        open
        onOpenChange={onOpenChange}
        onDatabaseCreated={onDatabaseCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'Docs' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Desc' } });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledTimes(1);
    });
    expect(onDatabaseCreated).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument();
  });

  it('handles non-string error payload and keeps dialog open', async () => {
    const onDatabaseCreated = vi.fn();
    const onOpenChange = vi.fn();

    mocks.post.mockRejectedValueOnce({
      response: {
        data: {
          message: { code: 'unexpected' },
        },
      },
    });

    render(
      <CreateVectorDatabaseDialog
        open
        onOpenChange={onOpenChange}
        onDatabaseCreated={onDatabaseCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'Docs' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Desc' } });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledTimes(1);
    });
    expect(onDatabaseCreated).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('keeps pending upload info after upload failure and retries without re-creating DB', async () => {
    const uploadedFile = new File(['x'], 'retry.txt', { type: 'text/plain' });
    const onDatabaseCreated = vi.fn();

    mocks.post
      .mockResolvedValueOnce({
        data: {
          data: {
            id: 'db-retry',
            collection: 'retry_collection',
          },
        },
      })
      .mockRejectedValueOnce({ message: 'upload failed once' })
      .mockResolvedValueOnce({ data: { ok: true } });

    render(
      <CreateVectorDatabaseDialog
        open
        onOpenChange={vi.fn()}
        onDatabaseCreated={onDatabaseCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'Retry DB' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Retry Desc' } });
    fireEvent.change(screen.getByLabelText('Upload Files'), {
      target: { files: [uploadedFile] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledTimes(2);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledTimes(3);
    });

    expect(mocks.post).toHaveBeenCalledTimes(3);
    expect(mocks.post).toHaveBeenNthCalledWith(
      1,
      '/api/v1/vectordb',
      expect.objectContaining({ name: 'Retry DB' })
    );
    expect(mocks.post).toHaveBeenNthCalledWith(
      2,
      '/api/v1/vectordb/db-retry/upload',
      expect.any(FormData),
      expect.any(Object)
    );
    expect(mocks.post).toHaveBeenNthCalledWith(
      3,
      '/api/v1/vectordb/db-retry/upload',
      expect.any(FormData),
      expect.any(Object)
    );

    expect(onDatabaseCreated).toHaveBeenCalledWith({
      databaseId: 'db-retry',
      createdDatabase: null,
      collectionName: 'retry_collection',
    });
  });

  it('handles missing database id response without success callback', async () => {
    const onDatabaseCreated = vi.fn();
    const onOpenChange = vi.fn();

    mocks.post.mockResolvedValueOnce({
      data: {
        data: {
          collection: 'missing-id-col',
        },
      },
    });

    render(
      <CreateVectorDatabaseDialog
        open
        onOpenChange={onOpenChange}
        onDatabaseCreated={onDatabaseCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'Docs' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Desc' } });

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledTimes(1);
    });
    expect(onDatabaseCreated).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('resets state when dialog closes and reopens', () => {
    const { rerender } = render(
      <CreateVectorDatabaseDialog open onOpenChange={vi.fn()} onDatabaseCreated={vi.fn()} />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'Temp Name' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Temp Desc' } });

    rerender(
      <CreateVectorDatabaseDialog open={false} onOpenChange={vi.fn()} onDatabaseCreated={vi.fn()} />
    );
    rerender(
      <CreateVectorDatabaseDialog open onOpenChange={vi.fn()} onDatabaseCreated={vi.fn()} />
    );

    expect(screen.getByLabelText('Database Name')).toHaveValue('');
    expect(screen.getByLabelText('Description')).toHaveValue('');
  });

  it('closes dialog from cancel button', () => {
    const onOpenChange = vi.fn();

    render(
      <CreateVectorDatabaseDialog open onOpenChange={onOpenChange} onDatabaseCreated={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('uses collection slug fallback when name has no alphanumeric characters', async () => {
    const onDatabaseCreated = vi.fn();

    mocks.post.mockResolvedValueOnce({
      data: {
        data: {
          id: 'db-fallback',
          collection_name: 'server-collection',
        },
      },
    });

    render(
      <CreateVectorDatabaseDialog
        open
        onOpenChange={vi.fn()}
        onDatabaseCreated={onDatabaseCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: '!!!' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Desc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/v1/vectordb', {
        name: '!!!',
        description: 'Desc',
        provider: 'qdrant',
        collection: 'collection_5500000000',
      });
    });

    expect(onDatabaseCreated).toHaveBeenCalled();
  });

  it('falls back to generated collection name when API does not return collection fields', async () => {
    const onDatabaseCreated = vi.fn();

    mocks.post.mockResolvedValueOnce({
      data: {
        data: {
          id: 'db-no-collection',
        },
      },
    });

    render(
      <CreateVectorDatabaseDialog
        open
        onOpenChange={vi.fn()}
        onDatabaseCreated={onDatabaseCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'My Docs' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Desc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(onDatabaseCreated).toHaveBeenCalledWith({
        databaseId: 'db-no-collection',
        createdDatabase: { id: 'db-no-collection' },
        collectionName: 'my_docs_5500000000',
      });
    });
  });

  it('uses generic fallback message when error has no response or message', async () => {
    const onDatabaseCreated = vi.fn();
    const onOpenChange = vi.fn();

    mocks.post.mockRejectedValueOnce({});

    render(
      <CreateVectorDatabaseDialog
        open
        onOpenChange={onOpenChange}
        onDatabaseCreated={onDatabaseCreated}
      />
    );

    fireEvent.change(screen.getByLabelText('Database Name'), { target: { value: 'Docs' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Desc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledTimes(1);
    });
    expect(onDatabaseCreated).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
