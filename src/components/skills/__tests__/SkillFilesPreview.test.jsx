import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// CodeMirror doesn't render queryable text in jsdom, so stub the raw-source editor
// with a simple element that exposes the value/language it receives.
vi.mock('@/components/skills/SkillCodeEditor', () => ({
  SkillCodeEditor: ({ value, language, readOnly }) => (
    <div data-testid="code-editor" data-language={language} data-readonly={String(readOnly)}>
      {value}
    </div>
  ),
}));

import { SkillFilesPreview } from '@/components/skills/SkillFilesPreview';

const FILES = [
  { file_path: 'SKILL.md', content: '# Entry point\nHello skill' },
  { file_path: 'scripts/run.py', content: 'print("hi")' },
];

describe('SkillFilesPreview', () => {
  it('renders the tree, the default file header, badge and markdown toggle', () => {
    render(<SkillFilesPreview files={FILES} rootName="my-skill" />);
    expect(screen.getByText('scripts')).toBeInTheDocument();
    // SKILL.md is the default file — shows in the tree and the header.
    expect(screen.getAllByText('SKILL.md').length).toBeGreaterThan(0);
    expect(screen.getByText('markdown')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview' })).toBeInTheDocument();
  });

  it('shows the raw source read-only by default', () => {
    render(<SkillFilesPreview files={FILES} rootName="my-skill" />);
    const editor = screen.getByTestId('code-editor');
    expect(editor).toHaveAttribute('data-readonly', 'true');
    expect(editor).toHaveTextContent('Hello skill');
  });

  it('renders the markdown when switched to Rendered mode', () => {
    render(<SkillFilesPreview files={FILES} rootName="my-skill" />);
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByText('Entry point')).toBeInTheDocument();
    expect(screen.getByText(/Hello skill/)).toBeInTheDocument();
  });

  it('switches header/badge and hides the toggle for a non-markdown file', () => {
    render(<SkillFilesPreview files={FILES} rootName="my-skill" />);
    fireEvent.click(screen.getByText('run.py'));
    expect(screen.getAllByText('run.py').length).toBeGreaterThan(0);
    expect(screen.getByText('python')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Preview' })).not.toBeInTheDocument();
    expect(screen.getByTestId('code-editor')).toHaveTextContent('print("hi")');
  });

  it('renders an empty state with no files', () => {
    render(<SkillFilesPreview files={[]} rootName="empty" />);
    expect(screen.getByText(/no files/i)).toBeInTheDocument();
  });
});
