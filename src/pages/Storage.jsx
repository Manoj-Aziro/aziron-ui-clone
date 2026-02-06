import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Brain, Loader2, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import apiClient from '@/lib/apiClient';

const DEFAULT_EMBEDDING_PROVIDER = 'openai';
const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small';
const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 200;
const STORAGE_COLLECTION_SUFFIX_MIN = 100_000;
const STORAGE_COLLECTION_SUFFIX_RANGE = 900_000;

function buildCollectionName(source) {
  const randomDigits = Math.floor(
    STORAGE_COLLECTION_SUFFIX_MIN + Math.random() * STORAGE_COLLECTION_SUFFIX_RANGE
  );
  const slug = (source || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return `${slug || 'collection'}_${randomDigits}`;
}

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

function formatDateTime(value) {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function resolveCollectionName(database, collection) {
  if (collection?.name) return collection.name;
  if (collection?.collection_name) return collection.collection_name;
  if (collection?.id) return collection.id;
  if (database?.collection_name) return database.collection_name;
  if (database?.collection) return database.collection;
  return buildCollectionName(database?.name || 'collection');
}

function getCollectionIdentifier(collection, index) {
  return collection?.id ?? collection?.name ?? `collection-${index}`;
}

function VectorDatabaseCard({ database, onSelect }) {
  const createdDate = formatDate(database.created_at);
  const collectionsCountValue = Array.isArray(database.collections)
    ? database.collections.length
    : Number(database.collections_count ?? database.collection_count ?? 0);
  const collectionsCount = Number.isNaN(collectionsCountValue) ? 0 : collectionsCountValue;
  const dbName = database.name || 'Untitled vector DB';
  const description =
    database.description || 'No description available for this vector database yet.';

  return (
    <Card
      className="flex h-full flex-col justify-between border border-border transition hover:border-primary cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      onClick={() => onSelect?.(database)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect?.(database);
        }
      }}
      role="button"
      tabIndex={0}
    >
      <CardHeader className="flex flex-row items-start gap-3 p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Brain className="h-5 w-5" strokeWidth={1.5} />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <CardTitle className="text-lg font-semibold truncate">{dbName}</CardTitle>
          <CardDescription className="line-clamp-3 leading-5 text-sm text-muted-foreground">
            {description}
          </CardDescription>
        </div>
      </CardHeader>
      <CardFooter className="flex flex-wrap items-center gap-3 border-t border-border/60 p-3 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span>
            Provider:{' '}
            <span className="text-foreground font-medium">{database.provider || '—'}</span>
          </span>
          <span className="text-muted-foreground/70">•</span>
          <span>
            Collections: <span className="text-foreground font-medium">{collectionsCount}</span>
          </span>
        </div>
        {createdDate ? (
          <span className="ml-auto whitespace-nowrap text-xs text-muted-foreground">
            Created {createdDate}
          </span>
        ) : null}
      </CardFooter>
    </Card>
  );
}

VectorDatabaseCard.propTypes = {
  database: PropTypes.object.isRequired,
  onSelect: PropTypes.func.isRequired,
};

