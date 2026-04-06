/**
 * AppMetricWidget — renders a single KPI / metric card.
 * Data is live-fetched via useLiveData hook; falls back to `node.props` defaults.
 *
 * Expected liveData shape: { value, label?, delta?, delta_direction? }
 */
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const Delta = ({ direction, value }) => {
  if (!value) return null;
  const Icon = direction === 'up' ? TrendingUp : direction === 'down' ? TrendingDown : Minus;
  const color =
    direction === 'up'
      ? 'text-emerald-500'
      : direction === 'down'
      ? 'text-rose-500'
      : 'text-muted-foreground';
  return (
    <span className={`flex items-center gap-1 text-xs ${color}`}>
      <Icon className="h-3 w-3" />
      {value}
    </span>
  );
};

const AppMetricWidget = ({ node, liveData }) => {
  const props = node?.props ?? {};
  const title = props.title ?? node?.label ?? 'Metric';
  const value = liveData?.value ?? props.value ?? '—';
  const label = liveData?.label ?? props.label ?? '';
  const delta = liveData?.delta ?? props.delta ?? null;
  const deltaDir = liveData?.delta_direction ?? props.delta_direction ?? null;

  return (
    <Card className={`h-full ${node?.tailwind_css ?? ''}`}>
      <CardHeader className="pb-1">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <p className="text-3xl font-bold tracking-tight text-foreground">{String(value)}</p>
        {label && <p className="mt-1 text-xs text-muted-foreground">{label}</p>}
        <Delta direction={deltaDir} value={delta} />
      </CardContent>
    </Card>
  );
};

export default AppMetricWidget;
