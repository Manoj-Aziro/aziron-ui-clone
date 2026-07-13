import PropTypes from 'prop-types';

import { arr, propsOf, str } from './helpers';

const metricValuePropType = PropTypes.oneOfType([
  PropTypes.string,
  PropTypes.number,
  PropTypes.bool,
]);

const metricItemPropType = PropTypes.shape({
  label: metricValuePropType,
  value: metricValuePropType,
  unit: metricValuePropType,
  title: metricValuePropType,
  trend: metricValuePropType,
});

const metricsElementPropType = PropTypes.shape({
  props: PropTypes.shape({
    title: metricValuePropType,
    metrics: PropTypes.arrayOf(metricItemPropType),
  }),
});

const metricElementPropType = PropTypes.shape({
  props: metricItemPropType,
});

const progressElementPropType = PropTypes.shape({
  props: PropTypes.shape({
    label: metricValuePropType,
    value: metricValuePropType,
  }),
});

const skeletonElementPropType = PropTypes.shape({
  props: PropTypes.shape({
    width: metricValuePropType,
    height: metricValuePropType,
  }),
});

export function MetricsRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div className="space-y-2">
      {props.title ? (
        <div className="text-xs font-medium text-muted-foreground">{str(props.title)}</div>
      ) : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {arr(props.metrics).map((metric, index) => (
          <div
            key={`${str(metric?.label)}-${String(metric?.value)}-${index}`}
            className="rounded-md border border-border bg-muted/20 px-2 py-1.5"
          >
            <div className="text-[11px] text-muted-foreground">{str(metric?.label)}</div>
            <div className="text-sm font-semibold">
              {str(metric?.value)}
              {metric?.unit ? ` ${str(metric.unit)}` : ''}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MetricRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div className="rounded-md border border-border bg-muted/20 px-2 py-1.5">
      <div className="text-[11px] text-muted-foreground">{str(props.label)}</div>
      <div className="text-sm font-semibold">
        {str(props.value)}
        {props.unit ? ` ${str(props.unit)}` : ''}
      </div>
    </div>
  );
}

export function StatRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div className="rounded-md border border-border p-2">
      <div className="text-[11px] text-muted-foreground">{str(props.label || props.title)}</div>
      <div className="text-lg font-semibold">{str(props.value)}</div>
      {props.trend ? <div className="text-xs text-muted-foreground">{str(props.trend)}</div> : null}
    </div>
  );
}

export function ProgressRenderer({ element }) {
  const props = propsOf(element);
  const value = Number(props.value || 0);
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <div className="space-y-1">
      {props.label ? <div className="text-xs text-muted-foreground">{str(props.label)}</div> : null}
      <div className="h-2 w-full rounded-full bg-muted">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

export function SpinnerRenderer() {
  return (
    <div className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
  );
}

export function SkeletonRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div
      className="animate-pulse rounded-md bg-muted/70"
      style={{ width: str(props.width || '100%'), height: str(props.height || '1rem') }}
    />
  );
}

MetricsRenderer.propTypes = {
  element: metricsElementPropType,
};

MetricRenderer.propTypes = {
  element: metricElementPropType,
};

StatRenderer.propTypes = {
  element: metricElementPropType,
};

ProgressRenderer.propTypes = {
  element: progressElementPropType,
};

SkeletonRenderer.propTypes = {
  element: skeletonElementPropType,
};
