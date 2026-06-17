import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ToolCategoryModalContent } from '../ToolCategoryModalContent';

// Mock sonner toast so we can assert error path.
const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    error: (...args) => toastError(...args),
  },
}));

// Stub DynamicForm to a lightweight component so we don't depend on
// react-hook-form Controller / Select internals. We still register the
// field with the parent form (so submitted values include it under the
// `shouldUnregister: true` setting) and render the label so we can assert
// which fields appear in the form pane.
vi.mock('../DynamicForm', () => ({
  DynamicForm: ({ label, form }) => {
    const reg = form?.register?.(label);
    return (
      <div data-testid="dynamic-form-field">
        <span>{label}</span>
        {reg ? <input aria-label={label} {...reg} /> : null}
      </div>
    );
  },
}));

// A tool with no schema properties (won't make isForm true).
const plainTool = (overrides = {}) => ({
  id: 't-plain',
  name: 'send_email',
  description: 'Send an email',
  defaultValue: false,
  schema: { properties: {} },
  ...overrides,
});

// A tool that contributes form fields (makes isForm true).
const formTool = (overrides = {}) => ({
  id: 't-form',
  name: 'fetch_records',
  description: 'Fetch records',
  defaultValue: true,
  schema: {
    properties: {
      api_key: { type: 'string', default: 'abc', 'x-preconfigured': true },
      enabled: { type: 'boolean' },
    },
    required: ['api_key'],
  },
  ...overrides,
});

const renderContent = (props = {}) =>
  render(
    <ToolCategoryModalContent
      activeTile={{
        category_name: 'communication_tools',
        display_name: 'Communication Tools',
        tools: [plainTool(), formTool()],
      }}
      existingConfiguration={undefined}
      categoryConfigurations={undefined}
      onFieldChange={vi.fn()}
      onClose={vi.fn()}
      {...props}
    />
  );

beforeEach(() => {
  toastError.mockClear();
});

