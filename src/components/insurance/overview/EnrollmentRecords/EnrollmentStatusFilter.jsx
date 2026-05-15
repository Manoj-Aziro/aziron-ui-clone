import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function EnrollmentStatusFilter({ value, onChange, options, table }) {
  return (
    <Select
      value={value}
      onValueChange={(newValue) => {
        onChange(newValue);
        table.setPageIndex(0);
      }}
    >
      <SelectTrigger className="w-32">
        <SelectValue placeholder="All Statuses" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All Statuses</SelectItem>
        {Object.entries(options).map(([key, meta]) => (
          <SelectItem key={key} value={key}>
            {meta.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
