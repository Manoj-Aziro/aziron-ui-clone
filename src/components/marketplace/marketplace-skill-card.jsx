import { AlertTriangle, Check, Copy, Download, FileText, Sparkles, Star, Tag } from 'lucide-react';
import PropTypes from 'prop-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { TargetIconStack } from '@/components/marketplace/target-icon-stack';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const COPY_RESET_MS = 1800;

function getCategoryClassName(category) {
  const normalized = String(category || '').toLowerCase();

  if (normalized.includes('developer') || normalized.includes('api')) {
    return 'border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-300';
  }

  if (normalized.includes('security') || normalized.includes('testing')) {
    return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }

  if (normalized.includes('workflow') || normalized.includes('collaboration')) {
    return 'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-300';
  }

  return 'border-border bg-muted/40 text-muted-foreground';
}

export function MarketplaceSkillCard({ skill, onSelect, onTagClick, onCategoryClick }) {
  const { t } = useTranslation('marketplace');
  const [copied, setCopied] = useState(false);
  const systemPrompt = skill?.systemPrompt || '';

  const handleCopyPrompt = async (event) => {
    event.stopPropagation();

    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }

      await navigator.clipboard.writeText(systemPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPY_RESET_MS);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article
      className="group relative flex h-full min-h-[17.5rem] cursor-pointer flex-col overflow-hidden rounded-xl border border-transparent bg-card shadow-sm transition-all duration-200 hover:border-amber-500/35 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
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
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-amber-500/80 via-primary/60 to-sky-500/60 transition-transform duration-200 group-hover:scale-x-100" />

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-300">
              <Sparkles className="size-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-foreground">
                  {skill?.name || t('skillCard.untitled')}
                </p>
                <span className="inline-flex shrink-0 rounded-md bg-amber-500/[12%] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                  {t('skillCard.skill')}
                </span>
                <span className="inline-flex shrink-0 rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {skill?.version ? `v${skill.version}` : t('skillCard.draft', 'Draft')}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {skill?.author
                  ? t('skillCard.by', 'by {{author}}', { author: skill.author })
                  : t('skillCard.source')}
              </p>
            </div>
          </div>
          <TargetIconStack targets={skill?.targets} className="shrink-0 pt-0.5" />
        </div>

        <p className="line-clamp-3 min-h-[3.75rem] flex-1 text-xs leading-relaxed text-muted-foreground">
          {skill?.description || t('skillCard.noDescription')}
        </p>

        <div className="flex min-h-[1.625rem] shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              if (skill?.category) onCategoryClick?.(skill.category);
            }}
            className={cn(
              'inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors',
              getCategoryClassName(skill?.category)
            )}
          >
            {skill?.category || t('skillCard.unknownCategory')}
          </button>
          {(skill?.tags ?? []).slice(0, 3).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onTagClick?.(tag);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted"
            >
              <Tag className="size-2.5" aria-hidden />
              {tag}
            </button>
          ))}
          {(skill?.tags?.length ?? 0) > 3 ? (
            <span className="inline-flex rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              +{skill.tags.length - 3}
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
          {skill?.popularity ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              <Star className="size-3" aria-hidden />
              {t('skillCard.popularity', { label: skill.popularity })}
            </span>
          ) : null}
        </div>

        <div className="mt-auto rounded-lg border border-border bg-muted/30 px-3 py-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                <FileText className="size-3" aria-hidden />
                {t('skillCard.promptPreview')}
              </span>
              <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                {systemPrompt || t('skillCard.noPrompt')}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              aria-label={t('skillCard.copyPrompt')}
              onClick={handleCopyPrompt}
              disabled={!systemPrompt}
            >
              {copied ? (
                <Check className="size-3.5 text-emerald-600" aria-hidden />
              ) : (
                <Copy className="size-3.5" aria-hidden />
              )}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-border bg-muted/30 px-4 py-2.5">
        <span className="inline-flex items-center gap-2.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1" data-testid="install-count">
            <Download className="size-3" aria-hidden />
            {skill?.installCount ?? 0}
          </span>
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

MarketplaceSkillCard.propTypes = {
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
};
