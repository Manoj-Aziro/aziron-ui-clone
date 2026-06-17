import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import CodeView from '../CodeView';

describe('CodeView', () => {
  it('renders an error state when filesError is set', () => {
    const { getByText } = render(
      <CodeView files={[]} filesError="boom" selectedFilePath={null} onSelect={vi.fn()} />
    );
    expect(getByText(/Failed to load files: boom/)).toBeInTheDocument();
  });

  it('renders an empty state when there are no files', () => {
    const { getByText } = render(
      <CodeView files={[]} filesError={null} selectedFilePath={null} onSelect={vi.fn()} />
    );
    expect(getByText(/No generated files yet/)).toBeInTheDocument();
  });

  it('auto-selects the first file when none selected', () => {
    const onSelect = vi.fn();
    render(
      <CodeView
        files={[{ path: 'src/a.js', content: 'a' }]}
        filesError={null}
        selectedFilePath={null}
        onSelect={onSelect}
      />
    );
    expect(onSelect).toHaveBeenCalledWith('src/a.js');
  });

  it('renders the file list and active file content', () => {
    const files = [
      { path: 'src/a.js', content: 'const a = 1;' },
      { path: 'src/b.js', content: 'const b = 2;' },
    ];
    const { getByText } = render(
      <CodeView
        files={files}
        filesError={null}
        selectedFilePath="src/a.js"
        selectedFileContent={null}
        onSelect={vi.fn()}
      />
    );
    expect(getByText('src/a.js')).toBeInTheDocument();
    expect(getByText('const a = 1;')).toBeInTheDocument();
  });

  it('selects a file on click and prefers selectedFileContent', () => {
    const onSelect = vi.fn();
    const files = [{ path: 'src/a.js', content: 'fallback' }];
    const { getByText } = render(
      <CodeView
        files={files}
        filesError={null}
        selectedFilePath="src/a.js"
        selectedFileContent="live content"
        onSelect={onSelect}
      />
    );
    expect(getByText('live content')).toBeInTheDocument();
    fireEvent.click(getByText('src/a.js'));
    expect(onSelect).toHaveBeenCalledWith('src/a.js');
  });
});
