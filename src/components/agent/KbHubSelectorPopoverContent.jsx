import { useState, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Search, Plus, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';

import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub';
import apiClient from '@/lib/apiClient';
import { queryClient } from '@/lib/queryUtils';
import { KHUB_RESOURCES, DEFAULT_VECTOR_DB_PROVIDER } from '@/constants';

function buildCollectionName(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

/**
 * Reusable hub selector popover content.
 * Handles search, list, create-new flow.
 * Calls onSelectHub(hubId, hub) when a hub is selected or created.
 */
export function KbHubSelectorPopoverContent({ selectedHubId, onSelectHub, disabled }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreatingHub, setIsCreatingHub] = useState(false);
  const [newHubName, setNewHubName] = useState('');
  const [isCreatingHubLoading, setIsCreatingHubLoading] = useState(false);
  const [optimisticHub, setOptimisticHub] = useState(null);

  const { knowledgeHub, isLoading, error } = useKnowledgeHub();

  const allHubs = useMemo(() => {
    if (!optimisticHub || knowledgeHub.some((h) => h.id === optimisticHub.id)) return knowledgeHub;
    return [optimisticHub, ...knowledgeHub];
  }, [knowledgeHub, optimisticHub]);

  const filteredHubs = useMemo(() => {
    if (!searchQuery.trim()) return allHubs;
    const q = searchQuery.toLowerCase();
    return allHubs.filter((h) => h.name?.toLowerCase().includes(q));
  }, [allHubs, searchQuery]);

  const handleSelectHub = (hub) => {
    onSelectHub(hub.id, hub);
    setSearchQuery('');
  };

  const handleCreateHub = async () => {
    const trimmed = newHubName.trim();
    if (!trimmed) return;

    setIsCreatingHubLoading(true);
    try {
      const collectionName = buildCollectionName(trimmed);
      const response = await apiClient.post('/api/v1/vectordb', {
        name: trimmed,
        description: '',
        provider: DEFAULT_VECTOR_DB_PROVIDER,
        collection: collectionName,
      });
      const createdDb = response?.data?.data;
      if (!createdDb?.id) throw new Error('Failed to create knowledge hub');

      queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
      const newHub = {
        id: createdDb.id,
        name: trimmed,
        collection: createdDb.collection || collectionName,
        collections:
          createdDb.collections ||
          (createdDb.collection ? [{ name: createdDb.collection }] : [{ name: collectionName }]),
      };
      setOptimisticHub(newHub);
      setIsCreatingHub(false);
      setNewHubName('');
      toast.success(`Knowledge hub "${trimmed}" created`);
      onSelectHub(createdDb.id, newHub);
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create knowledge hub');
    } finally {
      setIsCreatingHubLoading(false);
    }
  };

  return (
    <>
      {/* Search */}
      <div className="p-2 border-b border-border/40">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <Input
            data-testid="kb-hub-selector-search"
            placeholder="Search Knowledge Hub..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-7 h-8 text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
            autoFocus
          />
        </div>
      </div>

      {/* Hub list */}
      <div data-testid="kb-hub-selector-list" className="max-h-[200px] overflow-y-auto">
        {isLoading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <p className="text-xs text-destructive p-3 text-center">{error}</p>
        ) : filteredHubs.length === 0 ? (
          <p
            data-testid="kb-hub-no-hubs-text"
            className="text-xs text-muted-foreground p-3 text-center"
          >
            {searchQuery ? 'No hubs match your search' : 'No knowledge hubs available'}
          </p>
        ) : (
          filteredHubs.map((hub) => {
            const fileCount = hub.collections?.length || 0;
            const isSelected = selectedHubId === hub.id;
            return (
              <button
                key={hub.id}
                data-testid={`kb-hub-item-${hub.id}`}
                type="button"
                onClick={() => handleSelectHub(hub)}
                disabled={disabled}
                className={cn(
                  'w-full text-left px-3 py-2 hover:bg-accent transition-colors focus:outline-none flex items-center gap-2',
                  isSelected && 'bg-accent',
                  disabled && 'opacity-50 cursor-not-allowed'
                )}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{hub.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {fileCount} {fileCount === 1 ? 'File' : 'Files'}
                  </p>
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 text-green-500 flex-shrink-0" />}
              </button>
            );
          })
        )}
      </div>

      {/* Create new hub */}
      <div className="p-1 border-t border-border/40">
        {!isCreatingHub ? (
          <Button
            data-testid="kb-hub-selector-create-btn"
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsCreatingHub(true)}
            disabled={disabled}
            className="w-full md:text-sm gap-2"
          >
            <Plus className="h-3.5 w-3.5  flex-shrink-0" />
            Create new knowledge hub
          </Button>
        ) : (
          <div className="p-2 space-y-2">
            <Input
              data-testid="kb-hub-name-input"
              placeholder="Hub name..."
              value={newHubName}
              onChange={(e) => setNewHubName(e.target.value)}
              className="h-8 text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateHub();
                if (e.key === 'Escape') {
                  setIsCreatingHub(false);
                  setNewHubName('');
                }
              }}
              autoFocus
            />
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                data-testid="kb-hub-create-cancel"
                variant="outline"
                size="sm"
                className="h-7 md:text-xs px-2 whitespace-nowrap"
                onClick={() => {
                  setIsCreatingHub(false);
                  setNewHubName('');
                }}
                disabled={isCreatingHubLoading}
              >
                Cancel
              </Button>
              <Button
                data-testid="kb-hub-create-submit"
                size="sm"
                className="h-7 md:text-xs px-2 whitespace-nowrap"
                onClick={handleCreateHub}
                disabled={!newHubName.trim() || isCreatingHubLoading}
              >
                {isCreatingHubLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  'Create & select'
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

KbHubSelectorPopoverContent.propTypes = {
  selectedHubId: PropTypes.string,
  onSelectHub: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

export default KbHubSelectorPopoverContent;