function VectorDatabasesSkeleton() {
  return (
    <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <Card key={index} className="flex h-full flex-col justify-between border border-border">
          <CardHeader className="flex flex-row items-start gap-3 p-4">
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
  const [isDetailsDialogOpen, setIsDetailsDialogOpen] = useState(false);
  const [selectedDatabaseId, setSelectedDatabaseId] = useState(null);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const fetchVectorDatabases = useCallback(async ({ showLoading = true } = {}) => {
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
  }, []);

  useEffect(() => {
    fetchVectorDatabases();
  }, [fetchVectorDatabases]);

  const handleDatabaseCreated = useCallback(() => {
    fetchVectorDatabases({ showLoading: false });
  }, [fetchVectorDatabases]);

  const selectedDatabase = useMemo(
    () => vectorDatabases.find((database) => database.id === selectedDatabaseId) || null,
    [selectedDatabaseId, vectorDatabases]
  );

  const handleDetailsDialogChange = useCallback((nextOpen) => {
    setIsDetailsDialogOpen(nextOpen);
    if (!nextOpen) {
      setSelectedDatabaseId(null);
      setUploadError('');
    }
  }, []);

  const handleCardSelect = useCallback((database) => {
    setSelectedDatabaseId(database.id);
    setIsDetailsDialogOpen(true);
  }, []);

  const handleFilesUpload = useCallback(
    async ({ files, database, collection }) => {
      if (!files?.length || !database?.id) {
        return;
      }

      const targetCollectionName = resolveCollectionName(database, collection);
      setIsUploadingFiles(true);
      setUploadError('');

      try {
        await Promise.all(
          files.map((file) => {
            const uploadFormData = new FormData();
            uploadFormData.append('file', file);
            uploadFormData.append('collection_name', targetCollectionName);
            uploadFormData.append('embedding_provider', DEFAULT_EMBEDDING_PROVIDER);
            uploadFormData.append('embedding_model', DEFAULT_EMBEDDING_MODEL);
            uploadFormData.append('chunk_size', String(DEFAULT_CHUNK_SIZE));
            uploadFormData.append('chunk_overlap', String(DEFAULT_CHUNK_OVERLAP));

            return apiClient.post(`/api/v1/vectordb/${database.id}/upload`, uploadFormData, {
              headers: {
                'Content-Type': 'multipart/form-data',
              },
            });
          })
        );

        fetchVectorDatabases({ showLoading: false });
      } catch (uploadErr) {
        const responseData = uploadErr?.response?.data;
        const fallbackMessage =
          responseData?.message ||
          responseData?.error ||
          uploadErr?.message ||
          'Unable to upload files. Please try again.';
        setUploadError(
          typeof fallbackMessage === 'string'
            ? fallbackMessage
            : 'Unable to upload files. Please try again.'
        );
      } finally {
        setIsUploadingFiles(false);
      }
    },
    [fetchVectorDatabases]
  );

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
          className="md:w-auto gap-2"
          onClick={() => setIsCreateDialogOpen(true)}
        >
          <Plus className="h-4 w-4" />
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
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {vectorDatabases.map((database) => (
            <VectorDatabaseCard key={database.id} database={database} onSelect={handleCardSelect} />
          ))}
        </div>
      ) : (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Brain className="h-10 w-10 text-muted-foreground" strokeWidth={1.5} />
            </EmptyMedia>
            <EmptyTitle>No vector databases yet</EmptyTitle>
            <EmptyDescription>
              Create or connect a vector database to see it listed here.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              className="bg-primary text-primary-foreground hover:bg-primary/85"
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
      <VectorDatabaseDetailsDialog
        open={isDetailsDialogOpen}
        onOpenChange={handleDetailsDialogChange}
        selectedDatabase={selectedDatabase}
        onUploadFiles={handleFilesUpload}
        uploadError={uploadError}
        isUploading={isUploadingFiles}
      />
    </section>
  );
}

export default Storage;

function InfoRow({ label, value }) {
  return (
    <div className="space-y-1 rounded-lg border border-border/60 p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-medium break-all text-foreground">{value ?? '—'}</p>
    </div>
  );
}

