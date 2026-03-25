import { useEffect, useState, useCallback } from 'react';
import { Check, MoreVertical, Plus, Search } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { StepFieldHint } from './StepFieldHint';
import apiClient from '@/lib/apiClient';
import { CreateVectorDatabaseDialog } from '@/components/vectordb/CreateVectorDatabaseDialog';
import { cn } from '@/lib/utils';
import { Input } from '../ui/input';
import { ButtonGroup } from '../ui/button-group';

function formatRelativeTime(isoString) {
  if (!isoString) return '';

  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  if (diffMs < 0) return 'in the future';

  const seconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (seconds < 60) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
  if (hours < 24) return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
  if (days < 30) return `${days} day${days !== 1 ? 's' : ''} ago`;
  if (months < 12) return `${months} month${months !== 1 ? 's' : ''} ago`;

  return `${years} year${years !== 1 ? 's' : ''} ago`;
}

export function VectorDatabaseStep({ values, errors, showValidation, onFieldChange }) {
  const [databases, setDatabases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCreateDbModalOpen, setIsCreateDbModalOpen] = useState(false);
  const [modalDatabaseId, setModalDatabaseId] = useState('');

  const selectedDbIds = values.vectorDbIds || [];
  const [searchQuery, setSearchQuery] = useState('');

  const fetchDatabases = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setIsLoading(true);
    }

    let data = [];

    try {
      const response = await apiClient.get('/api/v1/vectordb');
      data = response?.data?.data || [];
      setDatabases(data);
    } catch (error) {
      console.error('Failed to load vector databases', error);
      setDatabases([]);
    } finally {
      if (showLoading) {
        setIsLoading(false);
      }
    }

    return data;
  }, []);

  // Fetch vector databases
  useEffect(() => {
    fetchDatabases();
  }, [fetchDatabases]);

  // Hydrate full vectorDb objects from API data + stored IDs (e.g., on edit)
  useEffect(() => {
    if (!databases.length || !selectedDbIds.length) {
      return;
    }

    const selectedDatabases = databases.filter((db) => selectedDbIds.includes(db.id));
    onFieldChange('vectorDb', selectedDatabases);
  }, [databases, selectedDbIds, onFieldChange]);

  // 🔍 Filter logic
  const filteredDatabases = databases.filter((db) => {
    const query = searchQuery.toLowerCase();
    return (
      db.name.toLowerCase().includes(query) || (db.description || '').toLowerCase().includes(query)
    );
  });

  // When a database is selected, toggle it in the selection array
  // Store both selected IDs and full DB objects, and auto-select collections
  const handleDatabaseSelect = useCallback(
    (db) => {
      let newSelectedDbIds;

      // Toggle: if already selected, remove it; otherwise add it
      if (selectedDbIds.includes(db.id)) {
        newSelectedDbIds = selectedDbIds.filter((id) => id !== db.id);
      } else {
        newSelectedDbIds = [...selectedDbIds, db.id];
      }

      onFieldChange('vectorDbIds', newSelectedDbIds);

      // Store full DB objects for all selected IDs
      const selectedDatabases = databases.filter((database) =>
        newSelectedDbIds.includes(database.id)
      );
      onFieldChange('vectorDb', selectedDatabases);

      // Collect all collections from all selected databases
      const allCollectionIds = selectedDatabases.flatMap((database) =>
        (database.collections || []).map((col) => col.id)
      );

      onFieldChange('collectionIds', allCollectionIds);
      onFieldChange('databaseHasCollections', allCollectionIds.length > 0);
    },
    [databases, onFieldChange, selectedDbIds]
  );

  // Open modal to view collections
  const handleOpenModal = useCallback(() => {
    setIsModalOpen(true);
  }, []);

  const handleOpenCreateModal = useCallback(() => {
    setIsCreateDbModalOpen(true);
  }, []);

  const handleAfterDatabaseCreated = useCallback(
    async ({ databaseId }) => {
      if (!databaseId) {
        return;
      }
      const latestDatabases = await fetchDatabases({ showLoading: false });
      const newDb = latestDatabases.find((db) => db.id === databaseId);
      const hasCollections = newDb?.collections && newDb.collections.length > 0;

      // Add the new database to the vectorDbIds array
      const updatedDbIds = [...selectedDbIds, databaseId];
      onFieldChange('vectorDbIds', updatedDbIds);
      // Keep vectorDb in sync as full DB objects
      const updatedSelectedDbs = latestDatabases.filter((db) => updatedDbIds.includes(db.id));
      onFieldChange('vectorDb', updatedSelectedDbs);
      onFieldChange('databaseHasCollections', Boolean(hasCollections));

      // Collect all collections from all selected databases (including the new one)
      const allSelectedDatabases = latestDatabases.filter((db) => updatedDbIds.includes(db.id));
      const allCollectionIds = allSelectedDatabases.flatMap((db) =>
        (db.collections || []).map((col) => col.id)
      );
      onFieldChange('collectionIds', allCollectionIds);

      setIsCreateDbModalOpen(false);
    },
    [fetchDatabases, onFieldChange, selectedDbIds]
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-sm text-muted-foreground">Loading vector databases...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="space-y-4">
        <div className="mx-auto flex w-full flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col gap-1 text-center md:text-left">
            <Label className="text-lg font-bold">Attach Knowledge Hub (Optional)</Label>
            <p className="text-sm text-muted-foreground">
              Connect one or more knowledge stores to ground your agent with relevant context.
            </p>
          </div>
        </div>
        <div className="flex justify-between">
          {/* Search Input */}
          <ButtonGroup>
            <Input
              id="input-button-group"
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <Button variant="outline">
              <Search />
            </Button>
          </ButtonGroup>

          <Button variant="secondary" onClick={handleOpenCreateModal}>
            <Plus className="h-4 w-4" />
            Add knowledge Hub
          </Button>
        </div>
        {filteredDatabases.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            {searchQuery ? 'No matching databases found' : 'No vector databases available'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredDatabases.map((db) => {
              const isSelected = selectedDbIds.includes(db.id);
              const collectionsCount = db.collections?.length || 0;
              const dbUpdated_at = formatRelativeTime(db?.updated_at);

              return (
                <Card
                  key={db.id}
                  className={cn(
                    'relative cursor-pointer transition-all hover:shadow-md overflow-hidden',
                    isSelected ? 'border-primary' : 'border-border hover:border-primary/50'
                  )}
                  onClick={() => handleDatabaseSelect(db)}
                >
                  {isSelected && (
                    <span className="absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-br-2xl bg-primary text-white">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                  <CardHeader className="flex flex-row items-start gap-3 p-2 pl-4">
                    {/* <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted flex-shrink-0">
                      <Database className="h-5 w-5 text-muted-foreground" />
                    </div> */}
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-base truncate mb-1 font-medium text-secondary-foreground">
                        {db.name}
                      </CardTitle>
                      {db.description && (
                        <CardDescription className="text-xs line-clamp-2 text-secondary-foreground">
                          {db.description}
                        </CardDescription>
                      )}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-4 w-4 flex-shrink-0s"
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            setModalDatabaseId(db.id);
                            handleOpenModal();
                          }}
                          disabled={collectionsCount === 0}
                        >
                          View Collections
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </CardHeader>
                  <CardFooter className="flex items-center justify-start border-t border-border border-dotted px-4 py-3 gap-4">
                    <span className="text-xs text-muted-foreground">
                      Files:{' '}
                      <span className="text-secondary-foreground">{collectionsCount}</span>{' '}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Updated:{' '}
                      <span className="text-secondary-foreground">{dbUpdated_at}</span>{' '}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Used By: <span className="text-secondary-foreground">{''}</span>{' '}
                    </span>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
        <div className="mx-auto w-full max-w-4xl text-center md:text-left">
          <StepFieldHint
            message={errors.vectorDbIds || errors.collectionIds}
            showValidation={showValidation}
            fallback="Select vector databases to connect to your knowledge base."
          />
        </div>
      </div>

      {/* Collection View Modal */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) setModalDatabaseId('');
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Collections</DialogTitle>
            <DialogDescription>
              Collections available in {databases.find((db) => db.id === modalDatabaseId)?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto py-4">
            {(() => {
              const modalDatabase = databases.find((db) => db.id === modalDatabaseId);
              const collections = modalDatabase?.collections || [];

              return collections.length > 0 ? (
                <div className="space-y-2">
                  {collections.map((collection) => (
                    <div
                      key={collection.id}
                      className="flex items-center gap-3 rounded-lg border border-border p-3"
                    >
                      <div className="flex-1">
                        <div className="text-sm font-medium text-foreground">{collection.name}</div>
                        <div className="text-xs text-muted-foreground">
                          Collection ID: {collection.id}
                        </div>
                      </div>
                    </div>
                  ))}{' '}
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No collections available
                </div>
              );
            })()}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CreateVectorDatabaseDialog
        open={isCreateDbModalOpen}
        onOpenChange={setIsCreateDbModalOpen}
        onDatabaseCreated={handleAfterDatabaseCreated}
      />
    </div>
  );
}
