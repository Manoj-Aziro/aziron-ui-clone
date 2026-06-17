import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import CodeView from '@/components/canvas/CodeView';

// Stub lucide-react icons so we don't depend on the real SVG implementation.
vi.mock('lucide-react', () => ({
  FileCode: (props) => <svg data-testid="icon-filecode" {...props} />,
  AlertTriangle: (props) => <svg data-testid="icon-alert" {...props} />,
}));

const FILES = [
  { path: 'src/App.jsx', content: 'export default function App() {}' },
  { path: 'src/index.css', content: 'body { margin: 0; }' },
];

describe('CodeView', () => {
  it('renders the error state when filesError is provided', () => {
    const onSelect = vi.fn();
    render(
      <CodeView
        files={FILES}
        filesError="boom"
        selectedFilePath={null}
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    expect(screen.getByText(/Failed to load files: boom/)).toBeInTheDocument();
    expect(screen.getByTestId('icon-alert')).toBeInTheDocument();
    // The auto-select effect runs (hooks fire before the render-time early
    // return), so onSelect is still invoked with the first file's path even
    // though the error UI is what gets rendered.
    expect(onSelect).toHaveBeenCalledWith('src/App.jsx');
  });

  it('renders the empty state when files is an empty array', () => {
    const onSelect = vi.fn();
    render(
      <CodeView
        files={[]}
        filesError={null}
        selectedFilePath={null}
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    expect(
      screen.getByText(/No generated files yet/i),
    ).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('renders the empty state when files is null/undefined', () => {
    const onSelect = vi.fn();
    render(
      <CodeView
        files={undefined}
        filesError={null}
        selectedFilePath={null}
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    expect(screen.getByText(/No generated files yet/i)).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('auto-selects the first file when none is selected', () => {
    const onSelect = vi.fn();
    render(
      <CodeView
        files={FILES}
        filesError={null}
        selectedFilePath={null}
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('src/App.jsx');
  });

  it('does not auto-select when a file is already selected', () => {
    const onSelect = vi.fn();
    render(
      <CodeView
        files={FILES}
        filesError={null}
        selectedFilePath="src/index.css"
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    expect(onSelect).not.toHaveBeenCalled();
  });

  it('renders a button per file and shows active styling for the selected file', () => {
    const onSelect = vi.fn();
    render(
      <CodeView
        files={FILES}
        filesError={null}
        selectedFilePath="src/index.css"
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);

    const activeBtn = screen.getByText('src/index.css').closest('button');
    expect(activeBtn.className).toContain('bg-primary/10');
    expect(activeBtn.className).toContain('text-primary');

    const inactiveBtn = screen.getByText('src/App.jsx').closest('button');
    expect(inactiveBtn.className).toContain('hover:bg-muted');
    expect(inactiveBtn.className).not.toContain('bg-primary/10');
  });

  it('calls onSelect with the clicked file path', () => {
    const onSelect = vi.fn();
    render(
      <CodeView
        files={FILES}
        filesError={null}
        selectedFilePath="src/App.jsx"
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByText('src/index.css'));
    expect(onSelect).toHaveBeenCalledWith('src/index.css');
  });

  it('prefers selectedFileContent over the active file content', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <CodeView
        files={FILES}
        filesError={null}
        selectedFilePath="src/App.jsx"
        selectedFileContent="// overridden content"
        onSelect={onSelect}
      />,
    );

    const code = container.querySelector('pre code');
    expect(code).toHaveTextContent('// overridden content');
    expect(code).not.toHaveTextContent('export default function App');
  });

  it('falls back to the active file content when selectedFileContent is null', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <CodeView
        files={FILES}
        filesError={null}
        selectedFilePath="src/index.css"
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    const code = container.querySelector('pre code');
    expect(code).toHaveTextContent('body { margin: 0; }');
  });

  it('falls back to empty string when no active file and no override content', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <CodeView
        files={FILES}
        filesError={null}
        selectedFilePath="does/not/exist.js"
        selectedFileContent={null}
        onSelect={onSelect}
      />,
    );

    const code = container.querySelector('pre code');
    expect(code).toBeInTheDocument();
    expect(code.textContent).toBe('');
  });
});
