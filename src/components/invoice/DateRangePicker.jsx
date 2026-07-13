import * as React from 'react';
import PropTypes from 'prop-types';
import { Calendar as CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

function getDateRangeLabel(selectedDate) {
  if (!selectedDate?.from) {
    return null;
  }

  if (selectedDate.to) {
    return `${format(selectedDate.from, 'LLL dd, y')} - ${format(selectedDate.to, 'LLL dd, y')}`;
  }

  return format(selectedDate.from, 'LLL dd, y');
}

export function DateRangePicker({ value, onChange, className }) {
  const [date, setDate] = React.useState(value);
  const dateLabel = getDateRangeLabel(date);

  React.useEffect(() => {
    setDate(value);
  }, [value]);

  const handleSelect = (range) => {
    setDate(range);
    if (onChange) {
      onChange(range);
    }
  };

  return (
    <div className={cn('grid gap-2', className)}>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            id="date"
            variant="outline"
            className={cn(
              'w-[300px] justify-start text-left font-normal',
              !date && 'text-muted-foreground'
            )}
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {dateLabel || <span>Pick a date range</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            initialFocus
            mode="range"
            defaultMonth={date?.from}
            selected={date}
            onSelect={handleSelect}
            numberOfMonths={2}
            disabled={(date) => date > new Date()}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

DateRangePicker.propTypes = {
  value: PropTypes.shape({
    from: PropTypes.instanceOf(Date),
    to: PropTypes.instanceOf(Date),
  }),
  onChange: PropTypes.func,
  className: PropTypes.string,
};
