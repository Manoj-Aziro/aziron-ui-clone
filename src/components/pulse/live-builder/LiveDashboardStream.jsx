/**
 * LiveDashboardStream — renders a progressively-built dashboard spec from the
 * SpecStream SSE in real time, using shadcn/ui + Tailwind + existing Aziron widgets.
 *
 * Spec format: { root: string, elements: Record<string, Element> }
 * Element:     { type: string, props?: object, children?: string[] }
 */
import { Loader2, LayoutDashboard } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import AppMetricWidget from '@/components/pulse/app-widgets/AppMetricWidget';
import AppChartWidget from '@/components/pulse/app-widgets/AppChartWidget';
import AppTableWidget from '@/components/pulse/app-widgets/AppTableWidget';
import AppTextWidget from '@/components/pulse/app-widgets/AppTextWidget';

// ─── Layout class map ─────────────────────────────────────────────────────────

const LAYOUT_CLASS = {
  row:       'flex flex-row flex-wrap gap-4 w-full',
  column:    'flex flex-col gap-4 w-full',
  stack:     'flex flex-col gap-4 w-full',
  grid:      'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 w-full',
  section:   'flex flex-col gap-6 w-full',
  container: 'flex flex-col gap-4 w-full',
};

// ─── Recursive element renderer ───────────────────────────────────────────────

