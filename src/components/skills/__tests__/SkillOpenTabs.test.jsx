import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SkillOpenTabs } from '@/components/skills/SkillOpenTabs';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, values = {}) => (key === 'tabs.close' ? `Close ${values.name}` : key),
  }),
}));

describe('SkillOpenTabs', () => {
  it('keeps open file tabs horizontally scrollable instead of shrinking hidden tabs away', () => {
    const openFiles = Array.from({ length: 8 }, (_, index) => ({
      path: `folder/file-${index}.md`,
      content: '',
    }));

    const { container } = render(
      <SkillOpenTabs
        openFiles={openFiles}
        activePath="folder/file-0.md"
        dirtyPaths={new Set()}
        onSelectFile={vi.fn()}
        onCloseFile={vi.fn()}
      />
    );

    expect(container.firstChild).toHaveClass('overflow-x-auto');
    expect(screen.getByText('file-7.md').closest('[role="button"]')).toHaveClass('shrink-0');
  });

  it('scrolls hidden open file tabs with a vertical mouse wheel', () => {
    const openFiles = Array.from({ length: 8 }, (_, index) => ({
      path: `folder/file-${index}.md`,
      content: '',
    }));

    const { container } = render(
      <SkillOpenTabs
        openFiles={openFiles}
        activePath="folder/file-0.md"
        dirtyPaths={new Set()}
        onSelectFile={vi.fn()}
        onCloseFile={vi.fn()}
      />
    );
    const tabList = container.firstChild;

    Object.defineProperty(tabList, 'clientWidth', { configurable: true, value: 300 });
    Object.defineProperty(tabList, 'scrollWidth', { configurable: true, value: 900 });

    fireEvent.wheel(tabList, { deltaY: 120 });
    expect(tabList.scrollLeft).toBe(120);
  });
});
