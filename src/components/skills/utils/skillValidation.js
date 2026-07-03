import { DEFAULT_SKILL_FILE, SKILL_RELEASE_VERSION_PATTERN } from '@/components/skills/constants';
import { isSkillMarkdownPath, normalizeTreePath } from './skillPaths';

export const hasSkillMarkdown = (files = []) =>
  files.some((file) => isSkillMarkdownPath(file?.path));

export const validateSkillMetadata = ({ name = '', description = '' } = {}) => {
  if (!String(name).trim()) return 'validation.nameRequired';
  if (!String(description).trim()) return 'validation.descriptionRequired';
  return null;
};

export const validateSkillForSave = ({ metadata, files }) =>
  validateSkillMetadata(metadata) ||
  (!hasSkillMarkdown(files) ? 'validation.skillMdRequired' : null);

export const validateTreePath = ({ path, files = [], folders = [], currentPath = '' } = {}) => {
  const normalized = normalizeTreePath(path);
  const current = normalizeTreePath(currentPath);

  if (!normalized) return 'validation.pathRequired';
  if (normalized === current) return null;

  const exists =
    files.some((file) => normalizeTreePath(file.path) === normalized) ||
    folders.some((folder) => normalizeTreePath(folder) === normalized);

  return exists ? 'validation.pathExists' : null;
};

export const validateDeletePath = (path) =>
  normalizeTreePath(path) === DEFAULT_SKILL_FILE ? 'validation.cannotDeleteSkillMd' : null;

export const isValidReleaseVersion = (version = '') =>
  SKILL_RELEASE_VERSION_PATTERN.test(String(version).trim());
