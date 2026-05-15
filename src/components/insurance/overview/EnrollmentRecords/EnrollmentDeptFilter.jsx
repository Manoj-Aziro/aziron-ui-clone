import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function EnrollmentDeptFilter({ value, onChange, options, table }) {
  return (
    <Select
      value={value}
      onValueChange={(newValue) => {
        onChange(newValue);
        table.setPageIndex(0);
      }}
    >
      <SelectTrigger className="w-32">
        <SelectValue placeholder="All Depts" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All Depts</SelectItem>
        {options.map((dept) => (
          <SelectItem key={dept} value={dept}>
            {dept}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
