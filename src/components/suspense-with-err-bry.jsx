import PropTypes from 'prop-types';
import { Suspense } from 'react';
import { LoadingScreen } from './LoadingScreen';
import { ErrorBoundary } from 'react-error-boundary';

export default function SuspenseWithErrBry({ children, fallback = <LoadingScreen /> }) {
  return (
    <ErrorBoundary fallback={<div>Something went wrong.</div>}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </ErrorBoundary>
  );
}

SuspenseWithErrBry.propTypes = {
  children: PropTypes.node.isRequired,
  fallback: PropTypes.node,
};
