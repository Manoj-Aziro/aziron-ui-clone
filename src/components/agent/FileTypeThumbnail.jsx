import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';
import {
  FileCode,
  FileSpreadsheet,
  FileText,
  FileType,
  ImageIcon,
  Presentation,
} from 'lucide-react';

const FILE_EXT_STYLES = {
  pdf: { icon: FileText, className: 'bg-[#e53e3e] text-white' },
  doc: { icon: FileType, className: 'bg-[#2b579a] text-white' },
  docx: { icon: FileType, className: 'bg-[#2b579a] text-white' },
  txt: { icon: FileText, className: 'bg-muted text-foreground' },
  csv: { icon: FileSpreadsheet, className: 'bg-[#10b981] text-white' },
  xls: { icon: FileSpreadsheet, className: 'bg-[#059669] text-white' },
  xlsx: { icon: FileSpreadsheet, className: 'bg-[#059669] text-white' },
  ppt: { icon: Presentation, className: 'bg-[#d24726] text-white' },
  pptx: { icon: Presentation, className: 'bg-[#d24726] text-white' },
  md: { icon: FileCode, className: 'bg-primary text-primary-foreground' },
  png: { icon: ImageIcon, className: 'bg-[#10b981] text-white' },
  jpg: { icon: ImageIcon, className: 'bg-[#059669] text-white' },
  jpeg: { icon: ImageIcon, className: 'bg-[#059669] text-white' },
  webp: { icon: ImageIcon, className: 'bg-[#0d9488] text-white' },
  gif: { icon: ImageIcon, className: 'bg-[#8b5cf6] text-white' },
  svg: { icon: ImageIcon, className: 'bg-[#6366f1] text-white' },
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
  if (file?.thumbnailContent) {
    const src = `data:${file.thumbnailMime ?? 'image/jpeg'};base64,${file.thumbnailContent}`;
    return (
      <img
        src={src}
        alt=""
        aria-hidden
        className={cn(
          'inline-block h-[18px] w-[26px] flex-shrink-0 rounded-[3px] object-cover',
          className
        )}
      />
    );
  }

  const style = resolveStyle(getFileExtension(file));
  const Icon = style.icon ?? null;
  return (
    <span
      className={cn(
        'inline-flex h-[18px] min-w-[26px] flex-shrink-0 items-center justify-center rounded-[3px] px-1 text-[10px] font-semibold leading-none',
        style.className,
        className
      )}
      aria-hidden
    >
      {Icon ? <Icon size={11} strokeWidth={2} /> : style.label}
    </span>
  );
}

FileTypeThumbnail.propTypes = {
  file: PropTypes.shape({
    name: PropTypes.string,
    extension: PropTypes.string,
    thumbnailContent: PropTypes.string,
    thumbnailMime: PropTypes.string,
  }),
  className: PropTypes.string,
};

export default FileTypeThumbnail;
