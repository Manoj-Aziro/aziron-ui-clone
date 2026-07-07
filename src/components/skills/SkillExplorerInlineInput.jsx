import PropTypes from 'prop-types';
import { FileText, Folder } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function SkillExplorerInlineInput({
  depth,
  error,
  initialValue = '',
  label,
  placeholder,
  type,
  onCancel,
  onSubmit,
}) {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef(null);
  const Icon = type === 'folder' ? Folder : FileText;

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const commit = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      onCancel();
      return;
    }

    onSubmit(trimmed);
  };

  return (
    <div className="space-y-1">
      <div
        className={cn(
          'flex h-8 items-center gap-1 rounded-md pr-1 text-xs text-foreground',
          error ? 'bg-destructive/10' : 'bg-primary/10'
        )}
        style={{ paddingLeft: `${Math.max(depth, 0) * 14 + 6}px` }}
      >
        <span className="size-5 shrink-0" aria-hidden />
        <Icon className="size-3.5 shrink-0 text-muted-foreground" />
        <Input
          ref={inputRef}
          value={value}
          onBlur={commit}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              onCancel();
            }
          }}
          aria-label={label}
          placeholder={placeholder}
          className="h-6 min-w-0 flex-1 rounded-sm px-2 py-0 text-xs"
        />
      </div>
      {error && <p className="px-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}

SkillExplorerInlineInput.propTypes = {
  depth: PropTypes.number.isRequired,
  error: PropTypes.string,
  initialValue: PropTypes.string,
  label: PropTypes.string.isRequired,
  placeholder: PropTypes.string.isRequired,
  type: PropTypes.oneOf(['file', 'folder']).isRequired,
  onCancel: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
