import oneDriveIcon from '@/assets/svg/onedrive-icon.svg';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import Flex from '@/components/ui/flex';
import {
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
} from '@/constants';
import { cn } from '@/lib/utils';
import {
  clearCloudItems,
  fetchCloudFiles,
  ingestCloudFiles,
  navigateCloudFolder,
  navigateCloudFolderBack,
  setAllCloudItemsSelected,
  setCloudLocation,
  setSelectedConnection,
  setTabValue,
  toggleCloudItemSelection,
} from '@/redux/slices/kHubSlice';
import {
  ChevronRight,
  File,
  FileSpreadsheet,
  FileText,
  FileType,
  Folder,
  Home,
  ImageIcon,
  Loader2,
  Presentation,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { DialogClose } from '@/components/ui/dialog';
import { convertBytesToMB } from './utils';

function getFileIcon(name) {
  const ext = (name || '').split('.').pop().toLowerCase();
  if (['pdf'].includes(ext)) return <FileText className="h-4 w-4 text-red-500 shrink-0" />;
  if (['xlsx', 'xls', 'csv'].includes(ext))
    return <FileSpreadsheet className="h-4 w-4 text-green-600 shrink-0" />;
  if (['pptx', 'ppt'].includes(ext))
    return <Presentation className="h-4 w-4 text-orange-500 shrink-0" />;
  if (['docx', 'doc'].includes(ext)) return <FileType className="h-4 w-4 text-blue-500 shrink-0" />;
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext))
    return <ImageIcon className="h-4 w-4 text-purple-500 shrink-0" />;
  return <File className="h-4 w-4 text-muted-foreground shrink-0" />;
}

function buildCloudFetchPayload(selectedConnection, item = {}, cloudLocation = '') {
  return {
    connectionId: selectedConnection.id,
    itemId: item.itemId ?? item.id ?? '',
    path: item.path ?? item.name ?? '/',
    driveId: item.driveId ?? item.drive_id ?? '',
    location: cloudLocation === 'shared' ? 'shared' : '',
  };
}

function getCloudSelectionState(cloudFiles, selectedCloudItems) {
  const selectableFiles = cloudFiles.filter((f) => !f.is_folder);
  const selectedIds = new Set(selectedCloudItems.map((item) => item.id));
  const allSelected =
    selectableFiles.length > 0 && selectableFiles.every((file) => selectedIds.has(file.id));
  const someSelected =
    selectedCloudItems.length > 0 &&
    !allSelected &&
    selectableFiles.some((file) => selectedIds.has(file.id));

  return { selectableFiles, allSelected, someSelected };
}

async function ingestSelectedCloudFiles({
  dispatch,
  resource,
  selectedConnection,
  selectedCloudItems,
  onSuccess,
}) {
  await dispatch(
    ingestCloudFiles({
      vectorDBId: resource.id,
      connectionId: selectedConnection.id,
      items: selectedCloudItems,
      config: {
        collection_strategy: 'separate',
        embedding_provider: DEFAULT_EMBEDDING_PROVIDER,
        embedding_model: DEFAULT_EMBEDDING_MODEL,
        chunk_size: DEFAULT_CHUNK_SIZE,
        chunk_overlap: DEFAULT_CHUNK_OVERLAP,
      },
    })
  ).unwrap();

  toast.success(`${selectedCloudItems.length} file(s) queued for processing`);
  dispatch(clearCloudItems());

  if (onSuccess) {
    onSuccess();
    return true;
  }

  return false;
}

