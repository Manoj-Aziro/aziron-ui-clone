const itemIdentity = (item) =>
  item?.id || item?.event_id || item?.incident_id || item?.external_id || null;

export function normalizeCursorPage(response, collectionKey) {
  if (Array.isArray(response)) {
    return { items: response, nextCursor: null };
  }

  const items = Array.isArray(response?.[collectionKey])
    ? response[collectionKey]
    : Array.isArray(response?.items)
      ? response.items
      : [];

  return {
    items,
    nextCursor: response?.next_cursor || response?.nextCursor || null,
  };
}

// Cursor pages can overlap when new telemetry arrives between requests. Keep
// the server order while removing only records with a stable identity.
export function mergeCursorItems(primary, secondary) {
  const seen = new Set();
  const merged = [];

  [...primary, ...secondary].forEach((item) => {
    const identity = itemIdentity(item);
    if (identity && seen.has(identity)) return;
    if (identity) seen.add(identity);
    merged.push(item);
  });

  return merged;
}

export function compactSignalParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  );
}
