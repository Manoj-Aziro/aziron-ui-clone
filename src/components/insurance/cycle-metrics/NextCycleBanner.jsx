import { ArrowRight } from 'lucide-react';
import PropTypes from 'prop-types';

export default function NextCycleBanner({ title, dateRange, opensOn }) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-card px-5 py-4 shadow-sm ring-1 ring-border">
      <div className="flex items-center gap-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
          <ArrowRight size={16} className="text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {dateRange} · Opens {opensOn}
          </p>
        </div>
      </div>
      <span className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
        Upcoming
      </span>
    </div>
  );
}

NextCycleBanner.propTypes = {
  title: PropTypes.string.isRequired,
  dateRange: PropTypes.string.isRequired,
  opensOn: PropTypes.string.isRequired,
};
