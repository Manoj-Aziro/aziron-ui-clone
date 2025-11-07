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

export function VectorDatabaseStep({ values, errors, showValidation, onFieldChange }) {
  const [databases, setDatabases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [tempCollectionIds, setTempCollectionIds] = useState([]);
  const [modalError, setModalError] = useState('');

  const selectedDbId = values.vectorDbId || '';
  const selectedCollectionIds = values.collectionIds || [];

  // Find the selected database
  const selectedDatabase = databases.find((db) => db.id === selectedDbId);

  // Fetch vector databases
  useEffect(() => {
    let mounted = true;

    async function loadDatabases() {
      try {
        setIsLoading(true);
        const response = await apiClient.get('/api/v1/vectordb');
        const data = response?.data?.data || [];

        if (mounted) {
          setDatabases(data);
        }
      } catch (error) {
        console.error('Failed to load vector databases', error);
        if (mounted) {
          setDatabases([]);
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    loadDatabases();

    return () => {
      mounted = false;
    };
  }, []);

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

  // Open modal with current selections
  const handleOpenModal = useCallback(() => {
    setTempCollectionIds([...selectedCollectionIds]);
    setModalError('');
    setIsModalOpen(true);
  }, [selectedCollectionIds]);

  // Handle collection toggle in modal
  // Prevent deselecting if it's the last selected collection
  const handleToggleCollection = useCallback(
    (collectionId) => {
      setModalError('');
      setTempCollectionIds((prev) => {
        if (prev.includes(collectionId)) {
          // Trying to deselect - check if it's the last one
          if (prev.length === 1) {
            setModalError('At least one collection must be selected.');
            return prev; // Don't change selection
          }
          return prev.filter((id) => id !== collectionId);
        }
        return [...prev, collectionId];
      });
    },
    []
  );

  // Select all collections
  const handleSelectAll = useCallback(() => {
    if (selectedDatabase?.collections) {
      const allCollectionIds = selectedDatabase.collections.map((col) => col.id);
      setTempCollectionIds(allCollectionIds);
    }
  }, [selectedDatabase]);

  // Deselect all collections (but keep at least one)
  const handleDeselectAll = useCallback(() => {
    if (selectedDatabase?.collections && selectedDatabase.collections.length > 0) {
      // Keep only the first collection selected
      const firstCollectionId = selectedDatabase.collections[0].id;
      setTempCollectionIds([firstCollectionId]);
      setModalError('');
    }
  }, [selectedDatabase]);

  // Confirm collection selection changes
  const handleConfirmCollections = useCallback(() => {
    // Ensure at least one collection is selected
    if (tempCollectionIds.length === 0) {
      setModalError('At least one collection must be selected.');
      return;
    }
    onFieldChange('collectionIds', tempCollectionIds);
    setModalError('');
    setIsModalOpen(false);
  }, [tempCollectionIds, onFieldChange]);

  // Get selected collections count
  const selectedCount = selectedCollectionIds.length;
  const totalCollections = selectedDatabase?.collections?.length || 0;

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
        <div className="mx-auto w-full max-w-4xl">
          <div className="flex flex-col gap-1 text-center md:text-left">
            <Label className="text-base font-semibold">Select Vector Database</Label>
            <p className="text-sm text-muted-foreground">
              Connect a knowledge store to ground your agent (optional).
            </p>
          </div>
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
            fallback="Select a vector database to connect to your knowledge base (optional)."
          />
        </div>
      </div>

      {/* Collection Selection Modal */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) {
            setModalError('');
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Select Collections</DialogTitle>
            <DialogDescription>
              Choose which collections from {selectedDatabase?.name} to use for this agent.
            </DialogDescription>
          </DialogHeader>
          {selectedDatabase?.collections && selectedDatabase.collections.length > 0 && (
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="text-sm text-muted-foreground">
                Select at least one collection
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={handleSelectAll}>
                  Select All
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDeselectAll}
                  disabled={tempCollectionIds.length <= 1}
                >
                  Deselect All (Min 1)
                </Button>
              </div>
            </div>
          )}
          {modalError && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {modalError}
            </div>
          )}
          <div className="max-h-[400px] overflow-y-auto py-4">
            {selectedDatabase?.collections && selectedDatabase.collections.length > 0 ? (
              <div className="space-y-2">
                {selectedDatabase.collections.map((collection) => {
                  const isChecked = tempCollectionIds.includes(collection.id);
                  return (
                    <label
                      key={collection.id}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-accent"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleCollection(collection.id)}
                        disabled={isChecked && tempCollectionIds.length === 1}
                        className="h-4 w-4 rounded border-border text-primary focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                      <div className="flex-1">
                        <div className="text-sm font-medium text-foreground">
                          {collection.name}
                        </div>
                        <div className="text-xs text-muted-foreground">Collection ID: {collection.id}</div>
                      </div>
                    </label>
                  );
                })}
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
            <Button onClick={handleConfirmCollections}>
              Confirm ({tempCollectionIds.length} selected)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
