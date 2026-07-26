import { DEFAULT_SKILL_FILE } from '@/components/skills/constants';
import {
  getDefaultSkillMarkdown,
  inferSkillSlug,
  normalizeTreePath,
  stripSkillRoot,
} from './skillPaths';

const unwrapPayload = (payload) => payload?.data ?? payload;

const asArray = (value) => (Array.isArray(value) ? value : []);

export const normalizeSkillFile = (entry, slug = '') => {
  const rawPath =
    entry?.path ?? entry?.file_path ?? entry?.filePath ?? entry?.name ?? DEFAULT_SKILL_FILE;

  return {
    file_path: String(rawPath),
    path: stripSkillRoot(rawPath, slug),
    content: String(entry?.content ?? entry?.body ?? ''),
    is_executable: Boolean(entry?.is_executable ?? entry?.isExecutable),
  };
};

export const normalizeSkillFiles = (files = [], slug = '') => {
  const normalized = asArray(files)
    .map((file) => normalizeSkillFile(file, slug))
    .filter((file) => file.path);

  if (normalized.length === 0) {
    return [
      {
        path: DEFAULT_SKILL_FILE,
        content: getDefaultSkillMarkdown(),
        is_executable: false,
      },
    ];
  }

  return normalized;
};

export const normalizeSkill = (payload) => {
  const data = unwrapPayload(payload) ?? {};
  const rawSkill = data.skill && typeof data.skill === 'object' ? data.skill : data;
  const rawFiles = rawSkill.files ?? data.files ?? rawSkill.draft_files ?? data.draft_files ?? [];
  const slug = inferSkillSlug(rawSkill, rawFiles);
  const files = normalizeSkillFiles(rawFiles, slug);
  const latestVersion =
    rawSkill.latest_version ??
    rawSkill.latestVersion ??
    rawSkill.version ??
    rawSkill.version_number ??
    null;

  return {
    ...rawSkill,
    id: rawSkill.id ?? rawSkill.skill_id ?? rawSkill.uuid ?? '',
    slug,
    name: rawSkill.name ?? rawSkill.title ?? '',
    description: rawSkill.description ?? rawSkill.summary ?? '',
    visibility: rawSkill.visibility ?? 'private',
    latest_version: latestVersion,
    latestVersion,
    created_at: rawSkill.created_at ?? rawSkill.createdAt ?? null,
    updated_at: rawSkill.updated_at ?? rawSkill.updatedAt ?? null,
    user_id: rawSkill.user_id ?? rawSkill.userId ?? rawSkill.owner_id ?? null,
    read_only: Boolean(rawSkill.read_only ?? rawSkill.readOnly),
    files,
  };
};

const normalizeMetadata = (data = {}, limitFallback = 20, offsetFallback = 0, itemCount = 0) => {
  const raw = data.metadata ?? data.meta ?? data.pagination ?? {};
  const total =
    raw.total_items ??
    raw.totalItems ??
    raw.total ??
    data.total_items ??
    data.totalItems ??
    data.total ??
    itemCount;
  const limit = raw.limit ?? data.limit ?? limitFallback;
  const offset = raw.offset ?? data.offset ?? offsetFallback;
  const hasMore =
    raw.has_more ??
    raw.hasMore ??
    data.has_more ??
    data.hasMore ??
    (Number.isFinite(total) ? offset + itemCount < total : itemCount >= limit);

  return {
    ...raw,
    total_items: Number.isFinite(Number(total)) ? Number(total) : itemCount,
    limit: Number.isFinite(Number(limit)) ? Number(limit) : limitFallback,
    offset: Number.isFinite(Number(offset)) ? Number(offset) : offsetFallback,
    has_more: Boolean(hasMore),
  };
};

export const normalizeSkillsListResponse = (payload, { limit = 20, offset = 0 } = {}) => {
  const data = unwrapPayload(payload);

  if (!data || typeof data !== 'object') {
    return {
      items: [],
      metadata: normalizeMetadata({}, limit, offset, 0),
    };
  }

  const rawItems = Array.isArray(data)
    ? data
    : Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.skills)
        ? data.skills
        : Array.isArray(data.data)
          ? data.data
          : Array.isArray(data.data?.items)
            ? data.data.items
            : Array.isArray(data.data?.skills)
              ? data.data.skills
              : [];

  const items = rawItems.map(normalizeSkill);

  return {
    items,
    metadata: normalizeMetadata(Array.isArray(data) ? {} : data, limit, offset, items.length),
  };
};

export const normalizeSkillVersion = (entry = {}) => {
  const version =
    entry.version ??
    entry.version_number ??
    entry.versionNumber ??
    entry.latest_version ??
    entry.id;

  return {
    ...entry,
    id: String(entry.id ?? version ?? ''),
    version: String(version ?? ''),
    created_at:
      entry.created_at ?? entry.createdAt ?? entry.released_at ?? entry.releasedAt ?? null,
    sha256: entry.sha256 ?? entry.sha_256 ?? entry.checksum ?? '',
    release_notes: entry.release_notes ?? entry.releaseNotes ?? '',
    download_url: entry.download_url ?? entry.downloadUrl ?? '',
  };
};

export const normalizeSkillVersionsResponse = (payload) => {
  const data = unwrapPayload(payload);
  const rawVersions = Array.isArray(data)
    ? data
    : Array.isArray(data?.versions)
      ? data.versions
      : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.data?.versions)
            ? data.data.versions
            : [];

  return rawVersions
    .map(normalizeSkillVersion)
    .filter((version) => version.version)
    .sort((left, right) =>
      String(right.version).localeCompare(String(left.version), undefined, { numeric: true })
    );
};

export const toSkillCreatePayload = ({ metadata, slug, files }) => ({
  slug,
  name: metadata.name.trim(),
  description: metadata.description.trim(),
  visibility: metadata.visibility || 'private',
  files,
});

export const normalizeEditableFilePath = (path) => normalizeTreePath(path);
