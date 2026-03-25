import { Loader2, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { Card } from '@/components/ui/card';
import apiClient from '@/lib/apiClient';
import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { ConfigurationDialog } from './ConfigurationDialog';
import { TileCard } from './TileCard';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { ButtonGroup } from '../ui/button-group';
import { Button } from '../ui/button';

export function ToolConfigurationStep({ values = {}, onFieldChange }) {
  const { toolsCat } = useSelector((state) => state.createAgent);
  const agent = useSelector((state) => state.createAgent);

  const [dialogOpen, setDialogOpen] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const {
    data: tiles,
    isFetching: isLoading,
    isError,
  } = useQuery({
    queryKey: ['tools-schema'],
    queryFn: async () => {
      const { data } = await apiClient.get('api/v1/tools');

      let categories = {};

      data.tools.forEach((el) => {
        if (el.category in categories) {
          categories[el.category].push(el);
        } else {
          categories[el.category] = [el];
        }
      });

      return categories;
    },
    initialData: {},
  });

  // Keep wizardState.tools.categoryConfigurations in sync with selected tools in Redux
  useEffect(() => {
    if (!onFieldChange) return;

    const derivedCategoryConfigurations = Object.fromEntries(
      Object.entries(toolsCat || {}).map(([categoryName, tools]) => {
        const selectedToolIds = (tools || []).map((tool) => tool.name);
        const configValues = (tools || []).reduce((acc, tool) => {
          return { ...acc, ...(tool.schema || {}) };
        }, {});

        return [
          categoryName,
          {
            categoryLabel: formatLabel(categoryName),
            selectedToolIds,
            configValues,
          },
        ];
      })
    );

    const existing = values.categoryConfigurations || {};
    const existingJson = JSON.stringify(existing);
    const nextJson = JSON.stringify(derivedCategoryConfigurations);

    if (existingJson !== nextJson) {
      onFieldChange('categoryConfigurations', derivedCategoryConfigurations);
    }
  }, [onFieldChange, toolsCat, values.categoryConfigurations]);

  // 🔍 Filter logic
  const filteredTiles = Object.entries(tiles).reduce((acc, [key, valArr]) => {
    const query = searchQuery.toLowerCase().trim();

    if (!query) {
      acc[key] = valArr;
      return acc;
    }

    // Match category name
    const categoryMatch = key.toLowerCase().includes(query);

    // Match tools inside category
    const filteredTools = valArr.filter((tool) => tool.name.toLowerCase().includes(query));

    if (categoryMatch || filteredTools.length > 0) {
      acc[key] = categoryMatch ? valArr : filteredTools;
    }

    return acc;
  }, {});

  const closeDialog = useCallback(() => {
    setDialogOpen(false);
  }, []);

  const openDialog = useCallback((tile) => {
    if (!tile) return;
    setDialogOpen(tile);
  }, []);

  if (isError) {
    return (
      <Card className="flex items-center justify-center p-10 text-sm text-muted-foreground">
        Failed to load tool categories. Please try again later.
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Label className="text-lg font-bold">Configure Tools & Integrations</Label>
          <p className="text-sm text-muted-foreground">
            Select the integrations your agent can use to perform actions.
          </p>
        </div>
      </div>

      {/* 🔍 Search */}
      <div>
        <ButtonGroup className="w-full">
          <Input
            id="input-button-group"
            type="text"
            placeholder="Search tool categories or tools..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <Button variant="outline">
            <Search />
          </Button>
        </ButtonGroup>
      </div>

      {isLoading ? (
        <Card className="flex items-center justify-center p-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading categories...
        </Card>
      ) : Object.entries(filteredTiles).length === 0 ? (
        <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">
          No matching tool categories found.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Object.entries(filteredTiles).map(([key, valArr]) => {
            const tile = {
              type: 'tool_category',
              category_name: key,
              display_name: formatLabel(key),
              item_count: valArr.length,
              icon_base64: undefined,
            };

            const tools = valArr.map((e) => ({
              ...e,
              id: e.name,
            }));

            tile.tools = tools;

            return (
              <TileCard
                isSelected={toolsCat[key]}
                key={tile.category_name}
                tile={tile}
                onOpenDialog={openDialog}
              />
            );
          })}
        </div>
      )}

      {/* Modal */}
      <ConfigurationDialog
        activeTile={dialogOpen}
        onClose={closeDialog}
        onFieldChange={onFieldChange}
      />
    </div>
  );
}
