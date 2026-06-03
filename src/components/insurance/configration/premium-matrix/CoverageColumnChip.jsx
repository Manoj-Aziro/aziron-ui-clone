import { ChevronDown, X } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { coverageColumnLabel, coverageSumInsuredInr, SUGGESTED_COVERAGE_LAKHS } from './utils';

export default function CoverageColumnChip({
  col,
  usedLakhs,
  canRemove,
  editing,
  onChangeLakh,
  onRemove,
}) {
  const label = coverageColumnLabel(col.lakh);
  const sumInsured = coverageSumInsuredInr(col.lakh);
  const currentLakh = Number(col.lakh);
  const menuOptions = SUGGESTED_COVERAGE_LAKHS.filter(
    (lakh) => lakh === currentLakh || !usedLakhs.has(lakh)
  );

  if (!editing) {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card text-xs shadow-sm"
        title={sumInsured}
      >
        <span className="font-bold tabular-nums">{label}</span>
        <span className="text-muted-foreground">{sumInsured}</span>
      </span>
    );
  }

  return (
    <div className="flex items-center rounded-lg border border-border bg-card text-xs shadow-sm">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-1 px-2.5 py-1.5 hover:bg-muted/50 rounded-l-lg transition-colors"
          >
            <span className="font-bold tabular-nums">{label}</span>
            <span className="text-muted-foreground">{sumInsured}</span>
            <ChevronDown size={11} className="text-muted-foreground" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[10rem]">
          <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
            Sum insured
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {menuOptions.map((lakh) => (
            <DropdownMenuItem
              key={lakh}
              onSelect={() => onChangeLakh(col.id, lakh)}
              className={cn(
                'text-xs justify-between',
                currentLakh === lakh && 'bg-primary/10 text-primary font-semibold'
              )}
            >
              <span>{coverageColumnLabel(lakh)}</span>
              <span className="text-muted-foreground">{coverageSumInsuredInr(lakh)}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {canRemove && (
        <button
          type="button"
          onClick={() => onRemove(col)}
          className="flex size-8 items-center justify-center rounded-r-lg border-l border-border text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Remove ${label}`}
        >
          <X size={12} aria-hidden />
        </button>
      )}
    </div>
  );
}
