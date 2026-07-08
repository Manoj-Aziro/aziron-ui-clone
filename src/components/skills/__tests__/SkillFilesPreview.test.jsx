import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SkillFilesPreview } from '@/components/skills/SkillFilesPreview';

const FILES = [
  { file_path: 'SKILL.md', content: '# Entry point\nHello skill' },
  { file_path: 'scripts/run.py', content: 'print("hi")' },
];

describe('SkillFilesPreview', () => {
  it('renders the file tree and shows SKILL.md content by default', () => {
    render(<SkillFilesPreview files={FILES} rootName="my-skill" />);
    // SKILL.md shows in the tree and in the content header.
    expect(screen.getAllByText('SKILL.md').length).toBeGreaterThan(0);
    expect(screen.getByText('scripts')).toBeInTheDocument();
    // SKILL.md is the default-selected file, so its content is visible.
    expect(screen.getByText(/Hello skill/)).toBeInTheDocument();
  });

  it('switches content when another file is clicked', () => {
    render(<SkillFilesPreview files={FILES} rootName="my-skill" />);
    fireEvent.click(screen.getByText('run.py'));
    expect(screen.getByText(/print\("hi"\)/)).toBeInTheDocument();
  });

  it('renders an empty state with no files', () => {
    render(<SkillFilesPreview files={[]} rootName="empty" />);
    expect(screen.getByText(/no files/i)).toBeInTheDocument();
  });
});
