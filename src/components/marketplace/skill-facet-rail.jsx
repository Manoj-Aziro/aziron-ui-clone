import { ChevronDown, RotateCcw } from 'lucide-react';
import PropTypes from 'prop-types';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { ProviderIcon } from '@/components/icons/provider-icon';
import { TagCommandPopover } from '@/components/marketplace/tag-command-popover';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { SDLC_STAGES, OTHER_STAGE, stageForCategory } from '@/lib/sdlc-stages';
import { cn } from '@/lib/utils';

const ALL_TARGETS = ['claude', 'codex', 'copilot', 'cursor', 'aziron'];
const TARGET_LABELS = {
  claude: 'Claude',
  codex: 'Codex',
  copilot: 'Copilot',
  cursor: 'Cursor',
  aziron: 'Aziron',
};
const TOP_TAG_COUNT = 10;

/**
 * SkillFacetRail is the slim, counted steering rail for the Lifecycle Atlas
 * marketplace. It replaces the old inline tag wall + filter bar with four
 * progressively-disclosed facet groups: TOOLS, WORKFLOW STAGE, CATEGORY, and
 * TAGS (top chips + a searchable command popover for the long tail).
 *
 * It is fully controlled — values come from the URL via props, every change is
 * reported through `onChange`. Counts are computed over the loaded skills; when
 * the catalog is truncated (loaded < total) every count is suffixed with "+" so
 * the numbers never lie (review must-fix #1). The same component renders both as
 * the persistent desktop rail and inside the mobile filter Sheet.
 */
