import { describe, expect, it } from 'vitest';

import {
  groupSkillImportFiles,
  isRecoverableSkillSlugConflict,
  parseSkillMarkdownFrontmatter,
  prepareSkillImportItems,
  readDroppedFolders,
  SKILL_BULK_IMPORT_REASON,
  SKILL_BULK_IMPORT_STATUS,
} from '@/components/skills/utils/skillBulkImport';

const fileWithPath = (path, content = 'content') => ({
  name: path.split('/').pop(),
  text: () => Promise.resolve(content),
  webkitRelativePath: path,
});

describe('skill bulk import utilities', () => {
  it('groups selected folder files by skill folder below the selected root', () => {
    const groups = groupSkillImportFiles([
      fileWithPath('skills/a11y-audit-to-pr/SKILL.md'),
      fileWithPath('skills/a11y-audit-to-pr/scripts/run.sh'),
      fileWithPath('skills/senior-frontend-developer/SKILL.md'),
      fileWithPath('skills/.DS_Store'),
      fileWithPath('skills/a11y-audit-to-pr/node_modules/pkg/index.js'),
    ]);

    expect(groups).toEqual([
      {
        folderName: 'a11y-audit-to-pr',
        files: [
          expect.objectContaining({ relativePath: 'scripts/run.sh' }),
          expect.objectContaining({ relativePath: 'SKILL.md' }),
        ],
      },
      {
        folderName: 'senior-frontend-developer',
        files: [expect.objectContaining({ relativePath: 'SKILL.md' })],
      },
    ]);
  });

  it('treats a directly selected skill folder as one skill', () => {
    const groups = groupSkillImportFiles([
      fileWithPath('a11y-audit-to-pr/SKILL.md'),
      fileWithPath('a11y-audit-to-pr/scripts/run.sh'),
      fileWithPath('a11y-audit-to-pr/references/checklist.md'),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].folderName).toBe('a11y-audit-to-pr');
    expect(groups[0].files).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ relativePath: 'SKILL.md' }),
        expect.objectContaining({ relativePath: 'scripts/run.sh' }),
        expect.objectContaining({ relativePath: 'references/checklist.md' }),
      ])
    );
  });

  it('parses only name and description from top-level SKILL.md frontmatter', () => {
    const parsed = parseSkillMarkdownFrontmatter(`---
name: senior-frontend-developer
description: Use for Aziron UI frontend work.
---

# Senior Frontend Developer`);

    expect(parsed).toEqual({
      metadata: {
        name: 'senior-frontend-developer',
        description: 'Use for Aziron UI frontend work.',
      },
      reason: null,
    });
  });

  it('parses frontmatter that contains nested YAML blocks and list items', () => {
    const parsed = parseSkillMarkdownFrontmatter(`---
name: "Secret Leak Response"
description: "Detect committed secrets and drive rotation."
version: "1.0.0"
targets: ["claude", "codex"]
tags: ["secrets", "gitleaks"]
prerequisites:
  - id: "gitleaks"
    label: "gitleaks installed"
    check:
      kind: "binary"
      value: "gitleaks"
    severity: "warn"
  - id: "git-repo"
    label: "Inside a git repository"
    severity: "block"
---`);

    expect(parsed).toEqual({
      metadata: expect.objectContaining({
        name: 'Secret Leak Response',
        description: 'Detect committed secrets and drive rotation.',
      }),
      reason: null,
    });
  });

  it('does not fall back to markdown headings or body paragraphs', () => {
    const parsed = parseSkillMarkdownFrontmatter(`# Senior Frontend Developer

Use for Aziron UI frontend work.`);

    expect(parsed.reason).toBe(SKILL_BULK_IMPORT_REASON.MISSING_FRONTMATTER);
  });

  it('skips folders missing required SKILL.md metadata', async () => {
    const items = await prepareSkillImportItems([
      fileWithPath(
        'skills/bad-skill/SKILL.md',
        `---
name: bad-skill
---

# Bad Skill`
      ),
    ]);

    expect(items).toEqual([
      expect.objectContaining({
        folderName: 'bad-skill',
        reason: SKILL_BULK_IMPORT_REASON.MISSING_DESCRIPTION,
        status: SKILL_BULK_IMPORT_STATUS.SKIPPED,
      }),
    ]);
  });

  it('builds create payloads for valid text skill folders', async () => {
    const items = await prepareSkillImportItems([
      fileWithPath(
        'a11y-audit-to-pr/SKILL.md',
        `---
name: a11y-audit-to-pr
description: Use for accessibility audits.
---

# A11y Audit`
      ),
      fileWithPath('a11y-audit-to-pr/scripts/run.sh', '#!/usr/bin/env bash\nnpm test\n'),
    ]);

    expect(items).toEqual([
      expect.objectContaining({
        description: 'Use for accessibility audits.',
        fileCount: 2,
        name: 'a11y-audit-to-pr',
        slug: 'a11y-audit-to-pr',
        status: SKILL_BULK_IMPORT_STATUS.READY,
      }),
    ]);
    expect(items[0].payload).toMatchObject({
      name: 'a11y-audit-to-pr',
      slug: 'a11y-audit-to-pr',
      visibility: 'private',
      files: [
        {
          file_path: 'a11y-audit-to-pr/scripts/run.sh',
          is_executable: true,
        },
        {
          file_path: 'a11y-audit-to-pr/SKILL.md',
          is_executable: false,
        },
      ],
    });
  });

  it('skips duplicate slugs after name normalization', async () => {
    const items = await prepareSkillImportItems([
      fileWithPath(
        'skills/one/SKILL.md',
        `---
name: Shared Skill
description: First skill.
---`
      ),
      fileWithPath(
        'skills/two/SKILL.md',
        `---
name: Shared Skill
description: Second skill.
---`
      ),
    ]);

    expect(items[0].status).toBe(SKILL_BULK_IMPORT_STATUS.READY);
    expect(items[1]).toEqual(
      expect.objectContaining({
        reason: SKILL_BULK_IMPORT_REASON.DUPLICATE_SLUG,
        status: SKILL_BULK_IMPORT_STATUS.SKIPPED,
      })
    );
  });

  it('skips a skill when a selected file looks binary', async () => {
    const items = await prepareSkillImportItems([
      fileWithPath(
        'skills/binary-skill/SKILL.md',
        `---
name: binary-skill
description: Includes a binary file.
---`
      ),
      fileWithPath('skills/binary-skill/image.png', 'abc\u0000def'),
    ]);

    expect(items).toEqual([
      expect.objectContaining({
        reason: SKILL_BULK_IMPORT_REASON.BINARY_FILE,
        status: SKILL_BULK_IMPORT_STATUS.SKIPPED,
      }),
    ]);
  });

  it('reads dropped folder entries into file-like objects with relativePath', async () => {
    const makeFileEntry = (name, content, _path) => ({
      isFile: true,
      isDirectory: false,
      name,
      file: (resolve) => resolve({ name, text: () => Promise.resolve(content) }),
    });

    const makeFileSystemEntry = (folderName, fileEntries) => ({
      isFile: false,
      isDirectory: true,
      name: folderName,
      createReader: () => {
        let called = false;
        return {
          readEntries: (resolve) => {
            if (called) return resolve([]);
            called = true;
            resolve(fileEntries);
          },
        };
      },
    });

    const skillEntry = makeFileSystemEntry('my-skill', [
      makeFileEntry('SKILL.md', '# content', 'my-skill/SKILL.md'),
      makeFileEntry('run.sh', '#!/bin/bash', 'my-skill/run.sh'),
    ]);

    const dataTransfer = {
      items: [
        {
          webkitGetAsEntry: () => skillEntry,
        },
      ],
    };

    const files = await readDroppedFolders(dataTransfer);

    expect(files).toEqual([
      expect.objectContaining({ relativePath: 'my-skill/SKILL.md', name: 'SKILL.md' }),
      expect.objectContaining({ relativePath: 'my-skill/run.sh', name: 'run.sh' }),
    ]);
    expect(typeof files[0].text).toBe('function');
  });

  it('returns empty array when dataTransfer has no items', async () => {
    expect(await readDroppedFolders({})).toEqual([]);
    expect(await readDroppedFolders(null)).toEqual([]);
  });

  it('throws when items exist but webkitGetAsEntry is unavailable', async () => {
    const dataTransfer = { items: [{ getAsFile: () => null }] };
    await expect(readDroppedFolders(dataTransfer)).rejects.toThrow();
  });

  it('only treats the documented slug conflict response as recoverable', () => {
    expect(
      isRecoverableSkillSlugConflict({
        response: {
          status: 409,
          data: { error: 'slug already taken in this organization' },
        },
      })
    ).toBe(true);

    expect(
      isRecoverableSkillSlugConflict({
        response: {
          status: 409,
          data: { error: 'another conflict' },
        },
      })
    ).toBe(false);

    expect(
      isRecoverableSkillSlugConflict({
        response: {
          status: 500,
          data: { error: 'slug already taken in this organization' },
        },
      })
    ).toBe(false);
  });
});
