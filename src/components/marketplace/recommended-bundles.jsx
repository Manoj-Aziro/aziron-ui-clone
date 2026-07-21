import { Check, Copy, Layers, Package } from 'lucide-react';
import PropTypes from 'prop-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSkillCollections } from '@/components/marketplace/hooks/useSkillCollections';
import { Button } from '@/components/ui/button';

const COPY_RESET_MS = 1800;

/**
 * RecommendedBundles is the role-bundle discovery rail. Rather than a stacked block
 * of half-empty cards, bundles live in one horizontal, keyboard-scrollable strip
 * pinned above the catalog in browse mode only (the parent unmounts it once any
 * facet/search is active). Each bundle is a category-filtered slice of the catalog:
 *   - "View bundle" applies the category filter so the grid shows just that bundle.
 *   - "Install all" copies the role-bundle install command handled by the CLI.
 */
export function RecommendedBundles({ skills, onViewKit }) {
  const { t } = useTranslation('marketplace');
  const { collections } = useSkillCollections();
  const [copiedSlug, setCopiedSlug] = useState('');

  if (!collections.length) return null;

  // Only show bundles that actually have matching skills in the loaded catalog.
  const withCounts = collections
    .map((c) => ({
      ...c,
      members: skills.filter((s) => String(s.category) === c.category),
    }))
    .filter((c) => c.members.length > 0);

  if (!withCounts.length) return null;

  const copyInstallAll = async (collection) => {
    const cmd = `aziron skill bundle install ${collection.slug} --yes`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedSlug(collection.slug);
      window.setTimeout(() => setCopiedSlug(''), COPY_RESET_MS);
    } catch {
      setCopiedSlug('');
    }
  };

  return (
    <section
      className="py-3"
      data-testid="recommended-bundles"
      aria-label={t('bundles.aria', 'Recommended bundles')}
    >
      <div className="mb-2 flex items-center gap-1.5">
        <Layers className="size-3.5 text-muted-foreground" aria-hidden />
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('bundles.heading', 'Start with a role bundle')}
        </h2>
      </div>
      <div
        className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]"
        role="list"
      >
        {withCounts.map((c) => (
          <article
            key={c.slug}
            role="listitem"
            data-testid={`bundle-${c.slug}`}
            className="flex w-60 shrink-0 snap-start flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-sm transition-colors hover:border-primary/30"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Package className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{c.name}</p>
                  {c.role ? (
                    <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground">
                      {c.role}
                    </p>
                  ) : null}
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {c.members.length}
              </span>
            </div>
            <p className="line-clamp-2 min-h-[2rem] text-[11px] text-muted-foreground">
              {c.description}
            </p>
            <div className="mt-auto flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 min-w-0 flex-1 px-2 text-sm md:text-sm"
                data-testid={`bundle-view-${c.slug}`}
                onClick={() => onViewKit?.(c.category)}
              >
                {t('bundles.view', 'View bundle')}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 min-w-0 flex-1 gap-1 px-2 text-sm md:text-sm"
                data-testid={`bundle-install-${c.slug}`}
                onClick={() => copyInstallAll(c)}
              >
                {copiedSlug === c.slug ? (
                  <Check className="size-3.5" aria-hidden />
                ) : (
                  <Copy className="size-3.5" aria-hidden />
                )}
                {copiedSlug === c.slug
                  ? t('bundles.copied', 'Copied')
                  : t('bundles.installAll', 'Install all')}
              </Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

RecommendedBundles.propTypes = {
  skills: PropTypes.arrayOf(PropTypes.object).isRequired,
  onViewKit: PropTypes.func,
};
