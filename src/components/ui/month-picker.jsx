import * as React from 'react';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { format, setMonth, setYear, isSameMonth, isBefore, isAfter, startOfMonth } from 'date-fns';

import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MonthPicker = React.forwardRef(function MonthPicker(
  {
    className,
    value,
    onChange,
    placeholder = 'Pick a month',
    disabled = false,
    minDate,
    maxDate,
    align = 'start',
    sideOffset = 4,
  },
  ref
) {
  const [open, setOpen] = React.useState(false);

  // View date controls which year is displayed in the grid
  const [viewDate, setViewDate] = React.useState(() => {
    const base = value ? new Date(value) : new Date();
    return startOfMonth(base);
  });

  // Keep viewDate in sync when value changes externally
  React.useEffect(() => {
    if (value) {
      setViewDate(startOfMonth(new Date(value)));
    }
  }, [value]);

  const currentYear = viewDate.getFullYear();

  const canGoPrevYear = !minDate || currentYear > minDate.getFullYear();
  const canGoNextYear = !maxDate || currentYear < maxDate.getFullYear();

  const handlePrevYear = () => {
    if (canGoPrevYear) {
      setViewDate((prev) => setYear(prev, prev.getFullYear() - 1));
    }
  };

  const handleNextYear = () => {
    if (canGoNextYear) {
      setViewDate((prev) => setYear(prev, prev.getFullYear() + 1));
    }
  };

  const isMonthDisabled = (monthIndex) => {
    const candidate = setMonth(setYear(new Date(), currentYear), monthIndex);
    const candidateStart = startOfMonth(candidate);

    if (minDate && isBefore(candidateStart, startOfMonth(minDate))) {
      return true;
    }
    if (maxDate && isAfter(candidateStart, startOfMonth(maxDate))) {
      return true;
    }
    return false;
  };

  const isMonthSelected = (monthIndex) => {
    if (!value) return false;
    const candidate = setMonth(setYear(new Date(), currentYear), monthIndex);
    return isSameMonth(candidate, value);
  };

  const handleSelectMonth = (monthIndex) => {
    if (isMonthDisabled(monthIndex)) return;

    const selected = startOfMonth(setMonth(setYear(new Date(), currentYear), monthIndex));
    onChange?.(selected);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          variant="outline"
          disabled={disabled}
          className={cn(
            'w-full justify-start text-left font-normal',
            !value && 'text-muted-foreground',
            className
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {value ? format(value, 'MMMM yyyy') : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align={align} sideOffset={sideOffset}>
        <div className="bg-popover text-popover-foreground rounded-md border shadow-md p-3 w-[280px]">
          {/* Header with year navigation */}
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={handlePrevYear}
              disabled={!canGoPrevYear}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'icon' }),
                'h-7 w-7',
                !canGoPrevYear && 'opacity-50 pointer-events-none'
              )}
              aria-label="Previous year"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>

            <span className="text-sm font-medium select-none">{currentYear}</span>

            <button
              type="button"
              onClick={handleNextYear}
              disabled={!canGoNextYear}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'icon' }),
                'h-7 w-7',
                !canGoNextYear && 'opacity-50 pointer-events-none'
              )}
              aria-label="Next year"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Month grid */}
          <div className="grid grid-cols-3 gap-1">
            {MONTHS.map((monthName, index) => {
              const disabled = isMonthDisabled(index);
              const selected = isMonthSelected(index);

              return (
                <button
                  key={monthName}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectMonth(index)}
                  className={cn(
                    'h-9 w-full text-sm rounded-md transition-colors',
                    'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    selected && 'bg-primary text-primary-foreground hover:bg-primary/90',
                    !selected && !disabled && 'hover:bg-accent hover:text-accent-foreground',
                    disabled && 'text-muted-foreground opacity-50 pointer-events-none'
                  )}
                >
                  {monthName}
                </button>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
});

MonthPicker.displayName = 'MonthPicker';

export { MonthPicker };
