import PropTypes from 'prop-types';
import { Suspense } from 'react';
import { LoadingScreen } from './LoadingScreen';
import { ErrorBoundary } from 'react-error-boundary';
import { recoverFromChunkLoadError } from '@/utils/chunkLoadRecovery';

export default function SuspenseWithErrBry(props) {
  const { children, fallback = <LoadingScreen />, errorFallback = defaultErrorFallBack } = props;
  const handleError = (error) => {
    recoverFromChunkLoadError(error).catch(() => {
      // Error recovery is best-effort and should not throw from the boundary callback.
    });
  };

  return (
    <ErrorBoundary
      onError={handleError}
      fallbackRender={({ error, resetErrorBoundary }) =>
        errorFallback?.({ error, resetErrorBoundary })
      }
    >
      <Suspense fallback={fallback}>{children}</Suspense>
    </ErrorBoundary>
  );
}

SuspenseWithErrBry.propTypes = {
  children: PropTypes.node.isRequired,
  fallback: PropTypes.node,
  errorFallback: PropTypes.func,
};

function defaultErrorFallBack() {
  return <div className="text-destructive">Something went wrong.</div>;
}