describe('ToolCategoryModalContent', () => {
  it('renders the form shell with the "Selected tools" header and tools list', () => {
    renderContent();

    expect(screen.getByText('Selected tools')).toBeInTheDocument();
    // ToolsList renders a checkbox per tool.
    expect(screen.getAllByRole('checkbox').length).toBeGreaterThanOrEqual(2);
    // The wrapping form should carry the shared formId.
    const form = document.getElementById('tools-form');
    expect(form).toBeInTheDocument();
  });

  it('shows the form pane (isForm true) when a default-selected tool has schema properties', () => {
    renderContent();

    // formTool is defaultValue:true so it is in the initial activeFormSchema,
    // which makes isForm true and renders its preconfigured fields.
    const fields = screen.getAllByTestId('dynamic-form-field').map((n) => n.textContent);
    expect(fields).toContain('api_key');
    expect(fields).toContain('enabled');
  });

  it('does not render the form pane when no selected tool has schema properties', () => {
    render(
      <ToolCategoryModalContent
        activeTile={{
          category_name: 'misc',
          tools: [plainTool()],
        }}
        onFieldChange={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.queryByTestId('dynamic-form-field')).not.toBeInTheDocument();
  });

  it('adds a tool schema when its checkbox is checked, rendering its fields', () => {
    render(
      <ToolCategoryModalContent
        activeTile={{
          category_name: 'misc',
          // Only a tool that has properties but is NOT default-selected.
          tools: [
            formTool({ id: 't-add', name: 'do_thing', defaultValue: false }),
          ],
        }}
        onFieldChange={vi.fn()}
        onClose={vi.fn()}
      />
    );

    // Initially not selected -> no form pane.
    expect(screen.queryByTestId('dynamic-form-field')).not.toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    // Now the schema is active -> fields render.
    const fields = screen.getAllByTestId('dynamic-form-field').map((n) => n.textContent);
    expect(fields).toContain('api_key');
  });

  it('ignores a second add for a tool whose name is already in the active schema', () => {
    // Two tools share the same name but have distinct ids/checkboxes. Adding
    // the first puts the schema in place; adding the second (same name) hits
    // the "already present" guard and is ignored (no duplicate fields).
    render(
      <ToolCategoryModalContent
        activeTile={{
          category_name: 'dup',
          tools: [
            formTool({ id: 'dup-1', name: 'shared_tool', defaultValue: false }),
            formTool({ id: 'dup-2', name: 'shared_tool', defaultValue: false }),
          ],
        }}
        onFieldChange={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]); // add shared_tool
    fireEvent.click(checkboxes[1]); // attempt to add same-named tool -> ignored

    const fields = screen.getAllByTestId('dynamic-form-field').map((n) => n.textContent);
    // Each field label appears only once because the duplicate add was ignored.
    expect(fields.filter((f) => f === 'api_key')).toHaveLength(1);
    expect(fields.filter((f) => f === 'enabled')).toHaveLength(1);
  });

  it('does not duplicate a schema if handleActiveFormSchema is invoked for the same tool twice', () => {
    // A default-selected form tool is already in the schema. Clicking its
    // checkbox on then off then on exercises the "already present" guard.
    renderContent();

    const checkboxes = screen.getAllByRole('checkbox');
    // The second checkbox corresponds to formTool (defaultChecked true).
    const formCheckbox = checkboxes[1];

    // Uncheck (remove) then re-check (add) -> should re-add a single copy.
    fireEvent.click(formCheckbox); // remove
    expect(screen.queryByTestId('dynamic-form-field')).not.toBeInTheDocument();

    fireEvent.click(formCheckbox); // add back
    const fields = screen.getAllByTestId('dynamic-form-field').map((n) => n.textContent);
    // Each field label should appear exactly once (no duplicate schema entries).
    expect(fields.filter((f) => f === 'api_key')).toHaveLength(1);
  });

  it('removes a tool schema when its checkbox is unchecked', () => {
    renderContent();

    expect(screen.getAllByTestId('dynamic-form-field').length).toBeGreaterThan(0);

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]); // uncheck the form tool

    expect(screen.queryByTestId('dynamic-form-field')).not.toBeInTheDocument();
  });

  it('submits with selected tools, calling onFieldChange with built configuration and onClose', async () => {
    const onFieldChange = vi.fn();
    const onClose = vi.fn();

    renderContent({
      onFieldChange,
      onClose,
      categoryConfigurations: { existing_cat: { foo: 'bar' } },
    });

    fireEvent.submit(document.getElementById('tools-form'));

    await waitFor(() => expect(onFieldChange).toHaveBeenCalledTimes(1));
    const [field, nextConfig] = onFieldChange.mock.calls[0];
    expect(field).toBe('categoryConfigurations');
    // Preserves existing categories.
    expect(nextConfig).toHaveProperty('existing_cat');
    // Builds the active category entry using display_name.
    expect(nextConfig.communication_tools).toMatchObject({
      categoryLabel: 'Communication Tools',
      selectedToolIds: ['fetch_records'],
    });
    expect(nextConfig.communication_tools.configValues).toBeTypeOf('object');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('falls back to formatLabel for categoryLabel when display_name is missing', async () => {
    const onFieldChange = vi.fn();

    render(
      <ToolCategoryModalContent
        activeTile={{
          category_name: 'communication_tools',
          tools: [formTool()],
        }}
        onFieldChange={onFieldChange}
        onClose={vi.fn()}
      />
    );

    fireEvent.submit(document.getElementById('tools-form'));

    await waitFor(() => expect(onFieldChange).toHaveBeenCalledTimes(1));
    const nextConfig = onFieldChange.mock.calls[0][1];
    expect(nextConfig.communication_tools.categoryLabel).toBe('Communication Tools');
  });

  it('deletes the category entry on submit when no tools are selected', async () => {
    const onFieldChange = vi.fn();
    const onClose = vi.fn();

    render(
      <ToolCategoryModalContent
        activeTile={{
          category_name: 'communication_tools',
          // No default-selected tools -> activeFormSchema starts empty.
          tools: [plainTool({ defaultValue: false })],
        }}
        onFieldChange={onFieldChange}
        onClose={onClose}
        categoryConfigurations={{ communication_tools: { stale: true }, keep_me: { a: 1 } }}
      />
    );

    fireEvent.submit(document.getElementById('tools-form'));

    await waitFor(() => expect(onFieldChange).toHaveBeenCalledTimes(1));
    const nextConfig = onFieldChange.mock.calls[0][1];
    expect(nextConfig).not.toHaveProperty('communication_tools');
    expect(nextConfig).toHaveProperty('keep_me');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows an error toast when saving throws and does not call onClose', async () => {
    const onClose = vi.fn();
    const onFieldChange = vi.fn(() => {
      throw new Error('boom');
    });

    renderContent({ onFieldChange, onClose });

    fireEvent.submit(document.getElementById('tools-form'));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'An error occurred while saving the configuration. Please try again.'
      )
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('merges existingConfiguration.configValues into the form default values', async () => {
    const onFieldChange = vi.fn();

    renderContent({
      onFieldChange,
      existingConfiguration: { configValues: { api_key: 'preset-value' } },
    });

    fireEvent.submit(document.getElementById('tools-form'));

    await waitFor(() => expect(onFieldChange).toHaveBeenCalledTimes(1));
    const nextConfig = onFieldChange.mock.calls[0][1];
    expect(nextConfig.communication_tools.configValues).toMatchObject({
      api_key: 'preset-value',
    });
  });

  it('skips rendering schema groups that have no properties', () => {
    // formTool provides fields; plainTool (default selected) has empty
    // properties and must be skipped (returns null) in the form pane.
    render(
      <ToolCategoryModalContent
        activeTile={{
          category_name: 'mix',
          tools: [plainTool({ defaultValue: true }), formTool()],
        }}
        onFieldChange={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const fields = screen.getAllByTestId('dynamic-form-field').map((n) => n.textContent);
    // Only the form tool's fields appear.
    expect(fields).toEqual(expect.arrayContaining(['api_key', 'enabled']));
    expect(fields).toHaveLength(2);
  });
});
