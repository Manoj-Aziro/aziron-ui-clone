import { useState, useMemo, useEffect } from 'react';
import PropTypes from 'prop-types';
import { Search, Database, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import FilePreviewThumbnail from './FilePreviewThumbnail';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub';
import { cn } from '@/lib/utils';
import apiClient from '@/lib/apiClient';
import { StorageIcon } from '@/components/icons/sidebar-icons';
import { toggleModal, setTabValue, addFilesFromFolders } from '@/redux/slices/kHubSlice';
import { useDispatch } from 'react-redux';
import { KHUB_RESOURCES } from '@/constants';
import {
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
  DB_NAME,
} from '@/constants';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import { tabsList } from '@/components/knowledge-hub/comp/tabs-list';
import { initDB, storeFile } from '@/components/knowledge-hub/utils';
import { queryClient } from '@/lib/queryUtils';

/**
 * AddToKnowledgeHubModal Component
 * Modal for adding uploaded files from agent chat to existing knowledge hubs
 * or creating a new knowledge hub
 */
export function AddToKnowledgeHubModal({ open, onOpenChange, uploadedFiles, onSuccess }) {
  const dispatch = useDispatch();
  const { knowledgeHub, isLoading, error } = useKnowledgeHub();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKHubId, setSelectedKHubId] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  // Local state to manage files within modal (independent from chat)
  const [modalFiles, setModalFiles] = useState([]);

  // Sync modalFiles only when modal opens, preserving user removals during modal session
  useEffect(() => {
    if (open) {
      setModalFiles(uploadedFiles || []);
    }
  }, [open, uploadedFiles]);

  // Filter knowledge hubs based on search query
  const filteredKnowledgeHubs = useMemo(() => {
    if (!searchQuery.trim()) return knowledgeHub;

    const query = searchQuery.toLowerCase();
    return knowledgeHub.filter(
      (hub) =>
        hub.name?.toLowerCase().includes(query) || hub.description?.toLowerCase().includes(query)
    );
  }, [knowledgeHub, searchQuery]);

  // Handle knowledge hub selection (single select)
  const handleKHubSelect = (hubId) => {
    setSelectedKHubId((prev) => (prev === hubId ? null : hubId));
  };

  // Handle removing file from modal (doesn't affect chat)
  const handleRemoveFileFromModal = (fileId) => {
    setModalFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  // Handle creating a new knowledge hub
  const handleCreateKnowledgeHub = async () => {
    try {
      // Get the File objects from file registry
      const files = modalFiles
        .filter((f) => f.fileRefId && (f.status === 'uploaded' || f.status === 'completed'))
        .map((f) => {
          const file = fileRegistry.get(f.fileRefId);
          if (!file) {
            console.warn(`File not found in registry: ${f.name}`);
            return null;
          }
          return file;
        })
        .filter(Boolean);

      if (files.length === 0) {
        toast.error('No valid files found to create knowledge hub');
        return;
      }

      // Close current modal first
      onOpenChange(false);

      // Reset the knowledge hub state by closing and reopening
      // This ensures a clean slate and prevents interference with existing modals
      dispatch(toggleModal(false));

      // Initialize IndexedDB for knowledge hub
      const db = await initDB(DB_NAME);

      // Store files in IndexedDB and prepare enriched file data
      const enrichedFiles = await Promise.all(
        files.map(async (file) => {
          const id = await storeFile(db, file);
          return {
            id: id,
            name: file.name,
            size: file.size,
            date: file.lastModified,
            isChecked: false,
          };
        })
      );

      // Pre-populate the knowledge hub with files
      dispatch(addFilesFromFolders(enrichedFiles));

      // Set tab to files-list (skip upload step) by stable `val`, not index
      const filesListTab = tabsList.find((tab) => tab.val === 'files-list');
      if (filesListTab) {
        dispatch(setTabValue(filesListTab.val));
      } else {
        console.warn('files-list tab not found in tabsList configuration');
      }

      // Open knowledge hub creation modal with ADD mode
      dispatch(toggleModal(FILE_UPLOAD_MODE.ADD));
    } catch (error) {
      console.error('Error preparing knowledge hub creation:', error);
      toast.error('Failed to prepare files for knowledge hub creation');
    }
  };

  // Handle uploading files to selected knowledge hub
  const handleUpload = async () => {
    if (!selectedKHubId) {
      toast.error('Please select a knowledge hub');
      return;
    }

    if (!modalFiles || modalFiles.length === 0) {
      toast.error('No files to upload');
      return;
    }

    setIsUploading(true);

    try {
      // Get the File objects from file registry using fileRefId
      const files = modalFiles
        .filter((f) => f.fileRefId && (f.status === 'uploaded' || f.status === 'completed'))
        .map((f) => {
          const file = fileRegistry.get(f.fileRefId);
          if (!file) {
            console.warn(`File not found in registry: ${f.name}`);
            return null;
          }
          return file;
        })
        .filter(Boolean);

      if (files.length === 0) {
        throw new Error('No valid files found to upload');
      }

      // Find the selected knowledge hub to get its collection name
      const selectedHub = knowledgeHub.find((hub) => hub.id === selectedKHubId);
      if (!selectedHub) {
        throw new Error('Selected knowledge hub not found');
      }

      // Get the collection name from the hub
      const collectionName =
        selectedHub.collections?.[0]?.name || selectedHub.collection || 'default_collection';

      // Prepare FormData for file upload
      const formData = new FormData();
      formData.append('collection_name', collectionName);
      formData.append('embedding_provider', DEFAULT_EMBEDDING_PROVIDER);
      formData.append('embedding_model', DEFAULT_EMBEDDING_MODEL);
      formData.append('chunk_size', String(DEFAULT_CHUNK_SIZE));
      formData.append('chunk_overlap', String(DEFAULT_CHUNK_OVERLAP));

      // Append all files
      files.forEach((file) => {
        formData.append('files', file);
      });

      // Upload files to the knowledge hub
      await apiClient.post(`/api/v1/vectordb/${selectedKHubId}/upload/multiple`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      toast.success(
        `Successfully added ${files.length} file${files.length > 1 ? 's' : ''} to knowledge hub`
      );

      // Invalidate knowledge hub queries to refresh the data
      queryClient.invalidateQueries({
        queryKey: [KHUB_RESOURCES],
        refetchType: 'all',
      });

      // Reset state
      setSelectedKHubId(null);
      setSearchQuery('');
      onOpenChange(false);

      // Notify parent component of success
      if (onSuccess) {
        onSuccess();
      }
    } catch (err) {
      console.error('Failed to upload files to knowledge hub:', err);
      toast.error(
        err.response?.data?.message ||
          err.message ||
          'Failed to add files to knowledge hub. Please try again.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Format date
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return 'N/A';
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-lg">Add to Knowledge Hub</DialogTitle>
          <DialogDescription className="text-xs">
            Index your files for AI retrieval
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Selected Files Section */}
          <div className="max-w-md">
            <h3 className="text-sm font-semibold mb-2">
              Selected Files ({modalFiles?.length || 0})
            </h3>
            <div className="flex gap-0.5 overflow-x-auto pb-2">
              {modalFiles && modalFiles.length > 0 ? (
                modalFiles.map((fileObj) => {
                  // Get File object from registry
                  const file = fileObj.fileRefId ? fileRegistry.get(fileObj.fileRefId) : null;

                  return (
                    <div key={fileObj.id} className="flex-shrink-0 scale-75 -mx-1.5">
                      <FilePreviewThumbnail
                        file={file}
                        fileObj={fileObj}
                        onRemove={() => handleRemoveFileFromModal(fileObj.id)}
                      />
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-muted-foreground">No files selected</p>
              )}
            </div>
          </div>

          {/* Available Knowledge Hubs Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold">
                Available Knowledge Hubs ({filteredKnowledgeHubs.length})
              </h3>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCreateKnowledgeHub}
                className="h-8 gap-2 text-xs"
              >
                <StorageIcon className="h-3.5 w-3.5" />
                <span>Create knowledge hub</span>
              </Button>
            </div>

            {/* Search Input */}
            <div className="relative mb-2">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search Knowledge Hub"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-9 text-sm focus-visible:ring-0 focus-visible:ring-offset-0"
              />
            </div>

            {/* Knowledge Hubs List */}
            <div className="space-y-2 max-h-[200px] overflow-y-auto">
              {isLoading ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : error ? (
                <div className="flex items-center justify-center py-6 text-xs text-destructive">
                  {error}
                </div>
              ) : filteredKnowledgeHubs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <Database className="h-8 w-8 text-muted-foreground/60 mb-2" />
                  <p className="text-xs text-muted-foreground">
                    {searchQuery
                      ? 'No knowledge hubs found matching your search'
                      : 'No knowledge hubs available. Create one to get started.'}
                  </p>
                </div>
              ) : (
                filteredKnowledgeHubs.map((hub) => {
                  const isSelected = selectedKHubId === hub.id;
                  // Each collection typically represents a file/document in the knowledge hub
                  const fileCount = hub.collections?.length || 0;

                  return (
                    <div
                      key={hub.id}
                      onClick={() => handleKHubSelect(hub.id)}
                      className={cn(
                        'relative flex items-start gap-2 p-3 rounded-lg border transition-all cursor-pointer overflow-hidden',
                        isSelected
                          ? 'border-emerald-500/60 bg-emerald-500/5 hover:shadow-md'
                          : 'border-border hover:border-primary/50 hover:bg-accent'
                      )}
                    >
                      {isSelected && (
                        <span className="absolute left-0 top-0 flex h-5 w-5 items-center justify-center rounded-br-2xl bg-emerald-500 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                      <div className="flex-1 min-w-0 pl-1">
                        <h4 className="text-xs font-medium mb-0.5">{hub.name}</h4>
                        <p className="text-xs text-muted-foreground mb-1.5 line-clamp-2">
                          Centralized collection of feedback from clients and customers.
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          <span>Files: {fileCount}</span>
                          <span>Updated: {formatDate(hub.updated_at)}</span>
                          <span>Used By:</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="flex flex-row justify-end gap-2 pt-3 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isUploading}
            className="h-9 text-sm"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleUpload}
            disabled={isUploading || !selectedKHubId || !modalFiles || modalFiles.length === 0}
            className="h-9 text-sm"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />
                Uploading...
              </>
            ) : (
              'Upload to Knowledge Hub'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

AddToKnowledgeHubModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  uploadedFiles: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string.isRequired,
      size: PropTypes.number,
      status: PropTypes.string,
      fileMetadataId: PropTypes.string,
      fileRefId: PropTypes.string, // Reference ID to retrieve File object from fileRegistry
    })
  ),
  onSuccess: PropTypes.func,
};

AddToKnowledgeHubModal.defaultProps = {
  uploadedFiles: [],
  onSuccess: null,
};
