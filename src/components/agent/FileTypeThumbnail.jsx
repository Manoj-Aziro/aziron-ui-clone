import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';

/**
 * Colored file-type badge used as a lightweight thumbnail for remote context
 * files (which have no local blob to preview). Ported from the UX repo's
 * DriveFileTypeIcon. Switches color + label based on the file extension.
 */

const FILE_EXT_STYLES = {
  pdf: { label: 'PDF', className: 'bg-[#e53e3e] text-white' },
  doc: { label: 'DOC', className: 'bg-[#2b579a] text-white' },
  docx: { label: 'DOC', className: 'bg-[#2b579a] text-white' },
  txt: { label: 'TXT', className: 'bg-muted text-foreground' },
  csv: { label: 'CSV', className: 'bg-[#10b981] text-white' },
  xls: { label: 'XLS', className: 'bg-[#059669] text-white' },
  xlsx: { label: 'XLS', className: 'bg-[#059669] text-white' },
  ppt: { label: 'PPT', className: 'bg-[#d24726] text-white' },
  pptx: { label: 'PPT', className: 'bg-[#d24726] text-white' },
  md: { label: 'MD', className: 'bg-primary text-primary-foreground' },
  png: { label: 'PNG', className: 'bg-[#10b981] text-white' },
  jpg: { label: 'JPG', className: 'bg-[#059669] text-white' },
  jpeg: { label: 'JPG', className: 'bg-[#059669] text-white' },
  webp: { label: 'WEBP', className: 'bg-[#0d9488] text-white' },
  gif: { label: 'GIF', className: 'bg-[#8b5cf6] text-white' },
  svg: { label: 'SVG', className: 'bg-[#6366f1] text-white' },
};

function getFileExtension(file) {
  if (!file) return '';
  if (file.extension) return file.extension.toLowerCase();
  const fromName = file.name?.match(/\.([a-z0-9]+)(?:\?.*)?$/i)?.[1];
  return (fromName || '').toLowerCase();
}

function resolveStyle(ext) {
  const normalized = (ext || '').toLowerCase();
  if (FILE_EXT_STYLES[normalized]) return FILE_EXT_STYLES[normalized];
  return {
    label: normalized.slice(0, 4).toUpperCase() || 'FILE',
    className: 'bg-muted text-foreground',
  };
}

export function FileTypeThumbnail({ file, className }) {
  const style = resolveStyle(getFileExtension(file));

  return (
    <span
      className={cn(
        'inline-flex h-[18px] min-w-[26px] flex-shrink-0 items-center justify-center rounded-[3px] px-1 text-[10px] font-semibold leading-none',
        style.className,
        className
      )}
      aria-hidden
    >
      {style.label}
    </span>
  );
}

FileTypeThumbnail.propTypes = {
  file: PropTypes.shape({
    name: PropTypes.string,
    extension: PropTypes.string,
  }),
  className: PropTypes.string,
};

export default FileTypeThumbnail;
