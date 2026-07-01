import { DEFAULT_SKILL_FILE, DEFAULT_SKILL_VISIBILITY } from '@/components/skills/constants';
import {
  getFileExtension,
  normalizeTreePath,
  slugifySkillName,
  toApiFilePath,
} from '@/components/skills/utils/skillPaths';

export const SKILL_BULK_IMPORT_STATUS = Object.freeze({
  READY: 'ready',
  SKIPPED: 'skipped',
  UPLOADING: 'uploading',
  RELEASING: 'releasing',
  BLOCKED: 'blocked',
  UPDATING: 'updating',
  UPDATED: 'updated',
  CREATED: 'created',
  FAILED: 'failed',
});

export const SKILL_BULK_INITIAL_RELEASE_VERSION = '0.0.1';

export const SKILL_BULK_IMPORT_REASON = Object.freeze({
  BINARY_FILE: 'binaryFile',
  DUPLICATE_SLUG: 'duplicateSlug',
  INVALID_PATH: 'invalidPath',
  MALFORMED_FRONTMATTER: 'malformedFrontmatter',
  MISSING_DESCRIPTION: 'missingDescription',
  MISSING_FRONTMATTER: 'missingFrontmatter',
  MISSING_NAME: 'missingName',
  MISSING_SKILL_MD: 'missingSkillMd',
  UNREADABLE_FILE: 'unreadableFile',
  USER_SKIPPED_CONFLICT: 'userSkippedConflict',
});

const FRONTMATTER_BOUNDARY = /^---\s*$/;
const YAML_KEY_VALUE = /^([A-Za-z0-9_-]+):\s*(.*)$/;
const YAML_BLOCK_SCALAR = /^[>|][+-]?$/;
const EXECUTABLE_EXTENSIONS = new Set(['bash', 'fish', 'pl', 'py', 'rb', 'sh', 'zsh']);
const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.venv',
  '__pycache__',
  'build',
  'coverage',
  'dist',
  'node_modules',
  'venv',
]);
const IGNORED_FILES = new Set(['.DS_Store', 'Thumbs.db']);

const sortByPath = (a, b) => a.relativePath.localeCompare(b.relativePath);

export const isRecoverableSkillSlugConflict = (error) => {
  const status = Number(error?.response?.status);
  const responseData = error?.response?.data ?? {};
  const message = String(
    responseData.error ?? responseData.message ?? responseData.detail ?? error?.message ?? ''
  )
    .trim()
    .toLowerCase();

  return status === 409 && message === 'slug already taken in this organization';
};

const stripYamlScalar = (value = '') => {
  const trimmed = String(value).trim();

  if (!trimmed || YAML_BLOCK_SCALAR.test(trimmed)) {
    return '';
  }

  const first = trimmed.at(0);
  const last = trimmed.at(-1);

  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return trimmed.slice(1, -1).trim();
  }

  return trimmed;
};

const getImportPath = (file) =>
  normalizeTreePath(file?.webkitRelativePath || file?.relativePath || file?.path || file?.name);

const shouldIgnoreImportPath = (path) => {
  const segments = normalizeTreePath(path).split('/').filter(Boolean);
  const fileName = segments.at(-1);

  if (!segments.length || IGNORED_FILES.has(fileName)) {
    return true;
  }

  return segments.slice(0, -1).some((segment) => IGNORED_DIRECTORIES.has(segment));
};

const readTextFile = async ({ file, relativePath }) => {
  try {
    const content =
      typeof file?.text === 'function' ? await file.text() : String(file?.content ?? '');

    if (content.includes('\u0000')) {
      return {
        error: SKILL_BULK_IMPORT_REASON.BINARY_FILE,
        path: relativePath,
      };
    }

    return { content };
  } catch {
    return {
      error: SKILL_BULK_IMPORT_REASON.UNREADABLE_FILE,
      path: relativePath,
    };
  }
};

