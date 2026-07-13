import PropTypes from 'prop-types';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SearchBar({ value, onChange, showClearButton, onClear }) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative">
        <Search
          size={13}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
        />
        <input
          type="search"
          placeholder="Search employees…"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-48 pl-8 text-xs rounded-md border border-border bg-background px-3 py-1"
        />
      </div>
      {showClearButton && onClear && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onClear}
          className="h-8 gap-1 bg-primary/10 text-[11px] text-primary hover:bg-primary/15"
        >
          Clear filter
          <X size={12} />
        </Button>
      )}
    </div>
  );
}

SearchBar.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  showClearButton: PropTypes.bool,
  onClear: PropTypes.func,
};
