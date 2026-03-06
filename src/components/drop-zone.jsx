import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { useCallback, useRef, useState } from 'react';

export default function DropZone({ onDrop, disabled = false, className, children, ...props }) {
  const dragCounterRef = useRef(0);
  const [isDragActive, setIsDragActive] = useState(false);

  const handleFiles = useCallback(
    (files) => {
      onDrop(files);
    },
    [onDrop]
  );

  const prevent = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const onDragEnter = useCallback(
    (e) => {
      prevent(e);
      if (disabled) return;
      dragCounterRef.current += 1;
      setIsDragActive(true);
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    },
    [prevent, disabled]
  );

  const onDragOver = useCallback(
    (e) => {
      prevent(e);
      if (disabled) return;
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setIsDragActive(true);
    },
    [prevent, disabled]
  );

  const onDragLeave = useCallback(
    (e) => {
      prevent(e);
      if (disabled) return;
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) setIsDragActive(false);
    },
    [prevent, disabled]
  );

  const onDropInternal = useCallback(
    (e) => {
      prevent(e);
      if (disabled) return;
      dragCounterRef.current = 0;
      setIsDragActive(false);
      const dt = e.dataTransfer;
      if (!dt) return;
      const files = Array.from(dt.files ?? []);
      handleFiles(files);
    },
    [prevent, disabled, handleFiles]
  );

  return (
    <div
      aria-label="File upload drop zone"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDropInternal}
      className={cn(
        'relative transition-all duration-150',
        disabled && 'opacity-60 pointer-events-none',
        isDragActive && 'ring-2 ring-offset-2 ring-primary opacity-40',
        'focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:outline-none',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

DropZone.propTypes = {
  onDrop: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  className: PropTypes.string,
  children: PropTypes.node,
};

DropZone.defaultProps = {
  disabled: false,
  className: '',
  children: null,
};
