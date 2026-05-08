import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, ListOrdered, Zap } from 'lucide-react';
import { IconDotsVertical } from '@tabler/icons-react';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { FlowAccessBadge } from './FlowBadges';

export function FlowCard({ flow, onOpenFlow }) {
  const { t } = useTranslation('flows');
  const [open, setOpen] = useState(false);

  const rawVersion = flow.version ? String(flow.version) : '';
  const versionLabel = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : 'v1.0.1';
  const stepCount = Number.isFinite(flow?.step_count) ? flow.step_count : (flow.steps?.length ?? 0);
  const runs = Number.isFinite(flow?.execution_count) ? flow.execution_count : (flow?.runs ?? 0);
  const lastExecutionTime =
    flow?.last_execution?.completed_at || flow?.last_execution?.started_at || flow?.lastRun;
  const lastRunLabel = lastExecutionTime
    ? new Date(lastExecutionTime).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '-';
  return (
    <Card
      key={flow.id}
      className="group relative w-full cursor-pointer overflow-hidden rounded-lg bg-card text-card-foreground hover:bg-card shadow-md hover:shadow-none p-4"
      role="button"
      tabIndex={0}
      onClick={() => onOpenFlow(flow)}
      onKeyDown={(event) => {
        if (event.currentTarget !== event.target) {
          return;
        }

        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpenFlow(flow);
        }
      }}
    >
      <div
        className={cn(
          'absolute inset-x-0 top-0 h-[3px] rounded-t-lg bg-gradient-to-r opacity-0 transition-opacity group-hover:opacity-100',
          'from-success to-success'
        )}
        aria-hidden
      />
      <div className="flex h-full flex-col justify-between">
        <CardHeader className="flex h-full flex-col justify-between gap-3 p-0">
          <div className="flex flex-row items-start justify-between gap-2">
            <CardTitle className="flex-1 text-base font-semibold tracking-tight truncate">
              {flow.name || t('untitled')}
            </CardTitle>

            <div className="flex items-start gap-2">
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('moreOptions')}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity duration-150 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto hover:bg-accent hover:text-foreground"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <IconDotsVertical className="h-4 w-4" />
                  </button>
                </PopoverTrigger>

                <PopoverContent align="end" className="w-36 p-1" style={{ zIndex: 200 }}>
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenFlow(flow);
                    }}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    {t('card.execute')}
                  </button>

                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                    }}
                    className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    {t('card.delete')}
                  </button>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="h-5 shrink-0 rounded-md px-1.5 py-0 text-[10px] font-medium"
              >
                {versionLabel}
              </Badge>
              <FlowAccessBadge flow={flow} />
            </div>
          </div>
          <CardDescription className="line-clamp-2 w-full break-words text-sm leading-5 text-muted-foreground">
            {flow.description || t('noDescription')}
          </CardDescription>
        </CardHeader>

        <Separator className="my-3" />

        <CardFooter className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-0">
          <div className="flex flex-1 items-center justify-between text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <Clock className="size-3 shrink-0" aria-hidden />
              <span>{lastRunLabel}</span>
            </div>
            <div className="flex items-center gap-1">
              <Zap className="size-3 shrink-0" aria-hidden />
              <span>{runs.toLocaleString()} runs</span>
            </div>
            <div className="flex items-center gap-1">
              <ListOrdered className="size-3 shrink-0" aria-hidden />
              <span className="tabular-nums">
                {stepCount} {stepCount === 1 ? 'step' : 'steps'}
              </span>
            </div>
          </div>
        </CardFooter>
      </div>
    </Card>
  );
}
