import { Check, Copy, Package } from 'lucide-react';
import PropTypes from 'prop-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSkillCollections } from '@/components/marketplace/hooks/useSkillCollections';
import { Button } from '@/components/ui/button';

const COPY_RESET_MS = 1800;

/**
 * RecommendedBundles renders role-based kits (Product Manager Kit, QA Kit, …) above
 * the skills grid. Each kit is a category-filtered view of the catalog:
 *   - "View kit" applies the category filter so the grid shows just that kit.
 *   - "Copy install all" copies one `aziron skill install <slug>` line per member,
 *     so a user can install the whole role kit in one paste.
 */
export function RecommendedBundles({ skills, onViewKit }) {
  const { t } = useTranslation('marketplace');
  const { collections } = useSkillCollections();
  const [copiedSlug, setCopiedSlug] = useState('');

  if (!collections.length) return null;

  // Only show kits that actually have matching skills in the loaded catalog.
  const withCounts = collections
    .map((c) => ({
      ...c,
      members: skills.filter((s) => String(s.category) === c.category),
    }))
    .filter((c) => c.members.length > 0);

  if (!withCounts.length) return null;

  const copyInstallAll = async (collection) => {
    const cmds = collection.members
      .filter((s) => s.slug)
      .map((s) => `aziron skill install ${s.slug}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(cmds);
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
      aria-label={t('bundles.aria', 'Recommended kits')}
    >
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('bundles.heading', 'Recommended kits')}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {withCounts.map((c) => (
          <article
            key={c.slug}
            data-testid={`bundle-${c.slug}`}
            className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{c.name}</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                  {c.description}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                <Package className="size-3" aria-hidden />
                {c.members.length}
              </span>
            </div>
            <div className="mt-auto flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 flex-1"
                data-testid={`bundle-view-${c.slug}`}
                onClick={() => onViewKit?.(c.category)}
              >
                {t('bundles.view', 'View kit')}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 flex-1 gap-1"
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
