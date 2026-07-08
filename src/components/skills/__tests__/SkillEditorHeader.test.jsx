import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SkillEditorHeader } from '@/components/skills/SkillEditorHeader';

const translations = {
  editor: {
    backToSkills: 'Back to Skills',
    descriptionFallback: 'Draft skill bundle',
    fallbackName: 'Untitled skill',
    newRelease: 'New release',
    private: 'Private',
    public: 'Public',
    save: 'Save',
    saved: 'Saved',
    saveShortcut: 'Save shortcut Ctrl+S',
    saving: 'Saving...',
  },
};

function t(key) {
  return key.split('.').reduce((acc, part) => acc?.[part], translations) || key;
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t }),
}));

const baseProps = {
  metadata: {
    description: 'Draft skill bundle',
    name: 'Demo skill',
    visibility: 'private',
  },
  saving: false,
  saveCompletedAt: null,
  hasUnsavedChanges: false,
  canRelease: false,
  onBack: vi.fn(),
  onCreateRelease: vi.fn(),
  onMetadataChange: vi.fn(),
  onSave: vi.fn(),
};

describe('SkillEditorHeader', () => {
  it('uses one Save action and only shows Saved after a successful save', () => {
    const { rerender } = render(<SkillEditorHeader {...baseProps} />);

    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.queryByText('Update')).not.toBeInTheDocument();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();

    rerender(<SkillEditorHeader {...baseProps} saveCompletedAt={Date.now()} />);

    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();
  });
});
