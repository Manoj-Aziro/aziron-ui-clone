import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

export function EnrollmentSearchFilter({ value, onChange, table }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          table.setPageIndex(0);
        }}
        placeholder="Search employees…"
        className="pl-9 w-44"
      />
    </div>
  );
}
