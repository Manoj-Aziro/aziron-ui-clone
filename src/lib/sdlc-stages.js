// Single source of truth for the SDLC-stage taxonomy used by the skills
// marketplace. The 14 skill categories fold into 4 lifecycle stages plus an
// explicit "Other" catch-all. Both the editorial stage grouping in the results
// body AND the facet rail read from here, so the taxonomy can never drift
// between the two surfaces.
//
// IMPORTANT (review must-fix #4): a category that is not mapped here must never
// be silently swallowed. It lands in the `other` stage, is rendered under a
// labelled sub-group, and — in dev — emits a one-time console warning so the
// taxonomy is kept honest as new categories are added server-side.

export const OTHER_STAGE_ID = 'other';

/**
 * Ordered stage definitions. `categories` lists the skill `category` values that
 * fold into each stage. `accentVar` is intentionally omitted — color discipline
 * keeps indigo `--primary` for active state only; stages are differentiated by
 * label + position, not hue.
 */
export const SDLC_STAGES = [
  {
    id: 'plan-design',
    label: 'Plan & Design',
    blurb: 'Discovery, specs, and design',
    categories: ['product', 'design', 'docs'],
  },
  {
    id: 'build',
    label: 'Build',
    blurb: 'Implementation across the stack',
    categories: ['frontend', 'backend', 'mobile', 'data', 'ml'],
  },
  {
    id: 'ship',
    label: 'Ship',
    blurb: 'Quality, security, and release',
    categories: ['quality', 'security', 'release'],
  },
  {
    id: 'operate',
    label: 'Operate',
    blurb: 'Run, scale, and support',
    categories: ['devops', 'cloud', 'support'],
  },
];

export const OTHER_STAGE = {
  id: OTHER_STAGE_ID,
  label: 'Other',
  blurb: 'Everything else',
  categories: [],
};

/** Stage ids in canonical display order (Other always last). */
export const STAGE_ORDER = [...SDLC_STAGES.map((s) => s.id), OTHER_STAGE_ID];

const CATEGORY_TO_STAGE = (() => {
  const map = new Map();
  for (const stage of SDLC_STAGES) {
    for (const category of stage.categories) {
      map.set(category, stage.id);
    }
  }
  return map;
})();

const STAGE_BY_ID = (() => {
  const map = new Map();
  for (const stage of [...SDLC_STAGES, OTHER_STAGE]) {
    map.set(stage.id, stage);
  }
  return map;
})();

const warnedCategories = new Set();

/**
 * Maps a skill `category` to its SDLC stage id. Unknown / empty categories fold
 * into `other` and, in dev, warn exactly once per category so a newly-added
 * server category gets a real stage instead of rotting in the catch-all.
 */
export function stageForCategory(category) {
  const normalized = String(category || '')
    .trim()
    .toLowerCase();

  const stageId = CATEGORY_TO_STAGE.get(normalized);
  if (stageId) {
    return stageId;
  }

  if (
    normalized &&
    !warnedCategories.has(normalized) &&
    typeof import.meta !== 'undefined' &&
    import.meta.env?.DEV
  ) {
    warnedCategories.add(normalized);
    console.warn(
      `[sdlc-stages] category "${normalized}" is not mapped to a lifecycle stage; ` +
        `it will appear under "Other". Add it to src/lib/sdlc-stages.js.`
    );
  }

  return OTHER_STAGE_ID;
}

/** Returns the stage definition for an id (falls back to Other). */
export function getStage(stageId) {
  return STAGE_BY_ID.get(stageId) || OTHER_STAGE;
}

/** True when the given id names a real stage facet value. */
export function isValidStage(stageId) {
  return STAGE_BY_ID.has(String(stageId || ''));
}

/**
 * Groups skills by stage in canonical order. Returns only non-empty stages.
 * Each entry is `{ stage, skills }`. Within the `other` stage, callers can
 * further sub-group by `category` (every card carries its category) so nothing
 * is anonymised.
 */
export function groupSkillsByStage(skills) {
  const buckets = new Map(STAGE_ORDER.map((id) => [id, []]));

  for (const skill of skills) {
    const stageId = stageForCategory(skill?.category);
    buckets.get(stageId).push(skill);
  }

  return STAGE_ORDER.map((id) => ({ stage: getStage(id), skills: buckets.get(id) })).filter(
    (group) => group.skills.length > 0
  );
}