function SpecElement({ elementKey, elements, isStreaming, depth = 0 }) {
  const el = elements?.[elementKey];
  if (!el) return null;

  const props = el.props ?? {};
  const childKeys = el.children ?? [];
  const type = el.type ?? '';

  const renderChildren = () =>
    childKeys.map((k) => (
      <SpecElement key={k} elementKey={k} elements={elements} isStreaming={isStreaming} depth={depth + 1} />
    ));

  // ── Layout containers ──
  if (['container', 'column', 'stack', 'section'].includes(type)) {
    return <div className={LAYOUT_CLASS[type] ?? LAYOUT_CLASS.column}>{renderChildren()}</div>;
  }

  if (type === 'row') {
    return <div className={LAYOUT_CLASS.row}>{renderChildren()}</div>;
  }

  if (type === 'grid') {
    const cols = props.columns;
    const cls = cols === 2
      ? 'grid grid-cols-1 md:grid-cols-2 gap-4 w-full'
      : cols === 4
      ? 'grid grid-cols-2 xl:grid-cols-4 gap-4 w-full'
      : LAYOUT_CLASS.grid;
    return <div className={cls}>{renderChildren()}</div>;
  }

  // ── Card ──
  if (['card', 'Card'].includes(type)) {
    const { title, description, subtitle } = props;
    return (
      <Card className="w-full">
        {(title || subtitle || description) && (
          <CardHeader className="pb-2">
            {title && <CardTitle className="text-sm font-semibold">{title}</CardTitle>}
            {(subtitle || description) && (
              <p className="text-xs text-muted-foreground">{subtitle ?? description}</p>
            )}
          </CardHeader>
        )}
        <CardContent className={title || subtitle || description ? 'pt-0' : ''}>
          {childKeys.length > 0
            ? renderChildren()
            : isStreaming ? <Skeleton className="h-10 w-full rounded" /> : null}
        </CardContent>
      </Card>
    );
  }

  // ── Metric / KPI ──
  if (['metric_card', 'kpi_card'].includes(type)) {
    const node = { props, label: props.title };
    return (
      <div className="w-full">
        {isStreaming && !props.title
          ? <Skeleton className="h-28 w-full rounded-xl" />
          : <AppMetricWidget node={node} liveData={null} />}
      </div>
    );
  }

  // ── Charts ──
  if (['bar_chart', 'line_chart', 'area_chart', 'pie_chart', 'scatter_chart', 'heatmap'].includes(type)) {
    const node = { props, component_type: props.chart_type ?? type, label: props.title };
    return (
      <div className="w-full">
        {isStreaming && !props.title
          ? <Skeleton className="h-56 w-full rounded-xl" />
          : <AppChartWidget node={node} liveData={null} />}
      </div>
    );
  }

  // ── Table ──
  if (['data_table', 'table'].includes(type)) {
    const node = { props, component_type: type, label: props.title };
    return (
      <div className="w-full">
        {isStreaming && !props.title
          ? <Skeleton className="h-48 w-full rounded-xl" />
          : <AppTableWidget node={node} liveData={null} />}
      </div>
    );
  }

  // ── Text / Markdown ──
  if (['text', 'markdown'].includes(type)) {
    const node = { props, component_type: type };
    return (
      <div className="w-full">
        {isStreaming && !props.content
          ? <Skeleton className="h-8 w-3/4 rounded" />
          : <AppTextWidget node={node} />}
      </div>
    );
  }

  // ── Tabs ──
  if (['Tabs', 'tabs'].includes(type)) {
    const { defaultValue, tabs = [] } = props;
    return (
      <Tabs defaultValue={defaultValue ?? tabs[0]?.value ?? childKeys[0]} className="w-full">
        {tabs.length > 0 && (
          <TabsList>
            {tabs.map((t) => <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>)}
          </TabsList>
        )}
        {renderChildren()}
      </Tabs>
    );
  }

  if (type === 'tab_panel') {
    return (
      <TabsContent value={props.value ?? elementKey}>{renderChildren()}</TabsContent>
    );
  }

  // ── Accordion ──
  if (['Accordion', 'accordion'].includes(type)) {
    return (
      <Accordion type={props.type ?? 'single'} collapsible={props.collapsible ?? true} className="w-full">
        {childKeys.map((k) => {
          const child = elements?.[k];
          const cProps = child?.props ?? {};
          return (
            <AccordionItem key={k} value={k}>
              <AccordionTrigger className="text-sm">{cProps.title ?? cProps.label ?? k}</AccordionTrigger>
              <AccordionContent>
                <SpecElement elementKey={k} elements={elements} isStreaming={isStreaming} depth={depth + 1} />
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    );
  }

  // ── Badge ──
  if (['Badge', 'badge'].includes(type)) {
    return <Badge variant={props.variant ?? 'default'}>{props.label ?? props.text ?? ''}</Badge>;
  }

  // ── Alert ──
  if (['Alert', 'alert'].includes(type)) {
    return (
      <Alert variant={props.variant ?? 'default'} className="w-full">
        {props.title && <AlertTitle>{props.title}</AlertTitle>}
        {props.description && <AlertDescription>{props.description}</AlertDescription>}
        {renderChildren()}
      </Alert>
    );
  }

  // ── Separator ──
  if (['Separator', 'separator', 'divider'].includes(type)) {
    return <Separator orientation={props.orientation ?? 'horizontal'} className="my-2" />;
  }

  // ── Progress ──
  if (['Progress', 'progress'].includes(type)) {
    return (
      <div className="w-full space-y-1">
        {props.label && <span className="text-xs text-muted-foreground">{props.label}</span>}
        <Progress value={props.value ?? 0} />
      </div>
    );
  }

  // ── Select ──
  if (['select', 'Select'].includes(type)) {
    const options = props.options ?? [];
    return (
      <div className="flex flex-col gap-1.5 w-full">
        {props.label && <Label className="text-xs">{props.label}</Label>}
        <Select defaultValue={props.default_value}>
          <SelectTrigger className="h-8 text-sm">
            <SelectValue placeholder={props.placeholder ?? props.label ?? 'Select…'} />
          </SelectTrigger>
          <SelectContent>
            {options.map((opt) => {
              const val = typeof opt === 'object' ? opt.value : opt;
              const lbl = typeof opt === 'object' ? opt.label : opt;
              return <SelectItem key={val} value={String(val)}>{lbl}</SelectItem>;
            })}
          </SelectContent>
        </Select>
      </div>
    );
  }

  // ── Button ──
  if (['button', 'Button'].includes(type)) {
    return (
      <Button
        variant={props.variant === 'primary' ? 'default' : (props.variant ?? 'outline')}
        size={props.size ?? 'sm'}
      >
        {props.label ?? props.text ?? 'Button'}
      </Button>
    );
  }

  // ── Input ──
  if (['input', 'Input'].includes(type)) {
    return (
      <div className="flex flex-col gap-1.5 w-full">
        {props.label && <Label className="text-xs">{props.label}</Label>}
        <Input type={props.type ?? 'text'} placeholder={props.placeholder ?? props.label} className="h-8 text-sm" />
      </div>
    );
  }

  // ── Date picker ──
  if (['date_picker', 'date_range'].includes(type)) {
    return (
      <div className="flex flex-col gap-1.5 w-full">
        {props.label && <Label className="text-xs">{props.label}</Label>}
        <Input type="date" placeholder={props.placeholder ?? 'Pick a date…'} className="h-8 text-sm" />
      </div>
    );
  }

  // ── Observability / specialised (placeholder card) ──
  if ([
    'prometheus_chart', 'logs', 'loki', 'traces', 'trace',
    'trace_timeline', 'service_health_card', 'map', 'map_choropleth', 'choropleth',
  ].includes(type)) {
    return (
      <Card className="w-full">
        <CardHeader className="pb-1">
          <CardTitle className="text-sm font-medium text-muted-foreground">{props.title ?? type}</CardTitle>
        </CardHeader>
        <CardContent>
          {isStreaming
            ? <Skeleton className="h-32 w-full rounded" />
            : <div className="flex h-32 items-center justify-center text-xs text-muted-foreground border-2 border-dashed rounded-lg">{type}</div>}
        </CardContent>
      </Card>
    );
  }

  // ── Fallback — render children or a placeholder ──
  if (childKeys.length > 0) {
    return <div className={LAYOUT_CLASS.column}>{renderChildren()}</div>;
  }

  return (
    <div className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground font-mono">
      {props.title ?? props.label ?? type}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

const LiveDashboardStream = ({ spec, isStreaming }) => {
  const hasContent = spec?.root && spec?.elements && Object.keys(spec.elements).length > 0;

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      {/* Header bar */}
      <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 border-b border-border bg-background">
        <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Live Preview
        </span>
        {isStreaming && (
          <span className="ml-auto flex items-center gap-1 text-xs text-blue-500">
            <Loader2 className="h-3 w-3 animate-spin" />
            Building…
          </span>
        )}
      </div>

      {/* Preview area */}
      <div className="flex-1 overflow-y-auto p-4">
        {!hasContent ? (
          <EmptyPreview isStreaming={isStreaming} />
        ) : (
          <SpecElement
            elementKey={spec.root}
            elements={spec.elements}
            isStreaming={isStreaming}
            depth={0}
          />
        )}
      </div>
    </div>
  );
};

function EmptyPreview({ isStreaming }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
      <div className="h-14 w-14 rounded-full bg-muted flex items-center justify-center">
        {isStreaming ? (
          <Loader2 className="h-7 w-7 text-blue-400 animate-spin" />
        ) : (
          <LayoutDashboard className="h-7 w-7 text-muted-foreground/40" />
        )}
      </div>
      <p className="text-sm text-muted-foreground max-w-[260px]">
        {isStreaming
          ? 'Building your dashboard… widgets will appear here as they are designed.'
          : 'The live preview will appear here once generation starts.'}
      </p>
    </div>
  );
}

export default LiveDashboardStream;
