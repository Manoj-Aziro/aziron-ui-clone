import { PackageSearch } from 'lucide-react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import { MarketplaceSkillCard } from '@/components/marketplace/marketplace-skill-card';
import { RecommendedBundles } from '@/components/marketplace/recommended-bundles';
import { OTHER_STAGE_ID, groupSkillsByStage } from '@/lib/sdlc-stages';

function CardGrid({
  skills,
  onSelectSkill,
  onTagClick,
  onCategoryClick,
  showTypeBadge = false,
  searchTerm = '',
}) {
  return (
    <ul className="grid list-none items-stretch gap-4 sm:grid-cols-2 2xl:grid-cols-3" role="list">
      {skills.map((skill) => (
        <li key={`skill-${skill.id}`} className="h-full min-h-0">
          <MarketplaceSkillCard
            skill={skill}
            onSelect={onSelectSkill}
            onTagClick={onTagClick}
            onCategoryClick={onCategoryClick}
            showTypeBadge={showTypeBadge}
            searchTerm={searchTerm}
          />
        </li>
      ))}
    </ul>
  );
}

CardGrid.propTypes = {
  skills: PropTypes.arrayOf(PropTypes.object).isRequired,
  onSelectSkill: PropTypes.func,
  onTagClick: PropTypes.func,
  onCategoryClick: PropTypes.func,
  showTypeBadge: PropTypes.bool,
  searchTerm: PropTypes.string,
};

/**
 * SkillResults is the catalog body of the Lifecycle Atlas. In browse mode (no
 * facet/search active) it leads with the role-bundle rail and groups the catalog
 * editorially by SDLC stage. As soon as any facet or search is active it
 * collapses to a single flat, ranked grid — the focused "answer" surface. The
 * card itself carries a stage label so the taxonomy survives the flat mode.
 */
export function SkillResults({
  skills,
  allSkills,
  browseMode,
  loading,
  onViewKit,
  onSelectSkill,
  onTagClick,
  onCategoryClick,
  searchTerm,
}) {
  const { t } = useTranslation('marketplace');

  if (loading) {
    return (
      <ul className="grid list-none items-stretch gap-4 sm:grid-cols-2 2xl:grid-cols-3" role="list">
        {Array.from({ length: 6 }).map((_, index) => (
          <li key={`skill-skeleton-${index}`} className="h-full min-h-0">
            <div className="h-[13rem] animate-pulse rounded-xl border border-border bg-muted/50" />
          </li>
        ))}
      </ul>
    );
  }

  if (skills.length === 0) {
    return (
      <div
        className="mt-6 flex flex-col items-center gap-4 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center"
        role="status"
      >
        <div className="flex size-16 items-center justify-center rounded-full bg-muted">
          <PackageSearch className="size-7 text-muted-foreground" aria-hidden />
        </div>
        <p className="text-base font-medium text-foreground">
          {t('skillResults.emptyTitle', 'No skills match these filters')}
        </p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {t(
            'skillResults.emptyHint',
            'Loosen a facet, clear a tag, or reset to browse the full library by stage.'
          )}
        </p>
      </div>
    );
  }

  // Query mode: a single flat ranked grid.
  if (!browseMode) {
    return (
      <CardGrid
        skills={skills}
        onSelectSkill={onSelectSkill}
        onTagClick={onTagClick}
        onCategoryClick={onCategoryClick}
        searchTerm={searchTerm}
      />
    );
  }

  // Browse mode: bundle rail, then editorial stage groups.
  const groups = groupSkillsByStage(skills);

  return (
    <div className="space-y-8">
      <RecommendedBundles skills={allSkills} onViewKit={onViewKit} />

      {groups.map(({ stage, skills: stageSkills }) => (
        <section key={stage.id} aria-labelledby={`stage-${stage.id}`}>
          <div className="sticky top-0 z-10 -mx-1 mb-3 flex items-baseline gap-3 bg-background/95 px-1 py-1.5 backdrop-blur supports-[backdrop-filter]:bg-background/80">
            <h2
              id={`stage-${stage.id}`}
              className="text-sm font-semibold tracking-tight text-foreground"
            >
              {stage.label}
            </h2>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {stageSkills.length}
            </span>
            <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">
              {stage.id === OTHER_STAGE_ID
                ? t('skillResults.otherBlurb', 'Uncategorized — labelled by category below')
                : stage.blurb}
            </span>
          </div>
          <CardGrid
            skills={stageSkills}
            onSelectSkill={onSelectSkill}
            onTagClick={onTagClick}
            onCategoryClick={onCategoryClick}
            searchTerm={searchTerm}
          />
        </section>
      ))}
    </div>
  );
}

SkillResults.propTypes = {
  skills: PropTypes.arrayOf(PropTypes.object).isRequired,
  allSkills: PropTypes.arrayOf(PropTypes.object),
  browseMode: PropTypes.bool,
  loading: PropTypes.bool,
  onViewKit: PropTypes.func,
  onSelectSkill: PropTypes.func,
  onTagClick: PropTypes.func,
  onCategoryClick: PropTypes.func,
  searchTerm: PropTypes.string,
};

SkillResults.defaultProps = {
  allSkills: [],
  browseMode: false,
  loading: false,
  searchTerm: '',
};
