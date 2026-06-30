import { ArrowLeft, Loader2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const infoItemPropType = PropTypes.shape({
  label: PropTypes.string,
  value: PropTypes.node,
});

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

DetailShell.propTypes = {
  backTo: PropTypes.string,
  backLabel: PropTypes.string,
  title: PropTypes.node,
  subtitle: PropTypes.node,
  icon: PropTypes.elementType,
  actions: PropTypes.node,
  children: PropTypes.node,
};

export function LoadingDetail({ rows = 6 }) {
  const skeletonRows = Array.from({ length: rows }, (_, rowIndex) => `loading-row-${rowIndex}`);

  return (
    <section className="space-y-4 px-4 py-6 lg:px-8">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 lg:grid-cols-2">
        {skeletonRows.map((rowId) => (
          <Skeleton key={rowId} className="h-32 w-full" />
        ))}
      </div>
    </section>
  );
}

LoadingDetail.propTypes = {
  rows: PropTypes.number,
};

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

EmptyDetail.propTypes = {
  title: PropTypes.node,
  message: PropTypes.node,
};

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

InfoGrid.propTypes = {
  items: PropTypes.arrayOf(infoItemPropType),
};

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
            {list.map((item) => (
              <Badge key={String(item)} variant="outline">
                {String(item)}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

PillList.propTypes = {
  title: PropTypes.node,
  items: PropTypes.oneOfType([PropTypes.arrayOf(PropTypes.node), PropTypes.string]),
  empty: PropTypes.node,
};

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

TextBlock.propTypes = {
  title: PropTypes.node,
  description: PropTypes.node,
  value: PropTypes.node,
  empty: PropTypes.node,
};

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

JsonBlock.propTypes = {
  title: PropTypes.node,
  value: PropTypes.any,
};

export function ActionButton({ loading, icon: Icon, children, ...props }) {
  let iconContent = null;

  if (loading) {
    iconContent = <Loader2 className="mr-2 h-4 w-4 animate-spin" />;
  } else if (Icon) {
    iconContent = <Icon className="mr-2 h-4 w-4" />;
  }

  return (
    <Button {...props} disabled={props.disabled || loading}>
      {iconContent}
      {children}
    </Button>
  );
}

ActionButton.propTypes = {
  loading: PropTypes.bool,
  icon: PropTypes.elementType,
  children: PropTypes.node,
  disabled: PropTypes.bool,
};
