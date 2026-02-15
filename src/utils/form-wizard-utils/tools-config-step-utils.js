import { PREDEFINED_CATEGORY_SCHEMAS } from '@/constants/tool-config-step-constant';
import { getDiscoveryTools } from '@/services/apiService';
import { formatProviderLabel } from '../dashboard-data';

export async function genDiscoverTools() {
  const { data } = await getDiscoveryTools();

  const rawToolsData = data.data;

  let allTiles = [];
  if (rawToolsData && typeof rawToolsData === 'object') {
    Object.entries(rawToolsData).forEach(([categoryKey, toolsArray]) => {
      if (!Array.isArray(toolsArray) || toolsArray.length === 0) {
        return;
      }

      const categorySchema =
        PREDEFINED_CATEGORY_SCHEMAS[categoryKey] || PREDEFINED_CATEGORY_SCHEMAS._default;

      const transformedTools = toolsArray.map((tool, index) => ({
        id: tool?.name || `${categoryKey}-${index}`,
        name: tool?.name || '',
        version: tool?.version || '1.0.0',
        description: tool?.description || '',
        category: categoryKey,
        schema: categorySchema,
      }));

      allTiles.push({
        type: 'tool_category',
        category_name: categoryKey,
        display_name: formatProviderLabel(categoryKey),
        item_count: transformedTools.length,
        icon_base64: undefined,
        items: transformedTools,
        // For backward compatibility with tool categories
        tool_count: transformedTools.length,
        tools: transformedTools,
      });
    });
  }

  return allTiles;
}

export const formatLabel = (value = '') =>
  value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();

export function getFormDefinition(category) {
  if (!category) {
    return { title: '', description: '', fields: [] };
  }

  const primaryTool = category?.tools?.[0];
  const properties = primaryTool?.schema?.properties || {};
  const required = primaryTool?.schema?.required || [];

  const fields = Object.entries(properties).map(([name, schema]) => {
    const hasEnum = Array.isArray(schema.enum) && schema.enum.length > 0;
    const fieldType = hasEnum
      ? 'select'
      : schema.type === 'integer'
        ? 'number'
        : schema.type === 'boolean'
          ? 'switch'
          : schema.type === 'array' || schema.type === 'object'
            ? 'textarea'
            : 'text';

    return {
      name,
      label: formatLabel(name),
      type: fieldType,
      description: schema.description,
      required: required.includes(name),
      options: hasEnum
        ? schema.enum.map((option) => ({ label: formatLabel(String(option)), value: option }))
        : undefined,
      defaultValue: schema.default,
    };
  });

  return {
    title: category.display_name || formatLabel(category.category_name),
    description: primaryTool?.description || 'Configure the connection settings for this tool.',
    fields,
  };
}

export function buildDefaultValues(fields, existingValues = {}) {
  return fields.reduce((accumulator, field) => {
    if (existingValues[field.name] !== undefined) {
      accumulator[field.name] = existingValues[field.name];
      return accumulator;
    }

    if (field.defaultValue !== undefined) {
      accumulator[field.name] = field.defaultValue;
      return accumulator;
    }

    if (field.type === 'switch') {
      accumulator[field.name] = false;
      return accumulator;
    }

    accumulator[field.name] = '';
    return accumulator;
  }, {});
}
