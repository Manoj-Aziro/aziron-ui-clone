const AZIRON_SKILL_MARKDOWN_FILE = 'SKILL.aziron.md';
const SKILL_MARKDOWN_VARIANT_PATTERN = /^SKILL(?:\.[A-Za-z0-9_-]+)?\.md$/;

const normalizePath = (path = '') =>
  String(path)
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/');

const getFileName = (path = '') => {
  const normalized = normalizePath(path);
  return normalized.split('/').filter(Boolean).pop() || normalized;
};

const getParentPath = (path = '') => {
  const segments = normalizePath(path).split('/').filter(Boolean);
  segments.pop();
  return segments.join('/');
};

export const normalizeSkillAttachmentFile = (file) => {
  const filePath = file?.file_path ?? file?.filePath ?? file?.path ?? file?.name;
  if (!filePath) {
    return null;
  }

  return {
    file_path: String(filePath),
    content: String(file?.content ?? file?.body ?? ''),
  };
};

export const isSkillMarkdownVariantPath = (filePath) =>
  SKILL_MARKDOWN_VARIANT_PATTERN.test(getFileName(filePath));

export const isAzironSkillMarkdownPath = (filePath) =>
  getFileName(filePath) === AZIRON_SKILL_MARKDOWN_FILE;

export const filterSkillAttachmentFiles = (files) => {
  const normalizedFiles = Array.isArray(files)
    ? files.map(normalizeSkillAttachmentFile).filter(Boolean)
    : [];
  const azironEntrypointParents = new Set(
    normalizedFiles
      .filter((file) => isAzironSkillMarkdownPath(file.file_path))
      .map((file) => getParentPath(file.file_path))
  );

  if (azironEntrypointParents.size === 0) {
    return normalizedFiles;
  }

  return normalizedFiles.filter((file) => {
    if (!isSkillMarkdownVariantPath(file.file_path)) {
      return true;
    }

    const parentPath = getParentPath(file.file_path);
    return !azironEntrypointParents.has(parentPath) || isAzironSkillMarkdownPath(file.file_path);
  });
};

/**
 * Normalizes and filters attachment files for a list of skills.
 * Filtering (Aziron variant preference) is applied per-skill, not across
 * the merged flat list, so each skill's file set is filtered independently.
 * This ensures the SKILL.aziron.md preference logic is scoped to each skill's
 * own file set rather than the combined output of all skills.
 */
export const buildSkillAttachmentFiles = (skills) =>
  Array.isArray(skills) ? skills.flatMap((skill) => filterSkillAttachmentFiles(skill?.files)) : [];
