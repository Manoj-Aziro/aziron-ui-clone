import { useEffect, useState, useCallback } from 'react';
import { Database, Check, ChevronRight } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StepFieldHint } from './StepFieldHint';
import apiClient from '@/lib/apiClient';
import { CreateVectorDatabaseDialog } from '@/components/vectordb/CreateVectorDatabaseDialog';

export function VectorDatabaseStep({ values, errors, showValidation, onFieldChange }) {
  const [databases, setDatabases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCreateDbModalOpen, setIsCreateDbModalOpen] = useState(false);

  const selectedDbId = values.vectorDbId || '';
  const selectedCollectionIds = values.collectionIds || [];

  // Find the selected database
  const selectedDatabase = databases.find((db) => db.id === selectedDbId);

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

  // When a database is selected, automatically select all collections
  // If clicking the same database, deselect it
  const handleDatabaseSelect = useCallback(
    (dbId) => {
      // Toggle: if clicking the same DB, deselect it
      if (dbId === selectedDbId) {
        onFieldChange('vectorDbId', '');
        onFieldChange('collectionIds', []);
        onFieldChange('databaseHasCollections', false);
        return;
      }

      // Select new database
      onFieldChange('vectorDbId', dbId);
      const selectedDb = databases.find((db) => db.id === dbId);
      const hasCollections = selectedDb?.collections && selectedDb.collections.length > 0;
      onFieldChange('databaseHasCollections', hasCollections);
      
      if (hasCollections) {
        const allCollectionIds = selectedDb.collections.map((col) => col.id);
        onFieldChange('collectionIds', allCollectionIds);
      } else {
        onFieldChange('collectionIds', []);
      }
    },
    [databases, onFieldChange, selectedDbId]
  );

  // Open modal to view collections
  const handleOpenModal = useCallback(() => {
    setIsModalOpen(true);
  }, []);

  const handleOpenCreateModal = useCallback(() => {
    setIsCreateDbModalOpen(true);
  }, []);

  // Get selected collections count
  const selectedCount = selectedCollectionIds.length;
  const totalCollections = selectedDatabase?.collections?.length || 0;

  const handleDatabaseCreated = useCallback(
    async ({ databaseId }) => {
      if (!databaseId) {
        return;
      }
      const latestDatabases = await fetchDatabases({ showLoading: false });
      const newDb = latestDatabases.find((db) => db.id === databaseId);
      const hasCollections = newDb?.collections && newDb.collections.length > 0;

      onFieldChange('vectorDbId', databaseId);
      onFieldChange('databaseHasCollections', Boolean(hasCollections));
      onFieldChange(
        'collectionIds',
        hasCollections ? newDb.collections.map((collection) => collection.id) : []
      );
      setIsCreateDbModalOpen(false);
    },
    [fetchDatabases, onFieldChange]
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
            <Label className="text-base font-semibold">Select Vector Database <span className="text-xs text-muted-foreground">(Optional)</span></Label>
            <p className="text-sm text-muted-foreground">
              Connect a knowledge store to ground your agent. You can skip this step if not needed.
            </p>
          </div>
          <Button type="button" className="w-full md:w-auto" onClick={handleOpenCreateModal}>
            Create Database
          </Button>
        </div>
        {databases.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            No vector databases available
          </div>
        ) : (
          <div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-4 md:grid-cols-2">
            {databases.map((db) => {
              const isSelected = db.id === selectedDbId;
              return (
                <Card
                  key={db.id}
                  className={`cursor-pointer transition-all hover:shadow-md ${
                    isSelected
                      ? 'border-primary bg-primary/5 ring-2 ring-primary ring-offset-2'
                      : 'border-border hover:border-primary/50'
                  }`}
                  onClick={() => handleDatabaseSelect(db.id)}
                >
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                            isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted'
                          }`}
                        >
                          <Database className="h-5 w-5" />
                        </div>
                        <div className="flex-1">
                          <CardTitle className="text-base">{db.name}</CardTitle>
                          <CardDescription className="mt-1">
                            {db.type} • {db.status}
                          </CardDescription>
                        </div>
                      </div>
                      {isSelected && (
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    {db.description && (
                      <p className="mt-2 text-sm text-muted-foreground">{db.description}</p>
                    )}
                  </CardHeader>
                  {isSelected && (
                    <CardContent>
                      {db.collections && db.collections.length > 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenModal();
                          }}
                          className="flex w-full items-center justify-between rounded-lg border border-border bg-background p-3 transition-colors hover:bg-accent"
                        >
                          <div className="flex items-center gap-2">
                            <Database className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium">
                              {selectedCount} of {totalCollections} collections selected
                            </span>
                          </div>
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </button>
                      ) : (
                        <div className="rounded-lg border border-border bg-background p-3 text-center text-sm text-muted-foreground">
                          No collections available for this database
                        </div>
                      )}
                    </CardContent>
                  )}
                </Card>
              );
            })}
          </div>
        )}
        <div className="mx-auto w-full max-w-4xl text-center md:text-left">
          <StepFieldHint
            message={errors.vectorDbId || errors.collectionIds}
            showValidation={showValidation}
            fallback="Select a vector database to connect to your knowledge base."
          />
        </div>
      </div>

      {/* Collection View Modal */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Collections</DialogTitle>
            <DialogDescription>
              Collections available in {selectedDatabase?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto py-4">
            {selectedDatabase?.collections && selectedDatabase.collections.length > 0 ? (
              <div className="space-y-2">
                {selectedDatabase.collections.map((collection) => (
                  <div
                    key={collection.id}
                    className="flex items-center gap-3 rounded-lg border border-border p-3"
                  >
                    <div className="flex-1">
                      <div className="text-sm font-medium text-foreground">
                        {collection.name}
                      </div>
                      <div className="text-xs text-muted-foreground">Collection ID: {collection.id}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                No collections available
              </div>
            )}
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
        onDatabaseCreated={handleDatabaseCreated}
      />
    </div>
  );
}
