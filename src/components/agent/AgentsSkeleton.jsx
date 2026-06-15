import { useTranslation } from 'react-i18next';

import PropTypes from 'prop-types';

import { Card, CardFooter, CardHeader } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';

export function AgentStatsSkeleton() {
  return (
    <div className="flex h-6 flex-wrap items-center gap-3 text-sm">
      <Skeleton className="h-5 w-20 rounded-md bg-secondary" />
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="flex items-center gap-2">
          <span className="text-border select-none" aria-hidden>
            ·
          </span>
          <Skeleton className="size-2 rounded-full bg-secondary" />
          <Skeleton className="h-5 w-12 rounded-md bg-secondary" />
        </div>
      ))}
    </div>
  );
}

export function AgentsGridSkeleton({ count = 8 }) {
  return (
    <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <Card
          key={index}
          className="group relative min-h-[10.25rem] w-full overflow-hidden rounded-xl border-border bg-card p-4 shadow-sm"
        >
          <CardHeader className="flex flex-col gap-2 p-0">
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 shrink-0 rounded-lg bg-secondary" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3 bg-secondary" />
                <Skeleton className="h-5 w-16 rounded-full bg-secondary" />
              </div>
              <Skeleton className="size-7 rounded-md bg-secondary" />
            </div>
            <div className="space-y-2 pt-1">
              <Skeleton className="h-4 w-full bg-secondary" />
              <Skeleton className="h-4 w-4/5 bg-secondary" />
            </div>
          </CardHeader>

          <Separator className="my-3" />

          <CardFooter className="flex items-center justify-between p-0">
            <Skeleton className="h-3 w-20 bg-secondary" />
            <Skeleton className="h-3 w-16 bg-secondary" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

AgentsGridSkeleton.propTypes = {
  count: PropTypes.number,
};

/**
 * Full-page loading state used as the Suspense fallback. Keeps the real heading
 * visible while the stats bar and card grid load in as skeletons.
 */
export function AgentsLoadingSkeleton() {
  const { t } = useTranslation('agents');

  return (
    <section className="space-y-4 px-4 py-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">
            {t('listTitle')}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{t('listSubtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-[220px] rounded-md bg-secondary" />
          <Skeleton className="h-9 w-16 rounded-md bg-secondary" />
          <Skeleton className="h-9 w-32 rounded-md bg-secondary" />
        </div>
      </header>

      <AgentStatsSkeleton />
      <AgentsGridSkeleton />
    </section>
  );
}
