import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

const formatValue = (value, format, currency = 'USD') => {
  if (value === null || value === undefined) return '—';
  const num = typeof value === 'number' ? value : Number(value);
  if (isNaN(num)) return String(value);
  switch (format) {
    case 'currency':
      return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(num);
    case 'percent':
      return `${num.toFixed(1)}%`;
    default:
      return new Intl.NumberFormat().format(num);
  }
};

const trendConfig = {
  up:      { icon: TrendingUp,   badgeClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20', accentClass: 'bg-emerald-500' },
  down:    { icon: TrendingDown, badgeClass: 'bg-rose-500/10 text-rose-600 border-rose-500/20',         accentClass: 'bg-rose-500' },
  neutral: { icon: Minus,        badgeClass: 'bg-muted text-muted-foreground border-border',             accentClass: 'bg-primary/60' },
};

const MetricCard = ({ title, config, data }) => {
  let value;
  if (data !== null && data !== undefined) {
    if (typeof data === 'number' || typeof data === 'string') {
      value = data;
    } else if (Array.isArray(data) && data.length > 0) {
      value = Object.values(data[0])[0];
    } else {
      value = config?.sample_value;
    }
  } else {
    value = config?.sample_value;
  }

  const direction = config?.trend_direction ?? 'neutral';
  const trend = trendConfig[direction] ?? trendConfig.neutral;
  const TrendIcon = trend.icon;
  const hasValue = value !== null && value !== undefined;

  return (
    <Card className="h-full relative overflow-hidden group hover:shadow-md transition-shadow duration-200">
      {/* Accent top bar */}
      <div className={cn('absolute inset-x-0 top-0 h-0.5', trend.accentClass)} />

      <CardHeader className="pb-1 pt-4">
        <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide truncate">
          {title}
        </CardTitle>
      </CardHeader>

      <CardContent className="pt-0 pb-4">
        <div className={cn(
          'text-2xl sm:text-3xl font-bold tracking-tight leading-none',
          !hasValue && 'text-muted-foreground/40',
        )}>
          {hasValue ? formatValue(value, config?.format, config?.currency) : '—'}
        </div>

        {config?.trend && (
          <div className="flex items-center gap-1.5 mt-2.5">
            <Badge
              variant="outline"
              className={cn(
                'h-5 px-1.5 gap-1 text-xs font-medium border',
                trend.badgeClass,
              )}
            >
              <TrendIcon className="h-3 w-3" />
              {config.trend}
            </Badge>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default MetricCard;
