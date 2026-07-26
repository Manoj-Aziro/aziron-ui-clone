import { useEffect, useMemo, useState } from 'react';

import PropTypes from 'prop-types';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

const MONTH_OPTIONS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const MONTH_VALUE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const splitMonthValue = (value) => {
  if (!MONTH_VALUE_PATTERN.test(value || '')) {
    return { year: '', month: '' };
  }

  const [year, month] = value.split('-');
  return { year, month };
};

export function MonthSelect({
  value,
  onChange,
  disabled = false,
  invalid = false,
  className,
  yearStart = 2000,
  yearEnd = new Date().getFullYear() + 5,
  onSelectionChange,
}) {
  const parsedValue = splitMonthValue(value);
  const [selectedMonth, setSelectedMonth] = useState(parsedValue.month);
  const [selectedYear, setSelectedYear] = useState(parsedValue.year);

  useEffect(() => {
    setSelectedMonth(parsedValue.month);
    setSelectedYear(parsedValue.year);
  }, [parsedValue.month, parsedValue.year]);

  const yearOptions = useMemo(() => {
    const minYear = Math.min(yearStart, yearEnd);
    const maxYear = Math.max(yearStart, yearEnd);

    const generatedYears = Array.from({ length: maxYear - minYear + 1 }, (_, index) =>
      String(maxYear - index)
    );

    if (selectedYear && !generatedYears.includes(selectedYear)) {
      return [selectedYear, ...generatedYears].sort((a, b) => Number(b) - Number(a));
    }

    return generatedYears;
  }, [selectedYear, yearStart, yearEnd]);
  const selectedMonthLabel = useMemo(
    () => MONTH_OPTIONS.find((option) => option.value === selectedMonth)?.label || '',
    [selectedMonth]
  );

  const emitMonthValue = (nextYear, nextMonth) => {
    if (!nextYear || !nextMonth) {
      onChange?.('');
      return;
    }

    onChange?.(`${nextYear}-${nextMonth}`);
  };

  useEffect(() => {
    onSelectionChange?.({ year: selectedYear || '', month: selectedMonth || '' });
  }, [selectedYear, selectedMonth, onSelectionChange]);

  return (
    <div className={cn('grid grid-cols-2 gap-2', className)}>
      <Select
        value={selectedMonth || undefined}
        onValueChange={(nextMonth) => {
          setSelectedMonth(nextMonth);
          emitMonthValue(selectedYear, nextMonth);
        }}
        disabled={disabled}
      >
        <SelectTrigger
          className={cn(
            invalid &&
              'border-red-500 text-red-900 focus-visible:ring-red-500/50 focus-visible:ring-offset-0'
          )}
        >
          <SelectValue placeholder="Month">{selectedMonthLabel || undefined}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {MONTH_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={selectedYear || undefined}
        onValueChange={(nextYear) => {
          setSelectedYear(nextYear);
          emitMonthValue(nextYear, selectedMonth);
        }}
        disabled={disabled}
      >
        <SelectTrigger
          className={cn(
            invalid &&
              'border-red-500 text-red-900 focus-visible:ring-red-500/50 focus-visible:ring-offset-0'
          )}
        >
          <SelectValue placeholder="Year" />
        </SelectTrigger>
        <SelectContent>
          {yearOptions.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

MonthSelect.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  invalid: PropTypes.bool,
  className: PropTypes.string,
  yearStart: PropTypes.number,
  yearEnd: PropTypes.number,
  onSelectionChange: PropTypes.func,
};
