import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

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
}) {
  return (
    <Card
      hoverable={false}
      onClick={onClick}
      className={cn(
        'relative overflow-hidden cursor-default flex-1 min-w-0 rounded-2xl',
        active && 'ring-2'
      )}
      style={{
        background: active ? bg : undefined,
        borderColor: active ? `${color}55` : undefined,
        ringColor: color,
      }}
    >
      <div className="flex items-start gap-3 p-4">
        <div
          className="size-10 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5"
          style={{ background: bg }}
        >
          <Icon size={17} style={{ color }} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground font-medium leading-none mb-1.5">{label}</p>

          {isLoading ? (
            <Skeleton className="h-6 w-16 bg-primary opacity-10" />
          ) : isError ? (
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

      <div
        className="absolute bottom-0 left-0 right-0 h-0.5 rounded-b-2xl"
        style={{ background: color, opacity: 0.2 }}
      />
    </Card>
  );
}
