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
  if (Array.isArray(skill.tags) && skill.tags.length > 0) {
    return String(skill.tags[0]);
  }
  return '';
}

function extractPopularity(skill) {
  if (skill.visibility === 'public') return 'Public';
  return null;
}

export function normalizeMarketplaceSkill(skill, index) {
  const files = Array.isArray(skill.files) ? skill.files : [];

  return {
    id: skill.id ?? skill.skill_id ?? '',
    name: skill.name ?? skill.title ?? '',
    description: skill.description ?? skill.summary ?? '',
    category: extractCategory(skill),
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
