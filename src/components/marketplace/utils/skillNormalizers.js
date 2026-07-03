function extractSystemPromptPreview(files) {
  if (!Array.isArray(files)) return '';

  const skillMd = files.find(
    (f) =>
      String(f?.path ?? f?.name ?? '')
        .split('/')
        .pop() === 'SKILL.md'
  );

  if (!skillMd?.content) return '';

  const stripped = String(skillMd.content)
    .replace(/^---[\s\S]*?---\s*\n?/, '')
    .trim();

  return stripped.split(/\n\n+/)[0]?.trim() ?? '';
}

function extractCategory(skill) {
  // The server now denormalizes `category` onto the row; fall back to the first
  // tag for older payloads.
  if (skill.category) return String(skill.category);
  if (Array.isArray(skill.tags) && skill.tags.length > 0) {
    return String(skill.tags[0]);
  }
  return '';
}

function extractPopularity(skill) {
  if (skill.visibility === 'public') return 'Public';
  return null;
}

function asStringArray(value) {
  return Array.isArray(value) ? value.map((v) => String(v)) : [];
}

export function normalizeMarketplaceSkill(skill, index) {
  const files = Array.isArray(skill.files) ? skill.files : [];

  return {
    id: skill.id ?? skill.skill_id ?? '',
    slug: skill.slug ?? '',
    name: skill.name ?? skill.title ?? '',
    description: skill.description ?? skill.summary ?? '',
    category: extractCategory(skill),
    tags: asStringArray(skill.tags),
    targets: asStringArray(skill.targets),
    customizedFor: asStringArray(skill.customized_for ?? skill.customizedFor),
    icon: skill.icon ?? '',
    version: skill.latest_version ?? skill.version ?? null,
    hasPrerequisites: Boolean(skill.has_prerequisites ?? skill.hasPrerequisites),
    author: skill.author_name || skill.author_handle || skill.author || '',
    installCount: Number(skill.install_count ?? skill.installCount ?? 0) || 0,
    avgRating: Number(skill.avg_rating ?? skill.avgRating ?? 0) || 0,
    ratingCount: Number(skill.rating_count ?? skill.ratingCount ?? 0) || 0,
    popularity: extractPopularity(skill),
    systemPrompt: extractSystemPromptPreview(files),
    updatedAt: skill.updated_at ?? skill.updatedAt ?? null,
    rank: index + 1,
  };
}

export function normalizeMarketplaceSkillsResponse(response) {
  const data = response?.data ?? response;

  if (!data || typeof data !== 'object') {
    return [];
  }

  const rawItems = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.skills)
      ? data.skills
      : Array.isArray(data)
        ? data
        : [];

  return rawItems.map(normalizeMarketplaceSkill);
}
