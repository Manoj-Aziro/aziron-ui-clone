import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function normalizeList(response) {
  return response?.data?.data || response?.data || [];
}

export function formatLabel(value) {
  return String(value || 'not set')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

export function safeArray(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  if (typeof value === 'string')
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  return [];
}

export function DetailShell({ backTo, backLabel, title, subtitle, icon: Icon, actions, children }) {
  return (
    <section className="space-y-6 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
            <Link to={backTo}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              {backLabel}
            </Link>
          </Button>
          <h1 className="flex items-center gap-2 text-3xl font-semibold text-foreground">
            {Icon && <Icon className="h-7 w-7 shrink-0" />}
            <span className="truncate">{title}</span>
          </h1>
          {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function LoadingDetail({ rows = 6 }) {
  return (
    <section className="space-y-4 px-4 py-6 lg:px-8">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className="h-32 w-full" />
        ))}
      </div>
    </section>
  );
}

export function EmptyDetail({
  title = 'Not found',
  message = 'The requested record could not be loaded.',
}) {
  return (
    <section className="px-4 py-10 lg:px-8">
      <Card hoverable={false} className="rounded-lg">
        <CardContent className="p-10 text-center">
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    </section>
  );
}

export function InfoGrid({ items }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-md border p-3">
          <div className="text-xs font-medium uppercase text-muted-foreground">{item.label}</div>
          <div className="mt-1 break-words text-sm font-medium">{item.value || '—'}</div>
        </div>
      ))}
    </div>
  );
}

export function PillList({ title, items, empty = 'None captured.' }) {
  const list = safeArray(items);
  return (
    <Card hoverable={false} className="rounded-lg">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{list.length} items</CardDescription>
      </CardHeader>
      <CardContent>
        {list.length === 0 ? (
          <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
            {empty}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {list.map((item, index) => (
              <Badge key={`${item}-${index}`} variant="outline">
                {String(item)}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function TextBlock({ title, description, value, empty = 'No text available.' }) {
  return (
    <Card hoverable={false} className="rounded-lg">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {value ? (
          <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-md bg-muted p-4 text-sm leading-6">
            {value}
          </pre>
        ) : (
          <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
            {empty}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function JsonBlock({ title, value }) {
  return (
    <Card hoverable={false} className="rounded-lg">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-md bg-muted p-4 text-xs leading-5">
          {JSON.stringify(value || {}, null, 2)}
        </pre>
      </CardContent>
    </Card>
  );
}

export function ActionButton({ loading, icon: Icon, children, ...props }) {
  return (
    <Button {...props} disabled={props.disabled || loading}>
      {loading ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : Icon ? (
        <Icon className="mr-2 h-4 w-4" />
      ) : null}
      {children}
    </Button>
  );
}
