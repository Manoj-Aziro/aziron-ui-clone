import { AlertTriangle, Download, Sparkles, Star, Tag } from 'lucide-react';
import PropTypes from 'prop-types';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { HighlightedText } from '@/components/marketplace/highlighted-text';
import { TargetIconStack } from '@/components/marketplace/target-icon-stack';
import { getStage, stageForCategory } from '@/lib/sdlc-stages';

function MarketplaceSkillCardComponent({
  skill,
  onSelect,
  onTagClick,
  onCategoryClick,
  showTypeBadge = true,
  searchTerm = '',
}) {
  const { t } = useTranslation('marketplace');
  const stage = getStage(stageForCategory(skill?.category));
  const tags = skill?.tags ?? [];
  const extraTags = Math.max(0, tags.length - 3);

  return (
    <article
      className="group relative flex h-full max-h-[16rem] min-h-[13rem] cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-200 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      role="button"
      tabIndex={0}
      data-testid="marketplace-skill-card"
      aria-label={skill?.name || t('skillCard.untitled')}
      onClick={() => onSelect?.(skill)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect?.(skill);
        }
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-300">
              <Sparkles className="size-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-foreground">
                  <HighlightedText
                    text={skill?.name || t('skillCard.untitled')}
                    query={searchTerm}
                  />
                </p>
                {showTypeBadge ? (
                  <span className="inline-flex shrink-0 rounded-md bg-amber-500/[12%] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    {t('skillCard.skill')}
                  </span>
                ) : null}
                <span className="inline-flex shrink-0 rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {skill?.version ? `v${skill.version}` : t('skillCard.draft', 'Draft')}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {skill?.author
                  ? t('skillCard.by', 'by {{author}}', { author: skill.author })
                  : t('skillCard.source')}
                <span aria-hidden> · </span>
                <span className="font-medium text-foreground/70">{stage.label}</span>
              </p>
            </div>
          </div>
        </div>

        <p className="line-clamp-3 max-h-[3.75rem] min-h-[3.75rem] overflow-hidden text-xs leading-relaxed text-muted-foreground [-webkit-box-orient:vertical] [display:-webkit-box] [-webkit-line-clamp:3]">
          <HighlightedText
            text={skill?.description || t('skillCard.noDescription')}
            query={searchTerm}
            snippet
          />
        </p>

        <div className="flex min-h-[1.625rem] shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              if (skill?.category) onCategoryClick?.(skill.category);
            }}
            className="inline-flex rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-semibold capitalize text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {skill?.category || t('skillCard.unknownCategory')}
          </button>
          {tags.slice(0, 3).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onTagClick?.(tag);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Tag className="size-2.5" aria-hidden />
              {tag}
            </button>
          ))}
          {extraTags > 0 ? (
            <span className="inline-flex rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              +{extraTags}
            </span>
          ) : null}
          {skill?.hasPrerequisites ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangle className="size-2.5" aria-hidden />
              {t('skillCard.setupRequired', 'Setup')}
            </span>
          ) : null}
          {(skill?.customizedFor?.length ?? 0) > 0 ? (
            <span className="inline-flex items-center rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {t('skillCard.tailored', 'Tailored')}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-border bg-muted/30 px-4 py-2.5">
        <span className="inline-flex items-center gap-2.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1" data-testid="install-count">
            <Download className="size-3" aria-hidden />
            {skill?.installCount ?? 0}
          </span>
          <TargetIconStack targets={skill?.targets} className="shrink-0" />
          {(skill?.ratingCount ?? 0) > 0 ? (
            <span className="inline-flex items-center gap-1" data-testid="skill-rating">
              <Star className="size-3 fill-amber-500 text-amber-500" aria-hidden />
              {Number(skill.avgRating).toFixed(1)}
            </span>
          ) : null}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {skill?.updatedAt
            ? t('skillCard.skillUpdated', { date: new Date(skill.updatedAt).toLocaleDateString() })
            : t('skillCard.directory')}
        </span>
      </div>
    </article>
  );
}

MarketplaceSkillCardComponent.propTypes = {
  skill: PropTypes.shape({
    id: PropTypes.string,
    name: PropTypes.string,
    description: PropTypes.string,
    category: PropTypes.string,
    tags: PropTypes.arrayOf(PropTypes.string),
    targets: PropTypes.arrayOf(PropTypes.string),
    customizedFor: PropTypes.arrayOf(PropTypes.string),
    icon: PropTypes.string,
    version: PropTypes.string,
    hasPrerequisites: PropTypes.bool,
    author: PropTypes.string,
    installCount: PropTypes.number,
    avgRating: PropTypes.number,
    ratingCount: PropTypes.number,
    popularity: PropTypes.string,
    systemPrompt: PropTypes.string,
    updatedAt: PropTypes.string,
    rank: PropTypes.number,
  }).isRequired,
  onSelect: PropTypes.func,
  onTagClick: PropTypes.func,
  onCategoryClick: PropTypes.func,
  showTypeBadge: PropTypes.bool,
  searchTerm: PropTypes.string,
};

// Memoized: in a stage-grouped browse view the same cards re-render whenever any
// facet changes. The handlers are stable (useCallback in the parent), so a shallow
// prop compare keeps a heavy card from re-rendering across the virtual window
// (review must-fix #6).
export const MarketplaceSkillCard = memo(MarketplaceSkillCardComponent);
