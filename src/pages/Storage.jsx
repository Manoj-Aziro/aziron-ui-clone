import { useCallback, useEffect, useState } from 'react';
import { IconDatabase } from '@tabler/icons-react';

import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { getVectorDatabases } from '@/services/apiService';
import { CreateVectorDatabaseDialog } from '@/components/vectordb/CreateVectorDatabaseDialog';

function formatDate(value) {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function VectorDatabaseCard({ database }) {
  const createdDate = formatDate(database.created_at);
  const dbName = database.name || 'Untitled vector DB';
  const description =
    database.description || 'No description available for this vector database yet.';

  return (
    <Card className="flex h-full flex-col justify-between border border-border">
      <CardHeader className="flex flex-row items-start gap-3 p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <IconDatabase className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <CardTitle className="text-lg font-semibold truncate">{dbName}</CardTitle>
          <CardDescription className="line-clamp-3 leading-5 text-sm text-muted-foreground">
            {description}
          </CardDescription>
        </div>
      </CardHeader>
      <CardFooter className="flex flex-wrap items-center gap-3 border-t border-border/60 p-3 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground capitalize">{database.type || 'unknown'}</span>
        <span className="text-muted-foreground/70">•</span>
        <span>
          Provider:{' '}
          <span className="text-foreground font-medium">{database.provider || '—'}</span>
        </span>
        {createdDate ? (
          <>
            <span className="text-muted-foreground/70">•</span>
            <span>Created {createdDate}</span>
          </>
        ) : null}
      </CardFooter>
    </Card>
  );
}

function VectorDatabasesSkeleton() {
  return (
    <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
      {Array.from({ length: 6 }).map((_, index) => (
        <Card key={index} className="flex h-full flex-col justify-between border border-border">
          <CardHeader className="flex items-start gap-3 p-4">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </CardHeader>
          <CardFooter className="flex items-center justify-between border-t border-border/50 p-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-24" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

function Storage() {
  const [vectorDatabases, setVectorDatabases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);

  const fetchVectorDatabases = useCallback(
    async ({ showLoading = true } = {}) => {
      if (showLoading) {
        setIsLoading(true);
      }
      setError(null);

      try {
        const response = await getVectorDatabases();
        const payload = response?.data;
        const data = Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload)
            ? payload
            : [];

        setVectorDatabases(data);
      } catch (fetchError) {
        const message =
          fetchError instanceof Error
            ? fetchError.message
            : 'Unable to load vector databases right now.';
        setError(message);
      } finally {
        if (showLoading) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    fetchVectorDatabases();
  }, [fetchVectorDatabases]);

  const handleDatabaseCreated = useCallback(() => {
    fetchVectorDatabases({ showLoading: false });
  }, [fetchVectorDatabases]);

  const hasVectorDatabases = vectorDatabases.length > 0;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold text-foreground">Storage</h1>
          <p className="text-muted-foreground">
            Manage and review vector databases available to your workspace.
          </p>
        </div>
        <Button
          type="button"
          className="md:w-auto"
          onClick={() => setIsCreateDialogOpen(true)}
        >
          Create Database
        </Button>
      </header>

      {isLoading ? (
        <VectorDatabasesSkeleton />
      ) : error ? (
        <Card className="border-destructive/40 bg-destructive/5 text-destructive">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Unable to load vector databases</CardTitle>
            <CardDescription className="text-destructive/80">{error}</CardDescription>
          </CardHeader>
        </Card>
      ) : hasVectorDatabases ? (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
          {vectorDatabases.map((database) => (
            <VectorDatabaseCard key={database.id} database={database} />
          ))}
        </div>
      ) : (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <IconDatabase className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>No vector databases yet</EmptyTitle>
            <EmptyDescription>
              Create or connect a vector database to see it listed here.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              className="bg-[#4468AE] dark:text-[#E0E6FF] hover:bg-[#4468AE]/85"
              onClick={() => setIsCreateDialogOpen(true)}
            >
              Create Vector DB
            </Button>
          </EmptyContent>
        </Empty>
      )}
      <CreateVectorDatabaseDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onDatabaseCreated={handleDatabaseCreated}
      />
    </section>
  );
}

export default Storage;
