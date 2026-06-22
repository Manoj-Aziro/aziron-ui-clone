import { fetchFileStatuses, setViewerFile } from '@/redux/slices/kHubSlice';
import { ExternalLink, File } from 'lucide-react';
import PropTypes from 'prop-types';
import { useCallback, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { TableCell, TableRow } from '../../ui/table';
import { convertBytesToMB } from '../utils';
import StatusBadge from './StatusBadge';

export default function FileStatusRows({ hub }) {
  const dispatch = useDispatch();
  const { fileStatusMap, isFetchingFileStatuses } = useSelector((s) => s.kHub);
  const files = fileStatusMap[hub.id] || [];

  const hasActiveFiles = files.some(
    (f) =>
      f.status === 'pending' ||
      f.status === 'uploaded' ||
      f.status === 'processing' ||
      f.status === 'queued_for_extraction'
  );

  const loadFiles = useCallback(() => {
    dispatch(fetchFileStatuses(hub.id));
  }, [dispatch, hub.id]);

  // Initial load
  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  // Poll every 3s while any file is still processing
  useEffect(() => {
    if (!hasActiveFiles) return;
    const id = window.setInterval(loadFiles, 3000);
    return () => window.clearInterval(id);
  }, [hasActiveFiles, loadFiles]);

  if (isFetchingFileStatuses && files.length === 0) {
    return (
      <TableRow style={{ display: 'flex', width: '100%' }}>
        <TableCell style={{ flex: 1 }} className="py-2 pl-10 text-xs text-muted-foreground">
          Loading files…
        </TableCell>
      </TableRow>
    );
  }

  if (files.length === 0) {
    return (
      <TableRow style={{ display: 'flex', width: '100%' }}>
        <TableCell style={{ flex: 1 }} className="py-2 pl-10 text-xs text-muted-foreground">
          No files ingested yet.
        </TableCell>
      </TableRow>
    );
  }

  return files.map((file) => (
    <TableRow
      key={file.id}
      className="cursor-pointer hover:bg-muted/30 transition-colors"
      style={{ display: 'flex', width: '100%' }}
      onClick={() => dispatch(setViewerFile({ ...file, vector_db_id: hub.id }))}
    >
      {/* indent */}
      <TableCell style={{ flex: '0 0 40px' }} />
      <TableCell style={{ flex: 2.4, display: 'flex', alignItems: 'center', gap: 6 }}>
        <File className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="text-xs truncate max-w-[200px]">{file.file_name || 'Untitled'}</span>
      </TableCell>
      <TableCell style={{ flex: 1.2, display: 'flex', alignItems: 'center' }}>
        <StatusBadge status={file.status} />
      </TableCell>
      <TableCell style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
        <span className="text-xs text-muted-foreground">
          {convertBytesToMB(file.file_size) || '—'}
        </span>
      </TableCell>
      <TableCell style={{ flex: 1.2, display: 'flex', alignItems: 'center' }}>
        <span className="text-xs text-muted-foreground">
          {file.processed_chunks != null && file.total_chunks != null
            ? `${file.processed_chunks}/${file.total_chunks} chunks`
            : '—'}
        </span>
      </TableCell>
      <TableCell style={{ flex: 0.8, display: 'flex', alignItems: 'center' }}>
        <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
      </TableCell>
    </TableRow>
  ));
}

FileStatusRows.propTypes = { hub: PropTypes.object.isRequired };
