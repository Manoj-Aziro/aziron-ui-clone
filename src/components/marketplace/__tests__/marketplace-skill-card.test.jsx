import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MarketplaceSkillCard } from '../marketplace-skill-card';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => {
      const map = {
        'skillCard.untitled': 'Untitled Skill',
        'skillCard.skill': 'Skill',
        'skillCard.draft': 'Draft',
        'skillCard.by': `by ${options?.author || 'author'}`,
        'skillCard.source': 'Aziron-owned skill',
        'skillCard.noDescription': 'No description provided',
        'skillCard.unknownCategory': 'Uncategorized',
        'skillCard.skillUpdated': `Updated ${options?.date || ''}`,
        'skillCard.directory': 'Skills directory',
        'skillCard.setupRequired': 'Setup',
        'skillCard.tailored': 'Tailored',
      };
      return map[key] || key;
    },
  }),
}));

vi.mock('@/components/marketplace/target-icon-stack', () => ({
  TargetIconStack: () => <span data-testid="target-icon-stack" />,
}));

vi.mock('@/lib/sdlc-stages', () => ({
  getStage: () => ({ label: 'Plan & Design' }),
  stageForCategory: () => 'plan',
}));

describe('MarketplaceSkillCard', () => {
  it('limits long descriptions to three lines', () => {
    render(
      <MarketplaceSkillCard
        skill={{
          id: 'skill-1',
          name: 'Development Review Agent',
          description:
            'Independently review an implemented Aziron change for specification coverage, correctness, security, maintainability, regressions, test adequacy, and operational risk.',
          category: 'agentic-development',
          tags: ['review', 'quality', 'security'],
          targets: ['codex'],
          version: '1.0.0',
          updatedAt: '2026-07-15T00:00:00Z',
        }}
      />
    );

    const description = screen.getByText(/Independently review/).closest('p');

    expect(description).toHaveClass('line-clamp-3');
    expect(description).toHaveClass('max-h-[3.75rem]');
    expect(description).toHaveClass('overflow-hidden');
    expect(description).toHaveClass('[-webkit-line-clamp:3]');
  });
});
