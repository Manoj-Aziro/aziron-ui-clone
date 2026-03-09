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