export function SkillFacetRail({
  skills,
  total,
  target,
  category,
  stage,
  tags,
  onChange,
  idPrefix,
}) {
  const { t } = useTranslation('marketplace');

  // SERVER-SIDE: facet counts. At >100 skills these counts must come from a
  // GET /skills/facets aggregate; the loaded page only sees the first MAX_LIMIT.
  // Until then we render `N+` whenever the set is truncated so a count never
  // claims to be exhaustive.
  const { toolCounts, stageCounts, categoryCounts, tagOptions, truncated } = useMemo(() => {
    const tools = Object.fromEntries(ALL_TARGETS.map((tgt) => [tgt, 0]));
    const stages = {};
    const categories = {};
    const tagFreq = new Map();

    for (const skill of skills) {
      const skillTargets =
        Array.isArray(skill.targets) && skill.targets.length > 0 ? skill.targets : ALL_TARGETS;
      for (const tgt of skillTargets) {
        if (tgt in tools) tools[tgt] += 1;
      }

      const stageId = stageForCategory(skill.category);
      stages[stageId] = (stages[stageId] || 0) + 1;

      const cat = String(skill.category || '').trim();
      if (cat) categories[cat] = (categories[cat] || 0) + 1;

      for (const tag of skill.tags ?? []) {
        const key = String(tag);
        tagFreq.set(key, (tagFreq.get(key) || 0) + 1);
      }
    }

    const isTruncated = Number.isFinite(total) && total > skills.length;

    const tagOpts = [...tagFreq.entries()]
      .map(([tag, count]) => ({ tag, count, truncated: isTruncated }))
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.tag.localeCompare(b.tag)));

    return {
      toolCounts: tools,
      stageCounts: stages,
      categoryCounts: categories,
      tagOptions: tagOpts,
      truncated: isTruncated,
    };
  }, [skills, total]);

  const suffix = truncated ? '+' : '';
  const fmt = (n) => `${n}${suffix}`;

  const orderedStages = [...SDLC_STAGES, OTHER_STAGE].filter((s) => (stageCounts[s.id] || 0) > 0);
  const orderedCategories = Object.keys(categoryCounts).sort();

  const hasActiveFacet = Boolean(target || category || stage || tags.length);

  const toggleTag = (tag) => {
    const next = tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag];
    onChange({ tags: next });
  };

  const pid = (suffixKey) => (idPrefix ? `${idPrefix}-${suffixKey}` : suffixKey);

  return (
    <div
      className="flex flex-col gap-5 p-4 text-sm"
      data-testid="skill-filter-bar"
      role="group"
      aria-label={t('skillFilters.aria', 'Refine skills')}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('skillFilters.refine', 'Refine')}
        </span>
        {hasActiveFacet ? (
          <button
            type="button"
            data-testid="rail-reset"
            onClick={() => onChange({ target: '', category: '', stage: '', tags: [] })}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <RotateCcw className="size-3" aria-hidden />
            {t('skillFilters.reset', 'Reset')}
          </button>
        ) : null}
      </div>

      {/* TOOLS */}
      <section className="space-y-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t('skillFilters.target', 'Tool')}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {ALL_TARGETS.map((tgt) => {
            const active = target === tgt;
            return (
              <button
                key={tgt}
                type="button"
                aria-pressed={active}
                data-testid={`filter-target-${tgt}`}
                onClick={() => onChange({ target: active ? '' : tgt })}
                title={`${TARGET_LABELS[tgt]} · ${fmt(toolCounts[tgt] || 0)}`}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors',
                  active
                    ? 'border-primary bg-primary/10 font-semibold text-foreground ring-1 ring-primary/40'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted'
                )}
              >
                <ProviderIcon provider={tgt} className="size-3.5" />
                <span className="tabular-nums">{fmt(toolCounts[tgt] || 0)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* WORKFLOW STAGE */}
      {orderedStages.length > 0 ? (
        <section className="space-y-1.5">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t('skillFilters.stage', 'Workflow stage')}
          </h3>
          <ul className="space-y-0.5">
            {orderedStages.map((s) => {
              const active = stage === s.id;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    data-testid={`filter-stage-${s.id}`}
                    onClick={() => onChange({ stage: active ? '' : s.id })}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md border-l-2 py-1 pl-2 pr-2 text-left text-xs transition-colors',
                      active
                        ? 'border-primary bg-primary/10 font-semibold text-foreground'
                        : 'border-transparent text-muted-foreground hover:bg-muted'
                    )}
                  >
                    <span className="truncate">{s.label}</span>
                    <span className="shrink-0 tabular-nums text-[10px]">
                      {fmt(stageCounts[s.id] || 0)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* CATEGORY */}
      {orderedCategories.length > 0 ? (
        <Collapsible defaultOpen className="space-y-1.5">
          <CollapsibleTrigger
            data-testid="filter-category"
            className="group flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {t('skillFilters.category', 'Category')}
            <ChevronDown
              className="size-3.5 transition-transform group-data-[state=closed]:-rotate-90"
              aria-hidden
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="space-y-0.5">
              {orderedCategories.map((cat) => {
                const active = category === cat;
                return (
                  <li key={cat}>
                    <button
                      type="button"
                      aria-pressed={active}
                      data-testid={`filter-category-${cat}`}
                      onClick={() => onChange({ category: active ? '' : cat })}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-md border-l-2 py-1 pl-2 pr-2 text-left text-xs capitalize transition-colors',
                        active
                          ? 'border-primary bg-primary/10 font-semibold text-foreground'
                          : 'border-transparent text-muted-foreground hover:bg-muted'
                      )}
                    >
                      <span className="truncate">{cat}</span>
                      <span className="shrink-0 tabular-nums text-[10px]">
                        {fmt(categoryCounts[cat] || 0)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}

      {/* TAGS */}
      {tagOptions.length > 0 ? (
        <section className="space-y-2" id={pid('tags')}>
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t('skillFilters.tags', 'Tags')}
          </h3>
          <TagCommandPopover
            options={tagOptions}
            value={tags}
            onToggle={toggleTag}
            onClear={() => onChange({ tags: [] })}
          />
          <div className="flex flex-wrap gap-1.5">
            {tagOptions.slice(0, TOP_TAG_COUNT).map((option) => {
              const active = tags.includes(option.tag);
              return (
                <button
                  key={option.tag}
                  type="button"
                  aria-pressed={active}
                  data-testid={`filter-tag-chip-${option.tag}`}
                  onClick={() => toggleTag(option.tag)}
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
                    active
                      ? 'border-primary bg-primary/10 font-semibold text-foreground'
                      : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted'
                  )}
                >
                  {option.tag}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}

SkillFacetRail.propTypes = {
  skills: PropTypes.arrayOf(PropTypes.object).isRequired,
  total: PropTypes.number,
  target: PropTypes.string,
  category: PropTypes.string,
  stage: PropTypes.string,
  tags: PropTypes.arrayOf(PropTypes.string),
  onChange: PropTypes.func.isRequired,
  idPrefix: PropTypes.string,
};

SkillFacetRail.defaultProps = {
  total: 0,
  target: '',
  category: '',
  stage: '',
  tags: [],
  idPrefix: '',
};
