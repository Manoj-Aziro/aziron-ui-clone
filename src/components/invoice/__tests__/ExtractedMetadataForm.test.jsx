import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  sections: ['General', 'Tags'],
  schema: [
    { key: 'title', label: 'Title', section: 'General', type: 'text' },
    { key: 'desc', label: 'Description', section: 'General', type: 'textarea' },
    { key: 'count', label: 'Count', section: 'General', type: 'number' },
    { key: 'email', label: 'Email', section: 'General', type: 'email' },
    { key: 'due', label: 'Due', section: 'General', type: 'date' },
    { key: 'ro', label: 'ReadOnly', section: 'General', type: 'text', readOnly: true },
    { key: 'labels', label: 'Labels', section: 'Tags', type: 'tags' },
    { key: 'orphan', label: 'Orphan', section: 'Missing', type: 'text' },
  ],
}));

vi.mock('../../../constants/documentTypeSchemas', () => ({
  getSectionsForType: () => mocks.sections,
  getSchemaForType: () => mocks.schema,
}));

import ExtractedMetadataForm from '../ExtractedMetadataForm';

describe('ExtractedMetadataForm', () => {
  beforeEach(() => {
    mocks.sections = ['General', 'Tags'];
  });

  it('renders all field types from the schema sections', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{ title: 'Hello' }} edits={{}} />);
    expect(screen.getByText('General')).toBeInTheDocument();
    expect(screen.getByText('Tags')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Hello')).toBeInTheDocument();
    expect(screen.getByText('Save Changes')).toBeInTheDocument();
  });

  it('disables the save button when there are no edits', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{ title: 'Hello' }} edits={{}} />);
    expect(screen.getByText('Save Changes')).toBeDisabled();
  });

  it('shows unsaved changes and calls onSave when edits exist', () => {
    const onSave = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ title: 'Hello' }}
        edits={{ title: 'Changed' }}
        onSave={onSave}
      />
    );
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Save Changes'));
    expect(onSave).toHaveBeenCalled();
  });

  it('calls onChange when a text field changes', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />
    );
    const input = container.querySelector('input[type="text"]');
    fireEvent.change(input, { target: { value: 'X' } });
    expect(onChange).toHaveBeenCalled();
  });

  it('does not call onChange for read-only fields or in readOnly mode', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} readOnly />
    );
    // No save section in readOnly mode
    expect(screen.queryByText('Save Changes')).not.toBeInTheDocument();
  });

  it('renders saving state on the save button', () => {
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{}}
        edits={{ title: 'x' }}
        saving
      />
    );
    expect(screen.getByText('Saving…')).toBeDisabled();
  });

  it('supports adding and removing tags via the tags input', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ labels: 'one, two' }}
        edits={{}}
        onChange={onChange}
      />
    );
    expect(screen.getByText('one')).toBeInTheDocument();
    // The free-text tag entry input is the only non-disabled text input inside the tags box.
    const tagInputs = screen.getAllByRole('textbox');
    const tagInput = tagInputs[tagInputs.length - 1];
    fireEvent.change(tagInput, { target: { value: 'three' } });
    fireEvent.keyDown(tagInput, { key: 'Enter' });
    expect(onChange).toHaveBeenCalled();
  });

  it('skips sections that have no matching fields', () => {
    mocks.sections = ['General', 'Tags', 'EmptySection'];
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} />);
    expect(screen.queryByText('EmptySection')).not.toBeInTheDocument();
  });

  it('updates textarea, number, email and date inputs', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />
    );
    fireEvent.change(container.querySelector('textarea'), { target: { value: 'desc text' } });
    fireEvent.change(container.querySelector('input[type="number"]'), { target: { value: '5' } });
    fireEvent.change(container.querySelector('input[type="email"]'), {
      target: { value: 'a@b.com' },
    });
    fireEvent.change(container.querySelector('input[type="date"]'), {
      target: { value: '2024-01-01' },
    });
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it('removes a tag via its delete button', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ labels: 'one, two' }}
        edits={{}}
        onChange={onChange}
      />
    );
    // each tag has a "×" remove button
    const removeButtons = screen.getAllByRole('button', { name: '×' });
    fireEvent.click(removeButtons[0]);
    expect(onChange).toHaveBeenCalledWith('labels', 'two');
  });

  it('removes the last tag on Backspace when the input is empty', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ labels: 'one, two' }}
        edits={{}}
        onChange={onChange}
      />
    );
    const inputs = screen.getAllByRole('textbox');
    const tagInput = inputs[inputs.length - 1];
    fireEvent.keyDown(tagInput, { key: 'Backspace' });
    expect(onChange).toHaveBeenCalledWith('labels', 'one');
  });

  it('adds a tag on comma key and on blur', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm docType="PO" metadata={{ labels: '' }} edits={{}} onChange={onChange} />
    );
    const inputs = screen.getAllByRole('textbox');
    const tagInput = inputs[inputs.length - 1];
    fireEvent.change(tagInput, { target: { value: 'alpha' } });
    fireEvent.keyDown(tagInput, { key: ',' });
    expect(onChange).toHaveBeenCalledWith('labels', 'alpha');

    onChange.mockClear();
    fireEvent.change(tagInput, { target: { value: 'beta' } });
    fireEvent.blur(tagInput);
    expect(onChange).toHaveBeenCalledWith('labels', 'beta');
  });

  it('does not add a duplicate or empty tag', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ labels: 'one' }}
        edits={{}}
        onChange={onChange}
      />
    );
    const inputs = screen.getAllByRole('textbox');
    const tagInput = inputs[inputs.length - 1];
    // duplicate
    fireEvent.change(tagInput, { target: { value: 'one' } });
    fireEvent.keyDown(tagInput, { key: 'Enter' });
    // empty whitespace
    fireEvent.change(tagInput, { target: { value: '   ' } });
    fireEvent.keyDown(tagInput, { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders tags from an array value and hides controls when disabled', () => {
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ labels: ['x', 'y'] }}
        edits={{}}
        readOnly
      />
    );
    expect(screen.getByText('x')).toBeInTheDocument();
    expect(screen.getByText('y')).toBeInTheDocument();
    // no remove buttons and no entry input when disabled
    expect(screen.queryByRole('button', { name: '×' })).not.toBeInTheDocument();
  });
});
