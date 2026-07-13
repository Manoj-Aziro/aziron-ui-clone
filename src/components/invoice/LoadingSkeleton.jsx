import PropTypes from 'prop-types';

import { Skeleton } from '@/components/ui/skeleton';

const createSkeletonKeys = (count, prefix) =>
  Array.from({ length: count }, (_, index) => `${prefix}-${index + 1}`);

export function TableLoadingSkeleton({ rows = 5, columns = 6 }) {
  const rowKeys = createSkeletonKeys(rows, 'row');
  const columnKeys = createSkeletonKeys(columns, 'column');

  return (
    <div className="space-y-3">
      {rowKeys.map((rowKey) => (
        <div key={rowKey} className="flex gap-4">
          {columnKeys.map((columnKey) => (
            <Skeleton key={`${rowKey}-${columnKey}`} className="h-12 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardLoadingSkeleton({ count = 4 }) {
  const cardKeys = createSkeletonKeys(count, 'card');

  return (
    <div className="grid items-stretch gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
      {cardKeys.map((cardKey) => (
        <div key={cardKey} className="rounded-lg border bg-card p-6 space-y-3">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-3 w-full" />
        </div>
      ))}
    </div>
  );
}

TableLoadingSkeleton.propTypes = {
  columns: PropTypes.number,
  rows: PropTypes.number,
};

CardLoadingSkeleton.propTypes = {
  count: PropTypes.number,
};
