export const isRenderablePrimitive = (value) =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

export const safeObjectEntries = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : [];

export const renderStructuredValue = (value, keyPrefix) => {
  if (value == null) {
    return null;
  }

  if (isRenderablePrimitive(value)) {
    return <div className="text-sm text-foreground">{String(value)}</div>;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return null;
    }

    const primitivesOnly = value.every(isRenderablePrimitive);
    if (primitivesOnly) {
      return (
        <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
          {value.map((item, index) => (
            <li key={`${keyPrefix}-item-${index}`}>{String(item)}</li>
          ))}
        </ul>
      );
    }

    return (
      <pre className="overflow-x-auto rounded-md bg-muted/30 p-2 text-xs text-foreground">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }

  return (
    <pre className="overflow-x-auto rounded-md bg-muted/30 p-2 text-xs text-foreground">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
};

export default renderStructuredValue;
