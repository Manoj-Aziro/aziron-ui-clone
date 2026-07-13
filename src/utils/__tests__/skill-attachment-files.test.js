import { describe, expect, it } from 'vitest';

import {
  buildSkillAttachmentFiles,
  filterSkillAttachmentFiles,
  isAzironSkillMarkdownPath,
  isSkillMarkdownVariantPath,
  normalizeSkillAttachmentFile,
} from '../skill-attachment-files';

describe('skill-attachment-files', () => {
  it('normalizes supported file path and content shapes', () => {
    expect(normalizeSkillAttachmentFile({ filePath: 'skill/SKILL.md', body: '# Body' })).toEqual({
      file_path: 'skill/SKILL.md',
      content: '# Body',
    });
    expect(normalizeSkillAttachmentFile({})).toBeNull();
  });

  it('detects skill markdown variants by basename', () => {
    expect(isSkillMarkdownVariantPath('skills/demo/SKILL.md')).toBe(true);
    expect(isSkillMarkdownVariantPath('skills/demo/SKILL.codex.md')).toBe(true);
    expect(isSkillMarkdownVariantPath('skills/demo/README.md')).toBe(false);
    expect(isAzironSkillMarkdownPath('skills/demo/SKILL.aziron.md')).toBe(true);
  });

  it('prefers SKILL.aziron.md and keeps all non-entrypoint files', () => {
    expect(
      filterSkillAttachmentFiles([
        { file_path: 'skills/demo/SKILL.md', content: '# Generic' },
        { file_path: 'skills/demo/SKILL.claude.md', content: '# Claude' },
        { file_path: 'skills/demo/SKILL.aziron.md', content: '# Aziron' },
        { file_path: 'skills/demo/scripts/run.py', content: 'print("ok")' },
        { file_path: 'skills/demo/README.md', content: '# Readme' },
      ])
    ).toEqual([
      { file_path: 'skills/demo/SKILL.aziron.md', content: '# Aziron' },
      { file_path: 'skills/demo/scripts/run.py', content: 'print("ok")' },
      { file_path: 'skills/demo/README.md', content: '# Readme' },
    ]);
  });

  it('keeps SKILL.md variants unchanged when no Aziron version is present', () => {
    expect(
      filterSkillAttachmentFiles([
        { file_path: 'skills/demo/SKILL.md', content: '# Generic' },
        { file_path: 'skills/demo/SKILL.codex.md', content: '# Codex' },
      ])
    ).toEqual([
      { file_path: 'skills/demo/SKILL.md', content: '# Generic' },
      { file_path: 'skills/demo/SKILL.codex.md', content: '# Codex' },
    ]);
  });

  it('only filters sibling SKILL.md variants for the skill that has SKILL.aziron.md', () => {
    expect(
      filterSkillAttachmentFiles([
        { file_path: 'skills/one/SKILL.md', content: '# Generic one' },
        { file_path: 'skills/one/SKILL.aziron.md', content: '# Aziron one' },
        { file_path: 'skills/two/SKILL.md', content: '# Generic two' },
      ])
    ).toEqual([
      { file_path: 'skills/one/SKILL.aziron.md', content: '# Aziron one' },
      { file_path: 'skills/two/SKILL.md', content: '# Generic two' },
    ]);
  });

  it('filters per selected skill before flattening top-level file names', () => {
    expect(
      buildSkillAttachmentFiles([
        {
          files: [
            { path: 'SKILL.md', content: '# Generic one' },
            { path: 'SKILL.aziron.md', content: '# Aziron one' },
          ],
        },
        {
          files: [{ path: 'SKILL.md', content: '# Generic two' }],
        },
      ])
    ).toEqual([
      { file_path: 'SKILL.aziron.md', content: '# Aziron one' },
      { file_path: 'SKILL.md', content: '# Generic two' },
    ]);
  });
  it('normalizes file objects keyed by "path" property', () => {
    expect(
      normalizeSkillAttachmentFile({ path: 'skills/demo/SKILL.aziron.md', content: '# Aziron' })
    ).toEqual({
      file_path: 'skills/demo/SKILL.aziron.md',
      content: '# Aziron',
    });
  });

  it('normalizes file objects keyed by "name" property as fallback', () => {
    expect(normalizeSkillAttachmentFile({ name: 'SKILL.md', content: '# Generic' })).toEqual({
      file_path: 'SKILL.md',
      content: '# Generic',
    });
  });

  it('recognizes Windows-style backslash paths as Aziron skill markdown', () => {
    expect(isAzironSkillMarkdownPath('skills\\demo\\SKILL.aziron.md')).toBe(true);
    expect(isSkillMarkdownVariantPath('skills\\demo\\SKILL.md')).toBe(true);
    expect(isSkillMarkdownVariantPath('skills\\demo\\README.md')).toBe(false);
  });
});
