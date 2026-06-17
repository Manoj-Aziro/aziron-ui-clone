import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { toast } from 'sonner';
import { ToolCategoryModalContent } from '../ToolCategoryModalContent';

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

// Mock DynamicForm to a passthrough so we don't exercise react-hook-form field internals here.
vi.mock('../DynamicForm', () => ({
  DynamicForm: ({ label }) => <div data-testid={`dynamic-form-${label}`}>{label}</div>,
}));

// Mock ToolsList to expose add/remove callbacks as buttons.
vi.mock('../ToolsList', () => ({
  ToolsList: ({ activeTile, handleActiveFormSchema, removeActiveFormSchema }) => (
    <div data-testid="tools-list">
      {(activeTile?.tools || []).map((tool) => (
        <div key={tool.id}>
          <button type="button" onClick={() => handleActiveFormSchema(tool)}>
            {`add-${tool.name}`}
          </button>
          <button type="button" onClick={() => removeActiveFormSchema(tool)}>
            {`remove-${tool.name}`}
          </button>
        </div>
      ))}
    </div>
  ),
}));

const TOOL_WITH_SCHEMA = {
  id: 'scrape',
  name: 'scrape',
  defaultValue: true,
  schema: {
    properties: {
      url: { type: 'string', 'x-preconfigured': true },
    },
    required: ['url'],
  },
};

const TOOL_NO_SCHEMA = {
  id: 'ping',
  name: 'ping',
  defaultValue: false,
  schema: { properties: {} },
};

const BASE_TILE = {
  category_name: 'web_scraping',
  display_name: 'Web Scraping',
  tools: [TOOL_WITH_SCHEMA, TOOL_NO_SCHEMA],
};

