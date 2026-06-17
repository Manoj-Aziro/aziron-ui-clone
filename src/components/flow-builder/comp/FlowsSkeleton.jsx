import { Card, CardFooter, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function FlowsSkeleton() {
  return (
    <div className="grid items-stretch gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <Card
          key={index}
          hoverable={false}
          style={{ animationDelay: `${Math.min(index, 12) * 40}ms`, animationDuration: '400ms' }}
          className="group relative w-full overflow-hidden rounded-xl border border-border/70 bg-card p-4 shadow-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:fill-mode-backwards"
        >
          <div className="flex h-full flex-col justify-between">
            <CardHeader className="flex h-full flex-col gap-2 p-0">
              <div className="flex items-start gap-3">
                <Skeleton className="size-10 shrink-0 rounded-[11px] bg-secondary" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3 bg-secondary" />
                  <div className="flex items-center gap-1.5">
                    <Skeleton className="h-5 w-10 rounded-md bg-secondary" />
                    <Skeleton className="h-5 w-16 rounded-full bg-secondary" />
                  </div>
                </div>
                <Skeleton className="size-6 shrink-0 rounded-md bg-secondary" />
              </div>

              <div className="mt-1 space-y-2">
                <Skeleton className="h-3.5 w-full bg-secondary" />
                <Skeleton className="h-3.5 w-4/5 bg-secondary" />
              </div>
            </CardHeader>

            <CardFooter className="mt-3.5 flex min-w-0 items-center gap-3.5 border-t border-border/70 p-0 pt-3">
              <Skeleton className="h-3 w-14 bg-secondary" />
              <Skeleton className="h-3 w-16 bg-secondary" />
              <Skeleton className="h-3 w-12 bg-secondary" />
            </CardFooter>
          </div>
        </Card>
      ))}
    </div>
  );
}
