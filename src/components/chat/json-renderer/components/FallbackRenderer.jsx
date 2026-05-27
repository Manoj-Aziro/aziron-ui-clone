import PropTypes from 'prop-types';

import { renderStructuredValue, safeObjectEntries } from '../utils/renderStructuredValue';

function FallbackRenderer({ element, children }) {
  const props = element?.props && typeof element.props === 'object' ? element.props : {};
  const preferredKeys = ['title', 'label', 'value', 'text', 'content', 'description'];
  const visibleEntries = preferredKeys
    .filter((key) => props[key] != null)
    .map((key) => [key, props[key]]);
  const remainingEntries = safeObjectEntries(props).filter(
    ([key]) => !preferredKeys.includes(key) && key !== 'children'
  );

  return (
    <div className="space-y-2 rounded-md border border-border bg-card p-3">
      {visibleEntries.map(([key, value]) => {
        if (key === 'title' || key === 'label') {
          return (
            <div key={key} className="text-sm font-semibold text-foreground">
              {String(value)}
            </div>
          );
        }

        return <div key={key}>{renderStructuredValue(value, key)}</div>;
      })}

      {remainingEntries.map(([key, value]) => (
        <div key={key} className="space-y-1">
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {key}
          </div>
          {renderStructuredValue(value, key)}
        </div>
      ))}

      {children ? <div className="space-y-2">{children}</div> : null}
    </div>
  );
}

FallbackRenderer.propTypes = {
  element: PropTypes.shape({
    props: PropTypes.object,
  }),
  children: PropTypes.node,
};

export default FallbackRenderer;
