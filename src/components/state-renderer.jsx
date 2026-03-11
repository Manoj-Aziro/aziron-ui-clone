import React from 'react';
import PropTypes from 'prop-types';
import { LoadingScreen } from './LoadingScreen';
import { Button } from './ui/button';

/**
 * StateRenderer
 *
 * Renders one of:
 * - loadingComponent when `isLoading` is true
 * - errorComponent when `error` is truthy (if omitted a DefaultError UI is rendered)
 * - emptyComponent when children is null/undefined/empty (determined via React.Children.count)
 * - children when ready
 *
 * Props:
 * - isLoading: boolean
 * - error: boolean | object | string
 * - children: React node (data UI)
 * - loadingComponent: optional node to render while loading
 * - errorComponent: optional node to render on error (if omitted a DefaultError is used)
 * - emptyComponent: optional node to render when children is falsy
 * - onRetry: optional function to call for retry action (passed to default error UI when used)
 */
export default function StateRenderer({
  isLoading,
  error,
  children,
  loadingComponent,
  errorComponent = <DefaultError />,
  emptyComponent,
  onRetry,
}) {
  console.log(error, 'test error');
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

function DefaultError({ message, onRetry }) {
  return (
    <div className="p-4 text-center">
      <div className="mb-2 text-sm font-medium text-destructive">
        {message ?? 'Something went wrong'}
      </div>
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

DefaultError.propTypes = {
  message: PropTypes.string,
  onRetry: PropTypes.func,
};

DefaultError.defaultProps = {
  message: 'Something went wrong',
  onRetry: undefined,
};
