export const findEntityNameById = (entities = [], entityId, fallback = 'Unknown') => {
  const entity = entities.find((entry) => entry.id === entityId);
  return entity?.name || fallback;
};

export const buildOptionList = (
  entities = [],
  { valueKey = 'id', labelKey = 'name', fallbackLabel = '' } = {}
) =>
  entities.map((entity) => ({
    value: entity?.[valueKey],
    label: entity?.[labelKey] || fallbackLabel,
  }));
