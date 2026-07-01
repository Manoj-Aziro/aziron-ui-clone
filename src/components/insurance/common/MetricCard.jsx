import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { TrendingDown, TrendingUp } from 'lucide-react';
import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';

const METRIC_VARIANT_STYLES = {
  primary: { icon: 'text-primary', iconBg: 'bg-primary/10', bar: 'border-b-primary' },
  success: { icon: 'text-success', iconBg: 'bg-success/10', bar: 'border-b-success' },
  warning: { icon: 'text-warning', iconBg: 'bg-warning/10', bar: 'border-b-warning' },
  destructive: {
    icon: 'text-destructive',
    iconBg: 'bg-destructive/10',
    bar: 'border-b-destructive',
  },
  info: { icon: 'text-info', iconBg: 'bg-info/10', bar: 'border-b-info' },
  muted: { icon: 'text-muted-foreground', iconBg: 'bg-muted', bar: 'border-b-muted-foreground' },
};

export function MetricCard({
  icon: Icon,
  label,
  value,
  sub,
  color,
  bg,
  trend,
  onClick,
  active,
  isLoading,
  isError,
  variant = 'primary',
}) {
  const variantStyles = variant
    ? (METRIC_VARIANT_STYLES[variant] ?? METRIC_VARIANT_STYLES.primary)
    : null;

  if (isLoading) {
    return (
      <Card
        hoverable={false}
        className={cn('relative overflow-hidden cursor-default flex-1 min-w-0 rounded-2xl')}
      >
        <div className="flex items-start gap-3 p-4">
          <Skeleton className="size-10 rounded-xl bg-secondary flex-shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3 w-20 bg-secondary" />
            <Skeleton className="h-7 w-12 bg-secondary" />
          </div>
        </div>
        <Skeleton className="absolute bottom-0 left-0 right-0 h-0.5 rounded-b-2xl bg-secondary" />
      </Card>
    );
  }

  return (
    <Card
      onClick={onClick}
      className={cn(
        'relative overflow-hidden cursor-default flex-1 min-w-0 rounded-2xl hover:cursor-pointer',
        active && 'ring-primary ring-2'
      )}
      style={{
        background: active ? bg : undefined,
        borderColor: active ? `${color}55` : undefined,
        ringColor: color,
      }}
    >
      <div className="flex items-start gap-3 p-4">
        <div
          className={cn(
            'size-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5',
            variantStyles.iconBg
          )}
        >
          <Icon size={17} className={variantStyles.icon} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground font-medium leading-none mb-1.5">{label}</p>

          {isError ? (
            <p>error</p>
          ) : (
            <p className="text-2xl font-bold text-foreground leading-none">{value}</p>
          )}

          {sub && <p className="text-[11px] text-muted-foreground mt-1">{sub}</p>}
        </div>

        {trend != null && (
          <div
            className={`flex items-center gap-0.5 text-[11px] font-semibold mt-1 ${trend >= 0 ? 'text-success' : 'text-destructive'}`}
          >
            {trend >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {Math.abs(trend)}%
          </div>
        )}
      </div>
    </Card>
  );
}

MetricCard.propTypes = {
  active: PropTypes.bool,
  bg: PropTypes.string,
  color: PropTypes.string,
  icon: PropTypes.elementType.isRequired,
  isError: PropTypes.bool,
  isLoading: PropTypes.bool,
  label: PropTypes.string.isRequired,
  onClick: PropTypes.func,
  sub: PropTypes.node,
  trend: PropTypes.number,
  value: PropTypes.node.isRequired,
  variant: PropTypes.string,
};
