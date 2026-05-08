import { Card, CardFooter, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';

export function FlowsSkeleton() {
  return (
    <div className="grid items-stretch gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 10 }).map((_, index) => (
        <Card
          key={index}
          className="group relative w-full overflow-hidden rounded-lg border border-border/70 bg-card p-4"
        >
          <div className="flex h-full flex-col justify-between">
            {/* <CardHeader className="flex h-full flex-col justify-between gap-3 p-0"> */}
            <CardHeader className="flex h-full flex-col gap-2 p-0">
              <div className="flex items-start justify-between gap-2">
                <Skeleton className="h-5 w-2/3 bg-secondary" />
                <Skeleton className="h-6 w-6 rounded-md bg-secondary" />
              </div>

              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-12 rounded-md bg-secondary" />
                <Skeleton className="h-5 w-16 rounded-md bg-secondary" />
              </div>

              <div className="space-y-2 pt-2">
                <Skeleton className="h-4 w-full bg-secondary" />
                <Skeleton className="h-4 w-4/5 bg-secondary" />
              </div>
            </CardHeader>

            <Separator className="my-3" />

            <CardFooter className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-0">
              <div className="flex flex-1 items-center justify-between">
                <Skeleton className="h-3 w-20 bg-secondary" />
                <Skeleton className="h-3 w-16 bg-secondary" />
                <Skeleton className="h-3 w-20 bg-secondary" />
              </div>
            </CardFooter>
          </div>
        </Card>
      ))}
    </div>
  );
}
