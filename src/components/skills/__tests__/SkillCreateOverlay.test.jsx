import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SkillCreateOverlay } from '@/components/skills/SkillCreateOverlay';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => {
      const translations = {
        'overlay.back': 'Back to Skills',
        'overlay.close': 'Close create skill dialog',
        'overlay.continue': 'Continue editing',
        'overlay.description': 'Start with the basics.',
        'overlay.descriptionLabel': 'Description',
        'overlay.descriptionPlaceholder': 'Automates browser-based checks.',
        'overlay.nameLabel': 'Skill name',
        'overlay.namePlaceholder': 'Browser automation',
        'overlay.title': 'Name your skill',
      };

      return translations[key] || key;
    },
  }),
}));

describe('SkillCreateOverlay', () => {
  it('shows visible close and back actions for cancelling skill creation', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(<SkillCreateOverlay open onCancel={onCancel} onSubmit={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Close create skill dialog' }));
    await user.click(screen.getByRole('button', { name: 'Back to Skills' }));

    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
