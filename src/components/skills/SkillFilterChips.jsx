import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import { AnimCount } from '@/components/flow-builder/comp/AnimCount';
import { cn } from '@/lib/utils';

const FILTERS = [
  { key: null, labelKey: 'all', titleKey: 'all' },
  { key: 'public', labelKey: 'public', titleKey: 'public', dotClass: 'bg-primary' },
  { key: 'private', labelKey: 'private', titleKey: 'private', dotClass: 'bg-muted-foreground' },
  { key: 'released', labelKey: 'released', titleKey: 'released', dotClass: 'bg-emerald-500' },
  { key: 'draft', labelKey: 'draft', titleKey: 'draft', dotClass: 'bg-amber-500' },
];

export function SkillFilterChips({ counts, statFilter, onFilterChange }) {
  const { t } = useTranslation('skills');

  return (
    <div
      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/60 p-1"
      role="toolbar"
      aria-label={t('list.filterLabel')}
    >
      {FILTERS.map((filter) => {
        const isActive = statFilter === filter.key;
        const count = filter.key === null ? counts.all : counts[filter.key];

        return (
          <button
            key={filter.key ?? 'all'}
            type="button"
            aria-pressed={isActive}
            title={t(`list.filterTitles.${filter.titleKey}`)}
            onClick={() => onFilterChange(filter.key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] text-muted-foreground transition-all duration-150',
              'hover:bg-card/70 hover:text-foreground active:scale-[0.97]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isActive && 'bg-card font-medium text-foreground shadow-sm ring-1 ring-ring/25'
            )}
          >
            {filter.dotClass && (
              <span className={cn('size-1.5 shrink-0 rounded-full', filter.dotClass)} />
            )}
            <AnimCount to={count ?? 0} className="font-semibold tabular-nums text-foreground" />
            <span>{t(`list.filters.${filter.labelKey}`)}</span>
          </button>
        );
      })}
    </div>
  );
}

SkillFilterChips.propTypes = {
  counts: PropTypes.shape({
    all: PropTypes.number,
    public: PropTypes.number,
    private: PropTypes.number,
    released: PropTypes.number,
    draft: PropTypes.number,
  }).isRequired,
  statFilter: PropTypes.string,
  onFilterChange: PropTypes.func.isRequired,
};
