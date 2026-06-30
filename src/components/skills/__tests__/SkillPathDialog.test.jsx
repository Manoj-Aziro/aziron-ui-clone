import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SkillPathDialog } from '@/components/skills/SkillPathDialog';

const translations = {
  'pathDialog.newFileTitle': 'New file',
  'pathDialog.newFolderTitle': 'New folder',
  'pathDialog.renameTitle': 'Rename',
  'pathDialog.fileLabel': 'File path',
  'pathDialog.folderLabel': 'Folder path',
  'pathDialog.filePathPlaceholder': 'scripts/run.sh',
  'pathDialog.folderPathPlaceholder': 'scripts',
  'pathDialog.cancel': 'Cancel',
  'pathDialog.create': 'Create',
  'pathDialog.rename': 'Rename',
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => translations[key] || key,
  }),
}));

const renderDialog = (mode) =>
  render(<SkillPathDialog open mode={mode} error="" onOpenChange={vi.fn()} onSubmit={vi.fn()} />);

describe('SkillPathDialog', () => {
  it('keeps the new folder dialog copy to a single prompt with a folder placeholder', () => {
    renderDialog('folder');

    expect(screen.getByRole('heading', { name: 'New folder' })).toBeInTheDocument();
    expect(screen.getAllByText('Folder path')).toHaveLength(1);
    expect(screen.getByLabelText('Folder path')).toHaveAttribute('placeholder', 'scripts');
  });

  it('keeps the file dialog example as a file path', () => {
    renderDialog('file');

    expect(screen.getByLabelText('File path')).toHaveAttribute('placeholder', 'scripts/run.sh');
  });
});
