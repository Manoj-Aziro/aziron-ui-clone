import { useEffect, useState, useCallback } from 'react';
import { Check, MoreVertical, Database } from 'lucide-react';
import PropTypes from 'prop-types';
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

export function VectorDatabaseStep({ values, errors, showValidation, onFieldChange }) {
  const [databases, setDatabases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCreateDbModalOpen, setIsCreateDbModalOpen] = useState(false);
  const [modalDatabaseId, setModalDatabaseId] = useState('');

  const selectedDbIds = values.vectorDbIds || [];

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

  // When a database is selected, toggle it in the selection array
  // Automatically select all collections from all selected databases
  const handleDatabaseSelect = useCallback(
    (dbId) => {
      let newSelectedDbIds;

      // Toggle: if already selected, remove it; otherwise add it
      if (selectedDbIds.includes(dbId)) {
        newSelectedDbIds = selectedDbIds.filter((id) => id !== dbId);
      } else {
        newSelectedDbIds = [...selectedDbIds, dbId];
      }

      onFieldChange('vectorDbIds', newSelectedDbIds);

      // Collect all collections from all selected databases
      const selectedDatabases = databases.filter((db) => newSelectedDbIds.includes(db.id));
      const allCollectionIds = selectedDatabases.flatMap((db) =>
        (db.collections || []).map((col) => col.id)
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
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col gap-1 text-center md:text-left">
            <Label className="text-base font-semibold">
              Select Vector Database{' '}
              <span className="text-xs text-muted-foreground">(Optional)</span>
            </Label>
            <p className="text-sm text-muted-foreground">
              Connect a knowledge store to ground your agent (optional).
            </p>
          </div>
          <Button
            data-testid="create-database-button"
            type="button"
            className="w-full md:w-auto"
            onClick={handleOpenCreateModal}
          >
            Create Database
          </Button>
        </div>
        {databases.length === 0 ? (
          <div
            data-testid="vector-db-empty-state"
            className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground"
          >
            No vector databases available
          </div>
        ) : (
          <div
            data-testid="vector-db-grid"
            className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-4 md:grid-cols-2"
          >
            {databases.map((db) => {
              const isSelected = selectedDbIds.includes(db.id);
              const collectionsCount = db.collections?.length || 0;
              return (
                <Card
                  key={db.id}
                  data-testid={`vector-db-card-${db.id}`}
                  className={cn(
                    'relative cursor-pointer transition-all hover:shadow-md overflow-hidden',
                    isSelected
                      ? 'border-emerald-500/60 bg-emerald-500/5'
                      : 'border-border hover:border-primary/50'
                  )}
                  onClick={() => handleDatabaseSelect(db.id)}
                >
                  {isSelected && (
                    <span className="absolute left-0 top-0 flex h-7 w-7 items-center justify-center rounded-br-2xl bg-emerald-500 text-white">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                  <CardHeader className="flex flex-row items-start gap-3 p-4 pl-6">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted flex-shrink-0">
                      <Database className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-base truncate mb-1">{db.name}</CardTitle>
                      {db.description && (
                        <CardDescription className="text-sm line-clamp-2">
                          {db.description}
                        </CardDescription>
                      )}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 flex-shrink-0"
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
                  <CardFooter className="flex items-center justify-end border-t border-border px-4 py-3">
                    <span className="text-xs text-muted-foreground">{collectionsCount} Files</span>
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

VectorDatabaseStep.propTypes = {
  values: PropTypes.shape({
    vectorDbIds: PropTypes.arrayOf(PropTypes.oneOfType([PropTypes.string, PropTypes.number])),
  }).isRequired,
  errors: PropTypes.shape({
    vectorDbIds: PropTypes.node,
    collectionIds: PropTypes.node,
  }).isRequired,
  showValidation: PropTypes.bool.isRequired,
  onFieldChange: PropTypes.func.isRequired,
};