function CollectionsList({ collections, activeCollectionId, onSelectCollection }) {
  if (!collections?.length) {
    return (
      <div className="rounded-lg border border-dashed border-border/70 bg-muted/30 p-4 text-sm text-muted-foreground">
        No collections available for this database yet.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {collections.map((collection, index) => {
        const identifier = getCollectionIdentifier(collection, index);
        const isActive = identifier === activeCollectionId;
        const documentCount =
          collection.documents_count != null
            ? `${collection.documents_count} document${collection.documents_count === 1 ? '' : 's'}`
            : null;

        return (
          <button
            key={identifier}
            type="button"
            onClick={() => onSelectCollection?.(identifier)}
            className={`w-full rounded-lg border p-3 text-left transition ${
              isActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/60'
            }`}
          >
            <p className="text-sm font-semibold text-foreground break-all">
              {collection.name || collection.id || 'Untitled collection'}
            </p>
            <p className="text-xs text-muted-foreground">
              {documentCount || 'Documents: not available'}
            </p>
          </button>
        );
      })}
    </div>
  );
}

function VectorDatabaseDetailsDialog({
  open,
  onOpenChange,
  selectedDatabase,
  onUploadFiles,
  uploadError,
  isUploading,
}) {
  const fileInputRef = useRef(null);
  const [activeCollectionId, setActiveCollectionId] = useState(null);

  useEffect(() => {
    if (!selectedDatabase?.collections?.length) {
      const resetTimer = setTimeout(() => {
        setActiveCollectionId(null);
      }, 0);
      return () => clearTimeout(resetTimer);
    }

    const updateTimer = setTimeout(() => {
      setActiveCollectionId((previous) => {
        const identifiers = selectedDatabase.collections.map((collection, index) =>
          getCollectionIdentifier(collection, index)
        );
        if (identifiers.includes(previous)) {
          return previous;
        }
        return identifiers[0] ?? null;
      });
    }, 0);

    return () => clearTimeout(updateTimer);
  }, [selectedDatabase]);

  const handleFileInputChange = (event) => {
    const files = Array.from(event.target.files || []);

    if (files.length && selectedDatabase) {
      const activeCollection =
        selectedDatabase.collections?.find((collection, index) => {
          const identifier = getCollectionIdentifier(collection, index);
          return identifier === activeCollectionId;
        }) || null;

      onUploadFiles?.({ files, database: selectedDatabase, collection: activeCollection });
    }

    event.target.value = '';
  };

  const handleUploadClick = () => fileInputRef.current?.click();

  const activeCollection =
    selectedDatabase?.collections?.find((collection, index) => {
      const identifier = getCollectionIdentifier(collection, index);
      return identifier === activeCollectionId;
    }) || null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader className="space-y-1">
          <DialogTitle>Vector database details</DialogTitle>
          <DialogDescription>
            Review the collections stored in this database and upload new knowledge.
          </DialogDescription>
        </DialogHeader>
        {selectedDatabase ? (
          <div className="grid gap-6 sm:grid-cols-[240px_minmax(0,1fr)] sm:gap-x-8">
            <div className="space-y-4 border-b border-border/60 pb-4 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4 sm:border-border/60">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Collections</p>
                  <p className="text-xs text-muted-foreground/80">
                    Select a collection to inspect its details.
                  </p>
                </div>
                {Array.isArray(selectedDatabase.collections) ? (
                  <span className="text-xs text-muted-foreground">
                    {selectedDatabase.collections.length} total
                  </span>
                ) : null}
              </div>
              {selectedDatabase.collections?.length ? (
                <CollectionsList
                  collections={selectedDatabase.collections}
                  activeCollectionId={activeCollectionId}
                  onSelectCollection={setActiveCollectionId}
                />
              ) : (
                <div className="rounded-lg border border-dashed border-border/70 p-4 text-center text-sm text-muted-foreground space-y-3">
                  <p>This database has no collections yet.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={handleUploadClick}
                    disabled={isUploading}
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Uploading…
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        Add files
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
            <div className="space-y-5">
              <div className="flex flex-col gap-1">
                <p className="text-xs uppercase text-muted-foreground">Vector database</p>
                <h2 className="text-2xl font-semibold text-foreground break-all">
                  {selectedDatabase.name || 'Untitled vector store'}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {selectedDatabase.description || 'No description available.'}
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <InfoRow label="ID" value={selectedDatabase.id} />
                <InfoRow label="Provider" value={selectedDatabase.provider || '—'} />
                <InfoRow label="Status" value={selectedDatabase.status || 'unknown'} />
                <InfoRow
                  label="Created"
                  value={formatDateTime(selectedDatabase.created_at) || '—'}
                />
                <InfoRow
                  label="Updated"
                  value={formatDateTime(selectedDatabase.updated_at) || '—'}
                />
                <InfoRow
                  label="Collections"
                  value={
                    Array.isArray(selectedDatabase.collections)
                      ? selectedDatabase.collections.length
                      : (selectedDatabase.collections_count ?? '0')
                  }
                />
              </div>
              <div className="space-y-3 rounded-lg border border-border/70 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase text-muted-foreground">Collection</p>
                    <h3 className="text-lg font-semibold text-foreground break-all">
                      {activeCollection?.name ||
                        activeCollection?.id ||
                        'Select or create a collection'}
                    </h3>
                  </div>
                </div>
                {activeCollection ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoRow
                      label="Collection ID"
                      value={activeCollection.id || activeCollection.name || '—'}
                    />
                    <InfoRow
                      label="Documents"
                      value={
                        activeCollection.documents_count != null
                          ? `${activeCollection.documents_count}`
                          : 'Not available'
                      }
                    />
                    <InfoRow
                      label="Created"
                      value={
                        activeCollection.created_at
                          ? formatDateTime(activeCollection.created_at)
                          : '—'
                      }
                    />
                    <InfoRow
                      label="Updated"
                      value={
                        activeCollection.updated_at
                          ? formatDateTime(activeCollection.updated_at)
                          : '—'
                      }
                    />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Collections will appear here as soon as files are uploaded.
                  </p>
                )}
              </div>
              <div className="space-y-3 rounded-lg border border-border/70 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Files attached</h3>
                    <p className="text-xs text-muted-foreground">
                      Upload files to add new knowledge to this database.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="gap-2"
                    onClick={handleUploadClick}
                    disabled={isUploading}
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Uploading…
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        Add files
                      </>
                    )}
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileInputChange}
                  />
                </div>
                {uploadError ? (
                  <div className="rounded-lg border border-destructive/60 bg-destructive/10 p-3 text-sm text-destructive">
                    {uploadError}
                  </div>
                ) : null}
                <div className="rounded-lg border border-dashed border-border/60 p-3 text-sm text-muted-foreground">
                  {activeCollection
                    ? 'Upload files to expand this collection. File-level metadata is not yet available.'
                    : 'This database has no collections yet. Uploading files will create one automatically.'}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground">
            No database selected.
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
