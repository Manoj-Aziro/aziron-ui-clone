import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import UploadedFilesStrip from '../uploaded-files-strip';

const mocks = vi.hoisted(() => ({
  fileRegistryGet: vi.fn(),
  thumbnailProps: [],
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: {
    get: (...args) => mocks.fileRegistryGet(...args),
  },
}));

vi.mock('@/components/agent/FilePreviewThumbnail', () => ({
  default: (props) => {
    mocks.thumbnailProps.push(props);
    return (
      <button type="button" data-testid="file-thumbnail" onClick={props.onRemove}>
        {props.fileObj.name}
      </button>
    );
  },
}));

describe('UploadedFilesStrip', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.thumbnailProps = [];
  });

  it('passes the registered File into the shared agent preview thumbnail', () => {
    const storedFile = new File(['pdf body'], 'report.pdf', { type: 'application/pdf' });
    mocks.fileRegistryGet.mockReturnValue(storedFile);

    const fileObj = {
      id: 'file-1',
      name: 'report.pdf',
      size: 2048,
      type: 'application/pdf',
      status: 'completed',
      progress: 100,
      fileRefId: 'ref-1',
    };

    render(<UploadedFilesStrip files={[fileObj]} onRemoveFile={vi.fn()} onClearAll={vi.fn()} />);

    expect(mocks.fileRegistryGet).toHaveBeenCalledWith('ref-1');
    expect(mocks.thumbnailProps[0]).toMatchObject({
      file: storedFile,
      fileObj,
    });
    expect(screen.getByText('report.pdf is ready')).toBeInTheDocument();
  });

  it('wires shared thumbnail removal and clear-all actions', () => {
    const onRemoveFile = vi.fn();
    const onClearAll = vi.fn();

    render(
      <UploadedFilesStrip
        files={[
          {
            id: 'file-1',
            name: 'notes.txt',
            size: 1024,
            type: 'text/plain',
            status: 'completed',
            progress: 100,
          },
        ]}
        onRemoveFile={onRemoveFile}
        onClearAll={onClearAll}
      />
    );

    fireEvent.click(screen.getByTestId('file-thumbnail'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));

    expect(onRemoveFile).toHaveBeenCalledWith('file-1');
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });
});
