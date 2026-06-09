import PropTypes from 'prop-types';
import { ErrorBoundary } from 'react-error-boundary';

export function RawFenceFallback({ language, rawCode }) {
  return (
    <pre className="my-4 overflow-x-auto rounded-xl border border-border bg-muted/20 p-3 text-xs">
      {language ? <div className="mb-2 text-[11px] text-muted-foreground">{language}</div> : null}
      <code>{rawCode}</code>
    </pre>
  );
}

RawFenceFallback.propTypes = {
  language: PropTypes.string,
  rawCode: PropTypes.string,
};

export function FenceRendererBoundary({ children, fallback }) {
  return <ErrorBoundary fallbackRender={() => fallback}>{children}</ErrorBoundary>;
}

FenceRendererBoundary.propTypes = {
  children: PropTypes.node.isRequired,
  fallback: PropTypes.node.isRequired,
};

export default FenceRendererBoundary;
