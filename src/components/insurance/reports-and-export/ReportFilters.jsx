import { Filter } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePicker } from '@/components/invoice/DatePicker';
import { DEPARTMENTS, STATUS_META } from '../overview/constants';

export function ReportFilters({
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  deptFilter,
  setDeptFilter,
  statusFilter,
  setStatus,
  category,
  setCategory,
  activeFilters,
}) {
  return (
    <Card hoverable={false} className="rounded-2xl">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-muted-foreground" />

          <CardTitle className="text-sm">Report Filters</CardTitle>

          <CardDescription className="text-xs">Applied to all exports below</CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <DateFilter label="Date From" value={dateFrom} onChange={setDateFrom} />

          <DateFilter label="Date To" value={dateTo} onChange={setDateTo} />

          <SelectFilter
            label="Department"
            value={deptFilter}
            onChange={setDeptFilter}
            options={[
              { value: 'all', label: 'All Departments' },
              ...DEPARTMENTS.map((d) => ({ value: d, label: d })),
            ]}
          />

          <SelectFilter
            label="Status"
            value={statusFilter}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'All Statuses' },
              ...Object.entries(STATUS_META).map(([k, v]) => ({ value: k, label: v.label })),
            ]}
          />

          <SelectFilter
            label="Employee Category"
            value={category}
            onChange={setCategory}
            options={[
              { value: 'all', label: 'All Employees' },
              { value: 'full_time', label: 'Full-time' },
              { value: 'part_time', label: 'Part-time' },
              { value: 'contract', label: 'Contract' },
            ]}
          />
        </div>
        <ActiveFiltersDisplay filters={activeFilters} />
      </CardContent>
    </Card>
  );
}

function DateFilter({ label, value, onChange }) {
  // Convert string date to Date object for DatePicker
  const dateValue = value ? new Date(value) : null;

  const handleChange = (date) => {
    // Convert Date object back to string format (YYYY-MM-DD)
    if (date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      onChange(`${year}-${month}-${day}`);
    } else {
      onChange(null);
    }
  };

  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{label}</label>
      <DatePicker value={dateValue} onChange={handleChange} className="w-full" />
    </div>
  );
}

function SelectFilter({ label, value, onChange, options }) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{label}</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full h-9 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value} className="text-xs">
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ActiveFiltersDisplay({ filters }) {
  const dateFilter = filters.find((f) => f.type === 'date');
  const deptFilter = filters.find((f) => f.type === 'dept');
  const statusFilter = filters.find((f) => f.type === 'status');

  return (
    <div className="flex items-center gap-2 pt-4 border-t border-border">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="font-medium">Active filters:</span>
        {dateFilter?.show && (
          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
            {dateFilter.value}
          </span>
        )}
        {deptFilter?.show && (
          <span className="px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground font-medium">
            {deptFilter.value}
          </span>
        )}
        {statusFilter?.show && (
          <span className="px-2 py-0.5 rounded-full bg-accent text-accent-foreground font-medium">
            {STATUS_META[statusFilter.value]?.label}
          </span>
        )}
      </div>
    </div>
  );
}
