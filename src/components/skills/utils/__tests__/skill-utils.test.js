import { describe, expect, it } from 'vitest';

import {
  buildSkillFileTree,
  deleteTreePath,
  renameTreePath,
} from '@/components/skills/utils/skillFileTree';
import {
  normalizeSkillsListResponse,
  normalizeSkillVersionsResponse,
} from '@/components/skills/utils/skillNormalizers';
import {
  inferSkillSlug,
  slugifySkillName,
  stripSkillRoot,
  toApiFilePath,
} from '@/components/skills/utils/skillPaths';
import { hasSkillMarkdown, isValidReleaseVersion } from '@/components/skills/utils/skillValidation';

describe('skill path utilities', () => {
  it('derives slugs and converts between UI-relative and API-rooted paths', () => {
    expect(slugifySkillName('Playwright Browser Skill')).toBe('playwright-browser-skill');
    expect(stripSkillRoot('playwright/SKILL.md', 'playwright')).toBe('SKILL.md');
    expect(toApiFilePath('scripts/run.sh', 'playwright')).toBe('playwright/scripts/run.sh');
    expect(inferSkillSlug({ name: 'Fallback' }, [{ file_path: 'browser/SKILL.md' }])).toBe(
      'browser'
    );
  });
});

describe('skill normalizers', () => {
  it('normalizes list payloads and strips the slug root from draft files', () => {
    const result = normalizeSkillsListResponse(
      {
        data: {
          items: [
            {
              id: 'sk-1',
              slug: 'playwright',
              name: 'Playwright',
              visibility: 'public',
              latest_version: '1.0.0',
              files: [{ file_path: 'playwright/SKILL.md', content: '# Playwright' }],
            },
          ],
          metadata: { total_items: 3, limit: 20, offset: 0 },
        },
      },
      { limit: 20, offset: 0 }
    );

    expect(result.metadata.total_items).toBe(3);
    expect(result.items[0]).toMatchObject({
      id: 'sk-1',
      slug: 'playwright',
      name: 'Playwright',
      latest_version: '1.0.0',
    });
    expect(result.items[0].files[0].path).toBe('SKILL.md');
  });

  it('normalizes version payloads from multiple response shapes', () => {
    expect(
      normalizeSkillVersionsResponse({
        data: { versions: [{ version_number: '1.0.0', sha_256: 'abc' }] },
      })
    ).toEqual([
      expect.objectContaining({
        version: '1.0.0',
        sha256: 'abc',
      }),
    ]);
  });
});

describe('skill file tree utilities', () => {
  const files = [
    { path: 'SKILL.md', content: '' },
    { path: 'scripts/run.sh', content: '' },
    { path: 'scripts/helpers/setup.sh', content: '' },
  ];

  it('builds a nested folder hierarchy from file paths', () => {
    const tree = buildSkillFileTree({ files, rootName: 'playwright' });

    expect(tree.name).toBe('playwright');
    expect(tree.children.map((node) => node.name)).toEqual(['scripts', 'SKILL.md']);
    expect(tree.children[0].children.map((node) => node.name)).toContain('helpers');
  });

  it('renames and deletes folders while preserving SKILL.md', () => {
    const renamed = renameTreePath({
      files,
      folders: [],
      oldPath: 'scripts',
      nextPath: 'bin',
      type: 'folder',
    });

    expect(renamed.files.map((file) => file.path)).toContain('bin/run.sh');

    const deleted = deleteTreePath({
      files: renamed.files,
      folders: [],
      path: 'bin',
      type: 'folder',
    });

    expect(deleted.files).toEqual([{ path: 'SKILL.md', content: '' }]);
    expect(hasSkillMarkdown(deleted.files)).toBe(true);
  });
});

describe('skill validation', () => {
  it('requires semver releases', () => {
    expect(isValidReleaseVersion('1.2.3')).toBe(true);
    expect(isValidReleaseVersion('v1.2.3')).toBe(false);
  });
});