const toSkippedItem = ({
  folderName,
  reason,
  path,
  fileCount = 0,
  name = '',
  description = '',
}) => ({
  id: folderName,
  folderName,
  name,
  description,
  slug: '',
  fileCount,
  files: [],
  payload: null,
  reason,
  problemPath: path,
  status: SKILL_BULK_IMPORT_STATUS.SKIPPED,
});

export const parseSkillMarkdownFrontmatter = (content = '') => {
  const normalized = String(content ?? '').replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);

  if (!FRONTMATTER_BOUNDARY.test(lines[0] || '')) {
    return {
      metadata: {},
      reason: SKILL_BULK_IMPORT_REASON.MISSING_FRONTMATTER,
    };
  }

  const closingIndex = lines.findIndex(
    (line, index) => index > 0 && FRONTMATTER_BOUNDARY.test(line)
  );

  if (closingIndex <= 1) {
    return {
      metadata: {},
      reason: SKILL_BULK_IMPORT_REASON.MALFORMED_FRONTMATTER,
    };
  }

  const metadata = {};

  for (const rawLine of lines.slice(1, closingIndex)) {
    const line = rawLine.trim();

    if (!line || line.startsWith('#')) {
      continue;
    }

    // Skip indented lines (nested YAML blocks) and list items — only top-level
    // key-value pairs are relevant for skill metadata extraction.
    if (/^\s/.test(rawLine) || line.startsWith('-')) {
      continue;
    }

    const match = line.match(YAML_KEY_VALUE);

    if (!match) {
      return {
        metadata,
        reason: SKILL_BULK_IMPORT_REASON.MALFORMED_FRONTMATTER,
      };
    }

    metadata[match[1]] = stripYamlScalar(match[2]);
  }

  if (!metadata.name) {
    return {
      metadata,
      reason: SKILL_BULK_IMPORT_REASON.MISSING_NAME,
    };
  }

  if (!metadata.description) {
    return {
      metadata,
      reason: SKILL_BULK_IMPORT_REASON.MISSING_DESCRIPTION,
    };
  }

  return {
    metadata: {
      description: metadata.description,
      name: metadata.name,
    },
    reason: null,
  };
};

export const groupSkillImportFiles = (files = []) => {
  const entries = Array.from(files)
    .map((file) => ({
      file,
      importPath: getImportPath(file),
    }))
    .filter(({ importPath }) => importPath && !shouldIgnoreImportPath(importPath))
    .map((entry) => ({
      ...entry,
      segments: entry.importPath.split('/').filter(Boolean),
    }))
    .filter(({ segments }) => segments.length >= 2);

  if (!entries.length) {
    return [];
  }

  const [firstRoot] = entries[0].segments;
  const hasCommonRoot = entries.every(({ segments }) => segments[0] === firstRoot);
  const selectedRootHasSkillMd =
    hasCommonRoot &&
    entries.some(({ segments }) => segments.length === 2 && segments[1] === DEFAULT_SKILL_FILE);
  const shouldDropSelectedRoot =
    hasCommonRoot && !selectedRootHasSkillMd && entries.some(({ segments }) => segments.length > 2);
  const groups = new Map();

  for (const entry of entries) {
    const segments = shouldDropSelectedRoot ? entry.segments.slice(1) : entry.segments;
    const [folderName, ...relativeSegments] = segments;

    if (!folderName || relativeSegments.length === 0) {
      continue;
    }

    const relativePath = normalizeTreePath(relativeSegments.join('/'));

    if (!groups.has(folderName)) {
      groups.set(folderName, []);
    }

    groups.get(folderName).push({
      file: entry.file,
      relativePath,
    });
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folderName, groupFiles]) => ({
      folderName,
      files: groupFiles.sort(sortByPath),
    }));
};

export const isExecutableSkillImportFile = (relativePath = '', content = '') =>
  String(content).startsWith('#!') || EXECUTABLE_EXTENSIONS.has(getFileExtension(relativePath));

