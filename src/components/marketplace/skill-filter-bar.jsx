import PropTypes from 'prop-types';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { ProviderIcon } from '@/components/icons/provider-icon';
import { cn } from '@/lib/utils';

const ALL_TARGETS = ['claude', 'codex', 'copilot', 'aziron'];

/**
 * SkillFilterBar renders faceted filters (target / category / tags) for the
 * skills view. It is fully controlled: the active values come from the URL via
 * props, and every change is reported through onChange so the parent can push it
 * into the URL query (the single source of truth).
 */
const SORT_OPTIONS = ['recent', 'installs', 'rating', 'name'];

export function SkillFilterBar({ skills, target, category, tags, sort, onChange }) {
  const { t } = useTranslation('marketplace');

  const { availableCategories, availableTags } = useMemo(() => {
    const cats = new Set();
    const tagSet = new Set();
    for (const s of skills) {
      if (s?.category) cats.add(String(s.category));
      for (const tag of s?.tags ?? []) tagSet.add(String(tag));
    }
    return {
      availableCategories: [...cats].sort(),
      availableTags: [...tagSet].sort(),
    };
  }, [skills]);

  const toggleTag = (tag) => {
    const next = tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag];
    onChange({ tags: next });
  };

  return (
    <div
      className="flex flex-col gap-2 border-b border-border pb-3"
      data-testid="skill-filter-bar"
      role="group"
      aria-label={t('skillFilters.aria')}
    >
      <div className="flex flex-wrap items-center gap-3">
        {/* Target filter (single-select). */}
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t('skillFilters.target', 'Tool')}
          </span>
          {ALL_TARGETS.map((tgt) => {
            const active = target === tgt;
            return (
              <button
                key={tgt}
                type="button"
                aria-pressed={active}
                data-testid={`filter-target-${tgt}`}
                onClick={() => onChange({ target: active ? '' : tgt })}
                className={cn(
                  'flex size-7 items-center justify-center rounded-full border transition-colors',
                  active
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-background hover:bg-muted'
                )}
                title={tgt}
              >
                <ProviderIcon provider={tgt} className="size-3.5" />
              </button>
            );
          })}
        </div>

        {/* Category filter (single-select). */}
        {availableCategories.length > 0 ? (
          <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t('skillFilters.category', 'Category')}
            <select
              value={category}
              onChange={(e) => onChange({ category: e.target.value })}
              data-testid="filter-category"
              className="h-7 rounded-md border border-border bg-background px-2 text-[11px] font-normal normal-case text-foreground"
            >
              <option value="">{t('skillFilters.allCategories', 'All')}</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {/* Sort. */}
        <label className="ml-auto flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {t('skillFilters.sort', 'Sort')}
          <select
            value={sort || 'recent'}
            onChange={(e) => onChange({ sort: e.target.value })}
            data-testid="filter-sort"
            className="h-7 rounded-md border border-border bg-background px-2 text-[11px] font-normal normal-case text-foreground"
          >
            {SORT_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {t(`skillFilters.sortOptions.${s}`, s)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Tag filter (multi-select). */}
      {availableTags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {availableTags.map((tag) => {
            const active = tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                data-testid={`filter-tag-${tag}`}
                onClick={() => toggleTag(tag)}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary/10 text-foreground'
                    : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted'
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

SkillFilterBar.propTypes = {
  skills: PropTypes.arrayOf(PropTypes.object).isRequired,
  target: PropTypes.string,
  category: PropTypes.string,
  tags: PropTypes.arrayOf(PropTypes.string),
  sort: PropTypes.string,
  onChange: PropTypes.func.isRequired,
};

SkillFilterBar.defaultProps = {
  target: '',
  category: '',
  tags: [],
  sort: '',
};