export default function KhOneDriveFilePicker({ onSuccess } = {}) {
  const dispatch = useDispatch();
  const fetchedForConnection = useRef(null);
  const {
    selectedConnection,
    cloudConnections,
    cloudFiles,
    selectedCloudItems,
    isFetchingCloudFiles,
    cloudFolderPath,
    cloudFolderItemId,
    cloudFolderDriveId,
    cloudFolderHistory,
    cloudLocation,
    resource,
  } = useSelector((s) => s.kHub);

  useEffect(() => {
    if (!selectedConnection?.id) return;
    // Guard against React StrictMode double-invocation and re-renders
    // that don't actually change the connection.
    if (fetchedForConnection.current === selectedConnection.id) return;
    fetchedForConnection.current = selectedConnection.id;
    dispatch(
      fetchCloudFiles(
        buildCloudFetchPayload(
          selectedConnection,
          {
            itemId: cloudFolderItemId || '',
            path: cloudFolderPath || '/',
            driveId: cloudFolderDriveId || '',
          },
          cloudLocation
        )
      )
    );
  }, [dispatch, selectedConnection?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLocationChange = (loc) => {
    if (loc === cloudLocation || !selectedConnection?.id) return;
    dispatch(setCloudLocation(loc));
    dispatch(fetchCloudFiles(buildCloudFetchPayload(selectedConnection, {}, loc)));
  };

  const handleConnectionChange = (e) => {
    const conn = cloudConnections.find((c) => c.id === e.target.value);
    if (conn) dispatch(setSelectedConnection(conn));
  };

  const handleFolderClick = (item) => {
    const driveId = item.drive_id || '';
    dispatch(navigateCloudFolder({ path: item.name, itemId: item.id, name: item.name, driveId }));
    dispatch(fetchCloudFiles(buildCloudFetchPayload(selectedConnection, { ...item, driveId })));
  };

  const handleBreadcrumbClick = (index) => {
    const stepsBack = cloudFolderHistory.length - index;
    for (let i = 0; i < stepsBack; i++) {
      dispatch(navigateCloudFolderBack());
    }
    const target =
      index === 0 ? { itemId: '', path: '/', driveId: '' } : cloudFolderHistory[index - 1];
    dispatch(
      fetchCloudFiles(
        buildCloudFetchPayload(
          selectedConnection,
          {
            itemId: target?.itemId || '',
            path: target?.path || '/',
            driveId: target?.driveId || '',
          },
          cloudLocation === 'shared' && index === 0 ? 'shared' : ''
        )
      )
    );
  };

  const { selectableFiles, allSelected, someSelected } = getCloudSelectionState(
    cloudFiles,
    selectedCloudItems
  );

  const handleSelectAll = () => {
    if (allSelected) {
      dispatch(clearCloudItems());
    } else {
      dispatch(setAllCloudItemsSelected(selectableFiles));
    }
  };

  const handleLoadFiles = async () => {
    if (!selectedCloudItems.length) return;

    // EDIT mode — hub already exists, ingest immediately.
    if (resource?.id) {
      try {
        const handled = await ingestSelectedCloudFiles({
          dispatch,
          resource,
          selectedConnection,
          selectedCloudItems,
          onSuccess,
        });
        if (handled) {
          return;
        }
      } catch (err) {
        toast.error(err || 'Failed to ingest files');
        return;
      }
    }
    // ADD mode — no hub yet. Navigate to form; form submit will ingest after hub creation.
    dispatch(setTabValue('form'));
  };

  const breadcrumbs = [
    { label: 'Home', index: 0 },
    ...cloudFolderHistory.map((h, i) => ({ label: h.name || 'Folder', index: i + 1 })),
  ];

  const folders = cloudFiles.filter((f) => f.is_folder);
  const files = cloudFiles.filter((f) => !f.is_folder);
  const sortedItems = [...folders, ...files];

  return (
    <div className="flex flex-col" style={{ height: '500px' }}>
      {/* Connection selector */}
      <div className="px-6 pb-3 border-b">
        <div className="flex items-center gap-2 border rounded-lg px-3 py-2 bg-background hover:bg-muted/30 transition-colors">
          <img src={oneDriveIcon} alt="OneDrive" width={20} height={20} className="shrink-0" />
          <select
            className="flex-1 text-sm bg-transparent outline-none cursor-pointer"
            value={selectedConnection?.id || ''}
            onChange={handleConnectionChange}
          >
            {cloudConnections.map((conn) => (
              <option key={conn.id} value={conn.id}>
                {conn.account_email || conn.id}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Location toggle: My Files / Shared with me */}
      <div className="px-6 py-2 border-b flex items-center gap-1">
        <button
          type="button"
          onClick={() => handleLocationChange('my-drive')}
          className={cn(
            'text-xs px-3 py-1 rounded-full font-medium transition-colors',
            cloudLocation === 'my-drive'
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground hover:bg-muted/80'
          )}
        >
          My Files
        </button>
        <button
          type="button"
          onClick={() => handleLocationChange('shared')}
          className={cn(
            'text-xs px-3 py-1 rounded-full font-medium transition-colors',
            cloudLocation === 'shared'
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground hover:bg-muted/80'
          )}
        >
          Shared with me
        </button>
      </div>

      {/* Breadcrumb */}
      <div className="px-6 py-2 border-b bg-muted/20">
        <Flex className="items-center gap-1 text-xs text-muted-foreground flex-wrap min-h-[20px]">
          {breadcrumbs.map((crumb, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3 w-3 text-muted-foreground/50" />}
              <button
                type="button"
                onClick={() => handleBreadcrumbClick(crumb.index)}
                className={cn(
                  'flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors',
                  i === breadcrumbs.length - 1
                    ? 'text-foreground font-medium bg-muted'
                    : 'hover:text-foreground hover:bg-muted/60'
                )}
              >
                {i === 0 ? (
                  <>
                    <Home className="h-3 w-3" />
                    <span>Home</span>
                  </>
                ) : (
                  crumb.label
                )}
              </button>
            </span>
          ))}
        </Flex>
      </div>

      {/* File table — scrollable */}
      <div className="flex-1 overflow-y-auto">
        {isFetchingCloudFiles ? (
          <Flex className="h-full items-center justify-center gap-2 text-muted-foreground text-sm py-16">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Loading files…</span>
          </Flex>
        ) : cloudFiles.length === 0 ? (
          <Flex className="h-full items-center justify-center text-muted-foreground text-sm py-16">
            This folder is empty.
          </Flex>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-background border-b">
              <tr>
                <th className="w-10 px-4 py-2.5 text-left">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAll}
                    aria-label="Select all files"
                    disabled={selectableFiles.length === 0}
                    className="border-border"
                  />
                </th>
                <th className="px-3 py-2.5 text-left font-medium text-xs text-muted-foreground uppercase tracking-wide">
                  Name
                </th>
                <th className="px-4 py-2.5 text-right font-medium text-xs text-muted-foreground uppercase tracking-wide w-28">
                  Size
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {sortedItems.map((item) => {
                const isSelected = selectedCloudItems.some((s) => s.id === item.id);
                return (
                  <tr
                    key={item.id}
                    className={cn(
                      'hover:bg-muted/40 transition-colors cursor-pointer group',
                      isSelected && 'bg-primary/5 hover:bg-primary/10'
                    )}
                    onClick={() => {
                      if (item.is_folder) handleFolderClick(item);
                      else dispatch(toggleCloudItemSelection(item));
                    }}
                  >
                    <td className="w-10 px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      {!item.is_folder && (
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => dispatch(toggleCloudItemSelection(item))}
                          aria-label={`Select ${item.name}`}
                          className="border-border"
                        />
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Flex className="items-center gap-2.5">
                        {item.is_folder ? (
                          <Folder className="h-4 w-4 text-blue-500 shrink-0" />
                        ) : (
                          getFileIcon(item.name)
                        )}
                        <span
                          className={cn(
                            'truncate',
                            item.is_folder
                              ? 'text-blue-600 font-medium group-hover:underline'
                              : 'text-foreground'
                          )}
                          style={{ maxWidth: '360px' }}
                        >
                          {item.name}
                        </span>
                        {item.is_folder && (
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground ml-auto shrink-0" />
                        )}
                      </Flex>
                    </td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground text-xs whitespace-nowrap">
                      {item.is_folder ? (
                        <span className="text-muted-foreground/50">—</span>
                      ) : (
                        convertBytesToMB(item.size) || '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer */}
      <div className="px-6 py-3 border-t bg-background flex items-center justify-between gap-3 shrink-0">
        <div className="text-xs text-muted-foreground">
          {selectedCloudItems.length > 0 ? (
            <span className="font-medium text-foreground">
              {selectedCloudItems.length} file{selectedCloudItems.length !== 1 ? 's' : ''} selected
            </span>
          ) : (
            <span>
              {folders.length > 0 && `${folders.length} folder${folders.length !== 1 ? 's' : ''}`}
              {folders.length > 0 && files.length > 0 && ', '}
              {files.length > 0 && `${files.length} file${files.length !== 1 ? 's' : ''}`}
            </span>
          )}
        </div>
        <Flex className="items-center gap-3">
          <DialogClose asChild>
            <Button type="button" variant="outline" size="sm">
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={selectedCloudItems.length === 0}
            onClick={handleLoadFiles}
            className="gap-1.5"
          >
            Load Files
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </Flex>
      </div>
    </div>
  );
}
