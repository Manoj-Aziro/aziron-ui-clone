import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';

import { Card } from '@/components/ui/card';
import apiClient from '@/lib/apiClient';
import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { useQuery } from '@tanstack/react-query';
import { ConfigurationDialog } from './ConfigurationDialog';
import { TileCard } from './TileCard';

async function getToolsSchema() {
  const { data } = await apiClient.get('api/v1/tools');

  const categories = {};

  data.tools.forEach((el) => {
    if (el.category in categories) {
      categories[el.category].push(el);
    } else {
      categories[el.category] = [el];
    }
  });

  return categories;
}

export function ToolConfigurationStep({ values = {}, onFieldChange }) {
  const [dialogOpen, setDialogOpen] = useState(null);
  const { categoryConfigurations = {}, rawToolCategories = [], rawAllowedTools = [] } = values;
  const hasReconstructedRef = useRef(false);

  const {
    data: tiles,
    isFetching: isLoading,
    isError,
  } = useQuery({
    queryKey: ['tools-schema'],
    queryFn: getToolsSchema,
    initialData: {},
  });

  useEffect(() => {
    if (
      hasReconstructedRef.current ||
      Object.keys(categoryConfigurations).length > 0 ||
      rawToolCategories.length === 0 ||
      isLoading ||
      Object.keys(tiles).length === 0
    ) {
      return;
    }

    const reconstructed = {};
    for (const cat of rawToolCategories) {
      if (tiles[cat]) {
        reconstructed[cat] = {
          categoryLabel: formatLabel(cat),
          selectedToolIds: tiles[cat]
            .filter((t) => rawAllowedTools.includes(t.name))
            .map((t) => t.name),
          configValues: {},
        };
      }
    }

    if (Object.keys(reconstructed).length > 0) {
      hasReconstructedRef.current = true;
      onFieldChange?.('categoryConfigurations', reconstructed);
    }
  }, [tiles, isLoading, categoryConfigurations, rawToolCategories, rawAllowedTools, onFieldChange]);

  const closeDialog = useCallback(() => {
    setDialogOpen(false);
  }, []);

  const openDialog = useCallback((tile) => {
    if (!tile) return;

    return setDialogOpen(tile);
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
          <p className="text-base font-semibold text-foreground">Tool categories</p>
          <p className="text-sm text-muted-foreground">
            Connect integrations that your agent can rely on for actions.
          </p>
        </div>
      </div>

      {isLoading ? (
        <Card className="flex items-center justify-center p-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading categories...
        </Card>
      ) : Object.entries(tiles)?.length === 0 ? (
        <Card className="border-dashed p-8 text-center text-sm text-muted-foreground">
          No tool categories are available yet.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Object.entries(tiles)?.map(([key, valArr]) => {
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
                isSelected={Boolean(categoryConfigurations[key])}
                key={tile.category_name}
                tile={tile}
                onOpenDialog={openDialog}
                onDeleteConfiguration={() => {
                  const nextConfigurations = { ...categoryConfigurations };
                  delete nextConfigurations[key];
                  onFieldChange?.('categoryConfigurations', nextConfigurations);
                }}
              />
            );
          })}
        </div>
      )}

      {/* //! MODAL */}
      <ConfigurationDialog
        activeTile={dialogOpen}
        existingConfiguration={
          dialogOpen ? categoryConfigurations[dialogOpen.category_name] || null : null
        }
        categoryConfigurations={categoryConfigurations}
        onClose={closeDialog}
        onFieldChange={onFieldChange}
      />
    </div>
  );
}

ToolConfigurationStep.propTypes = {
  values: PropTypes.shape({
    categoryConfigurations: PropTypes.object,
    rawToolCategories: PropTypes.arrayOf(PropTypes.string),
    rawAllowedTools: PropTypes.arrayOf(PropTypes.string),
  }),
  onFieldChange: PropTypes.func,
};
