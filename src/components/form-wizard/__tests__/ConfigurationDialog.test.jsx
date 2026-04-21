import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfigurationDialog } from '../ConfigurationDialog';

vi.mock('@/utils/form-wizard-utils/tools-config-step-utils', () => ({
  formatLabel: (value) => `Formatted:${value}`,
}));

vi.mock('../ToolCategoryModalContent', () => ({
  ToolCategoryModalContent: ({ activeTile }) => (
    <div data-testid="tool-category-content">{activeTile?.category_name ?? 'none'}</div>
  ),
}));

describe('ConfigurationDialog', () => {
  const onClose = vi.fn();
  const onFieldChange = vi.fn();

  const activeTile = {
    category_name: 'web-scraping',
    tools: [
      {
        id: 't1',
        name: 'first-tool',
        schema: {
          properties: {
            token: { type: 'string', 'x-preconfigured': true },
            duplicate: { type: 'string', 'x-preconfigured': true },
          },
        },
      },
      {
        id: 't2',
        name: 'second-tool',
        schema: {
          properties: {
            duplicate: { type: 'string', 'x-preconfigured': true },
            hidden: { type: 'string' },
          },
        },
      },
    ],
  };

  it('renders formatted title and passes transformed active tile to modal content', () => {
    render(
      <ConfigurationDialog
        activeTile={activeTile}
        existingConfiguration={{ selectedToolIds: ['second-tool'] }}
        categoryConfigurations={{}}
        onClose={onClose}
        onFieldChange={onFieldChange}
      />
    );

    expect(screen.getByText('Formatted:web-scraping')).toBeInTheDocument();
    expect(screen.getByTestId('tool-category-content')).toHaveTextContent('web-scraping');
  });

  it('handles null active tile by keeping the dialog closed', () => {
    render(
      <ConfigurationDialog
        activeTile={null}
        existingConfiguration={{}}
        categoryConfigurations={{}}
        onClose={onClose}
        onFieldChange={onFieldChange}
      />
    );

    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save configuration' })).not.toBeInTheDocument();
  });

  it('handles tools without schema properties', () => {
    render(
      <ConfigurationDialog
        activeTile={{
          category_name: 'automation',
          tools: [{ id: 't3', name: 'minimal-tool' }],
        }}
        existingConfiguration={{ selectedToolIds: [] }}
        categoryConfigurations={{}}
        onClose={onClose}
        onFieldChange={onFieldChange}
      />
    );

    expect(screen.getByText('Formatted:automation')).toBeInTheDocument();
    expect(screen.getByTestId('tool-category-content')).toHaveTextContent('automation');
  });
});
