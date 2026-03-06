import React from 'react';
import PropTypes from 'prop-types';
import { LoadingScreen } from './LoadingScreen';
import { Button } from './ui/button';

/**
 * StateRenderer
 *
 * Renders one of:
 * - loadingComponent when `loading` is true
 * - errorComponent when `error` is truthy
 * - emptyComponent when children is null/undefined/empty
 * - children when ready
 *
 * Props:
 * - loading: boolean
 * - error: boolean | object | string
 * - children: React node (data UI)
 * - loadingComponent: optional node to render while loading
 * - errorComponent: optional node to render on error (if omitted a basic message + optional retry is shown)
 * - emptyComponent: optional node to render when children is falsy
 * - onRetry: optional function to call for retry action
 */
export default function StateRenderer({
  isLoading,
  error,
  children,
  loadingComponent,
  errorComponent,
  emptyComponent,
  onRetry,
}) {
  if (isLoading) {
    return loadingComponent ?? <LoadingScreen />;
  }

  if (error) {
    if (errorComponent) return errorComponent;

    // default error UI
    const message = typeof error === 'string' ? error : (error?.message ?? 'Something went wrong');
    return (
      <div className="p-4 text-center">
        <div className="mb-2 text-sm font-medium text-destructive">{message}</div>
        {onRetry ? (
          <div>
            <Button variant="ghost" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  // children might be falsy (null/undefined/empty)
  const hasChildren = React.Children.count(children) > 0;
  if (!hasChildren) {
    return emptyComponent ?? null;
  }

  return <>{children}</>;
}

StateRenderer.propTypes = {
  isLoading: PropTypes.bool,
  error: PropTypes.oneOfType([PropTypes.bool, PropTypes.string, PropTypes.object]),
  children: PropTypes.node,
  loadingComponent: PropTypes.node,
  errorComponent: PropTypes.node,
  emptyComponent: PropTypes.node,
  onRetry: PropTypes.func,
};

StateRenderer.defaultProps = {
  isLoading: false,
  error: false,
  children: null,
  loadingComponent: null,
  errorComponent: null,
  emptyComponent: null,
  onRetry: undefined,
};