export const buildSkillImportItem = async ({ folderName, files }) => {
  const skillMarkdown = files.find(({ relativePath }) => relativePath === DEFAULT_SKILL_FILE);

  if (!skillMarkdown) {
    return toSkippedItem({
      fileCount: files.length,
      folderName,
      reason: SKILL_BULK_IMPORT_REASON.MISSING_SKILL_MD,
    });
  }

  const skillMarkdownRead = await readTextFile(skillMarkdown);

  if (skillMarkdownRead.error) {
    return toSkippedItem({
      fileCount: files.length,
      folderName,
      path: skillMarkdownRead.path,
      reason: skillMarkdownRead.error,
    });
  }

  const { metadata, reason } = parseSkillMarkdownFrontmatter(skillMarkdownRead.content);

  if (reason) {
    return toSkippedItem({
      fileCount: files.length,
      folderName,
      name: metadata.name,
      description: metadata.description,
      reason,
    });
  }

  const decodedFiles = [];

  for (const groupFile of files) {
    const readResult =
      groupFile === skillMarkdown ? skillMarkdownRead : await readTextFile(groupFile);

    if (readResult.error) {
      return toSkippedItem({
        fileCount: files.length,
        folderName,
        path: readResult.path,
        reason: readResult.error,
      });
    }

    decodedFiles.push({
      content: readResult.content,
      is_executable: isExecutableSkillImportFile(groupFile.relativePath, readResult.content),
      path: groupFile.relativePath,
    });
  }

  const slug = slugifySkillName(metadata.name);

  return {
    id: folderName,
    description: metadata.description,
    fileCount: decodedFiles.length,
    files: decodedFiles,
    folderName,
    name: metadata.name,
    payload: {
      description: metadata.description,
      files: decodedFiles.map((file) => ({
        content: file.content,
        file_path: toApiFilePath(file.path, slug),
        is_executable: file.is_executable,
      })),
      name: metadata.name,
      slug,
      visibility: DEFAULT_SKILL_VISIBILITY,
    },
    reason: null,
    slug,
    status: SKILL_BULK_IMPORT_STATUS.READY,
  };
};

const readAllDirEntries = (reader) =>
  new Promise((resolve) => {
    const collect = (acc) => {
      reader.readEntries(
        (batch) => (batch.length ? collect([...acc, ...batch]) : resolve(acc)),
        () => resolve(acc)
      );
    };
    collect([]);
  });

const collectFileEntries = async (entry, prefix = '') => {
  const entryPath = prefix ? `${prefix}/${entry.name}` : entry.name;

  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    return [{ name: file.name, relativePath: entryPath, text: () => file.text() }];
  }

  if (entry.isDirectory) {
    const children = await readAllDirEntries(entry.createReader());
    const nested = await Promise.all(children.map((child) => collectFileEntries(child, entryPath)));
    return nested.flat();
  }

  return [];
};

export const readDroppedFolders = async (dataTransfer) => {
  const items = Array.from(dataTransfer?.items ?? []);

  if (items.length === 0) return [];

  const entries = items
    .map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null))
    .filter(Boolean);

  // If items were present but none yielded an entry, the File and Directory
  // Entries API is unavailable in this browser. Throw so the caller can show
  // an explicit failure instead of silently no-oping.
  if (entries.length === 0) throw new Error('webkitGetAsEntry unavailable');

  const groups = await Promise.all(entries.map((entry) => collectFileEntries(entry)));
  return groups.flat();
};

export const prepareSkillImportItems = async (files = []) => {
  const groups = groupSkillImportFiles(files);
  const prepared = [];

  for (const group of groups) {
    prepared.push(await buildSkillImportItem(group));
  }

  const seenSlugs = new Set();

  return prepared.map((item) => {
    if (item.status !== SKILL_BULK_IMPORT_STATUS.READY) {
      return item;
    }

    if (seenSlugs.has(item.slug)) {
      return {
        ...item,
        payload: null,
        reason: SKILL_BULK_IMPORT_REASON.DUPLICATE_SLUG,
        status: SKILL_BULK_IMPORT_STATUS.SKIPPED,
      };
    }

    seenSlugs.add(item.slug);
    return item;
  });
};
