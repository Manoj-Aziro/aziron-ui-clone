import { DEFAULT_SKILL_FILE } from '@/components/skills/constants';

export const normalizeTreePath = (path = '') =>
  String(path)
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/');

export const slugifySkillName = (value = '') => {
  const slug = String(value)
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || 'skill';
};

export const stripSkillRoot = (filePath = '', slug = '') => {
  const normalized = normalizeTreePath(filePath);
  const root = normalizeTreePath(slug);

  if (!normalized || !root) {
    return normalized;
  }

  const [firstSegment, ...rest] = normalized.split('/');
  return firstSegment === root && rest.length > 0 ? rest.join('/') : normalized;
};

export const toApiFilePath = (relativePath = '', slug = '') => {
  const normalized = normalizeTreePath(relativePath);
  const root = normalizeTreePath(slug);

  if (!root) {
    return normalized;
  }

  if (!normalized) {
    return root;
  }

  const [firstSegment] = normalized.split('/');
  return firstSegment === root ? normalized : `${root}/${normalized}`;
};

export const inferSkillSlug = (skill = {}, files = []) => {
  if (skill?.slug) {
    return normalizeTreePath(skill.slug);
  }

  const firstFilePath =
    files.find((file) => typeof file?.file_path === 'string')?.file_path ||
    files.find((file) => typeof file?.path === 'string')?.path ||
    '';
  const [root] = normalizeTreePath(firstFilePath).split('/');

  return root || slugifySkillName(skill?.name || skill?.title || 'skill');
};

export const getFileName = (path = '') => {
  const normalized = normalizeTreePath(path);
  return normalized.split('/').filter(Boolean).pop() || normalized;
};

export const getParentPath = (path = '') => {
  const segments = normalizeTreePath(path).split('/').filter(Boolean);
  segments.pop();
  return segments.join('/');
};

export const joinTreePath = (...parts) =>
  normalizeTreePath(
    parts
      .map((part) => normalizeTreePath(part))
      .filter(Boolean)
      .join('/')
  );

export const isSkillMarkdownPath = (path = '') => normalizeTreePath(path) === DEFAULT_SKILL_FILE;

export const getFileExtension = (path = '') => {
  const name = getFileName(path);
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index + 1).toLowerCase() : '';
};

export const getLanguageForPath = (path = '') => {
  const extension = getFileExtension(path);

  if (extension === 'md' || extension === 'markdown') return 'markdown';
  if (extension === 'py') return 'python';
  return 'text';
};

export const getDefaultSkillMarkdown = ({ name = 'New Skill', description = '' } = {}) => {
  const title = String(name || 'New Skill').trim() || 'New Skill';
  const summary = String(description || '').trim();

  return summary
    ? `# ${title}\n\n${summary}\n`
    : `# ${title}\n\nDescribe when and how to use this skill.\n`;
};