describe('ToolCategoryModalContent', () => {
  const onFieldChange = vi.fn();
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the form section when a default-selected tool has schema properties', () => {
    render(
      <ToolCategoryModalContent
        activeTile={BASE_TILE}
        categoryConfigurations={{}}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    expect(screen.getByText('Selected tools')).toBeInTheDocument();
    expect(screen.getByTestId('dynamic-form-url')).toBeInTheDocument();
  });

  it('does not render the form section when no selected tool has properties', () => {
    const tile = {
      ...BASE_TILE,
      tools: [TOOL_NO_SCHEMA],
    };

    render(
      <ToolCategoryModalContent
        activeTile={tile}
        categoryConfigurations={{}}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    expect(screen.queryByTestId('dynamic-form-url')).not.toBeInTheDocument();
  });

  it('saves configuration on submit with selected tools', async () => {
    const { container } = render(
      <ToolCategoryModalContent
        activeTile={BASE_TILE}
        categoryConfigurations={{ existing: { a: 1 } }}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(onFieldChange).toHaveBeenCalledWith(
        'categoryConfigurations',
        expect.objectContaining({
          existing: { a: 1 },
          web_scraping: expect.objectContaining({
            categoryLabel: 'Web Scraping',
            selectedToolIds: ['scrape'],
          }),
        })
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('deletes the category from configurations on submit when no tools are selected', async () => {
    const { container } = render(
      <ToolCategoryModalContent
        activeTile={{ ...BASE_TILE, tools: [TOOL_NO_SCHEMA] }}
        categoryConfigurations={{ web_scraping: { old: true }, other: { keep: true } }}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    // ping has defaultValue false, so defaultSelectedTools is empty -> length 0 -> delete branch.
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(onFieldChange).toHaveBeenCalledWith('categoryConfigurations', {
        other: { keep: true },
      });
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('falls back to formatLabel for categoryLabel when display_name missing', async () => {
    const { container } = render(
      <ToolCategoryModalContent
        activeTile={{ ...BASE_TILE, display_name: undefined }}
        categoryConfigurations={{}}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(onFieldChange).toHaveBeenCalledWith(
        'categoryConfigurations',
        expect.objectContaining({
          web_scraping: expect.objectContaining({ categoryLabel: 'Web Scraping' }),
        })
      );
    });
  });

  it('adds a new schema via handleActiveFormSchema and dedupes repeated adds', () => {
    render(
      <ToolCategoryModalContent
        activeTile={{ ...BASE_TILE, tools: [{ ...TOOL_WITH_SCHEMA, defaultValue: false }] }}
        categoryConfigurations={{}}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    // Initially no default-selected tools => form not shown.
    expect(screen.queryByTestId('dynamic-form-url')).not.toBeInTheDocument();

    // Add the schema-bearing tool.
    fireEvent.click(screen.getByText('add-scrape'));
    expect(screen.getByTestId('dynamic-form-url')).toBeInTheDocument();

    // Adding again is a no-op (dedupe), still one form.
    fireEvent.click(screen.getByText('add-scrape'));
    expect(screen.getAllByTestId('dynamic-form-url')).toHaveLength(1);
  });

  it('removes a schema via removeActiveFormSchema', () => {
    render(
      <ToolCategoryModalContent
        activeTile={BASE_TILE}
        categoryConfigurations={{}}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    expect(screen.getByTestId('dynamic-form-url')).toBeInTheDocument();
    fireEvent.click(screen.getByText('remove-scrape'));
    expect(screen.queryByTestId('dynamic-form-url')).not.toBeInTheDocument();
  });

  it('builds default values from schema defaults (boolean and string) and existing config', async () => {
    const toolWithDefaults = {
      id: 'cfg',
      name: 'cfg',
      defaultValue: true,
      schema: {
        properties: {
          enabled: { type: 'boolean', default: true, 'x-preconfigured': true },
          token: { type: 'string', 'x-preconfigured': true },
          mode: { type: 'string', default: 'fast', 'x-preconfigured': true },
        },
        required: ['token'],
      },
    };

    const { container } = render(
      <ToolCategoryModalContent
        activeTile={{ ...BASE_TILE, tools: [toolWithDefaults] }}
        existingConfiguration={{ configValues: { token: 'abc' } }}
        categoryConfigurations={undefined}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    // Form section renders for each schema property.
    expect(screen.getByTestId('dynamic-form-enabled')).toBeInTheDocument();
    expect(screen.getByTestId('dynamic-form-token')).toBeInTheDocument();
    expect(screen.getByTestId('dynamic-form-mode')).toBeInTheDocument();

    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(onFieldChange).toHaveBeenCalledWith(
        'categoryConfigurations',
        expect.objectContaining({
          web_scraping: expect.objectContaining({
            selectedToolIds: ['cfg'],
            categoryLabel: 'Web Scraping',
          }),
        })
      );
    });
  });

  it('skips schema groups whose properties are empty while rendering ones with properties', () => {
    const mixedTools = [
      TOOL_WITH_SCHEMA,
      { id: 'noprops', name: 'noprops', defaultValue: true, schema: { properties: {} } },
    ];

    render(
      <ToolCategoryModalContent
        activeTile={{ ...BASE_TILE, tools: mixedTools }}
        categoryConfigurations={{}}
        onFieldChange={onFieldChange}
        onClose={onClose}
      />
    );

    // The schema with properties renders its field.
    expect(screen.getByTestId('dynamic-form-url')).toBeInTheDocument();
    // The empty-properties schema renders no DynamicForm.
    expect(screen.queryByTestId('dynamic-form-noprops')).not.toBeInTheDocument();
  });

  it('shows an error toast when onFieldChange throws during submit', async () => {
    const throwingOnFieldChange = vi.fn(() => {
      throw new Error('boom');
    });

    const { container } = render(
      <ToolCategoryModalContent
        activeTile={BASE_TILE}
        categoryConfigurations={{}}
        onFieldChange={throwingOnFieldChange}
        onClose={onClose}
      />
    );

    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'An error occurred while saving the configuration. Please try again.'
      );
    });
  });
});
