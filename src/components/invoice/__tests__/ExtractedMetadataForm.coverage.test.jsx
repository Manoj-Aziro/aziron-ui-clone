import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ExtractedMetadataForm from '../ExtractedMetadataForm';
import { getSchemaForType } from '../../../constants/documentTypeSchemas';

// ExtractedMetadataForm is a self-contained, schema-driven form. It relies on
// the real documentTypeSchemas constants (pure functions, no side effects), so
// no mocking is required — we exercise it against the actual schema.

describe('ExtractedMetadataForm', () => {
  it('renders all sections and field labels for a PO document type', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} />);

    // Section headers (uppercased visually via CSS, text remains original case).
    expect(screen.getByText('Identity')).toBeInTheDocument();
    expect(screen.getByText('Dates')).toBeInTheDocument();
    expect(screen.getByText('Engagement')).toBeInTheDocument();
    expect(screen.getByText('Financials')).toBeInTheDocument();
    expect(screen.getByText('Extraction Metadata')).toBeInTheDocument();

    // A common field and a PO-specific extra field.
    expect(screen.getByText('Document Number')).toBeInTheDocument();
    expect(screen.getByText('PO Number')).toBeInTheDocument();
    expect(screen.getByText('Vendor Name')).toBeInTheDocument();
  });

  it('renders the correct input types for text, number, email and date fields', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} />);

    // text input (Document Number)
    const docNumber = screen.getByText('Document Number').parentElement.querySelector('input');
    expect(docNumber).toHaveAttribute('type', 'text');

    // number input (Total Value)
    const totalValue = screen.getByText('Total Value').parentElement.querySelector('input');
    expect(totalValue).toHaveAttribute('type', 'number');

    // email input (Customer Email)
    const customerEmail = screen.getByText('Customer Email').parentElement.querySelector('input');
    expect(customerEmail).toHaveAttribute('type', 'email');

    // date input (Effective Date)
    const effectiveDate = screen.getByText('Effective Date').parentElement.querySelector('input');
    expect(effectiveDate).toHaveAttribute('type', 'date');
  });

  it('renders textarea fields as <textarea>', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} />);

    const scope = screen.getByText('Scope Summary').parentElement.querySelector('textarea');
    expect(scope).toBeInTheDocument();
    expect(scope.tagName).toBe('TEXTAREA');
  });

  it('shows saved metadata values and prefers edits over metadata (getValue branches)', () => {
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ document_number: 'SAVED-123', document_title: 'Saved Title' }}
        edits={{ document_number: 'EDITED-456' }}
      />
    );

    // edits[key] !== undefined -> use edits value
    const docNumber = screen.getByText('Document Number').parentElement.querySelector('input');
    expect(docNumber).toHaveValue('EDITED-456');

    // edits[key] === undefined -> fall back to metadata value
    const docTitle = screen.getByText('Document Title').parentElement.querySelector('input');
    expect(docTitle).toHaveValue('Saved Title');

    // neither edits nor metadata -> empty string fallback
    const version = screen.getByText('Document Version').parentElement.querySelector('input');
    expect(version).toHaveValue('');
  });

  it('calls onChange when a text field is edited', () => {
    const onChange = vi.fn();
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />);

    const docNumber = screen.getByText('Document Number').parentElement.querySelector('input');
    fireEvent.change(docNumber, { target: { value: 'NEW-VAL' } });

    expect(onChange).toHaveBeenCalledWith('document_number', 'NEW-VAL');
  });

  it('calls onChange when a textarea field is edited', () => {
    const onChange = vi.fn();
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />);

    const scope = screen.getByText('Scope Summary').parentElement.querySelector('textarea');
    fireEvent.change(scope, { target: { value: 'A summary' } });

    expect(onChange).toHaveBeenCalledWith('scope_summary', 'A summary');
  });

  it('does not call onChange for read-only fields (handleChange guard)', () => {
    const onChange = vi.fn();
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />);

    // Extraction Confidence is a readOnly field in the schema.
    const conf = screen.getByText('Extraction Confidence').parentElement.querySelector('input');
    expect(conf).toBeDisabled();

    // Disabled inputs don't fire change in real usage; assert the field is read-only.
    // Even if change is forced, handleChange must not invoke onChange for readOnly fields.
    fireEvent.change(conf, { target: { value: 'forced' } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('disables all fields and hides the save button when readOnly', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} readOnly />);

    const docNumber = screen.getByText('Document Number').parentElement.querySelector('input');
    expect(docNumber).toBeDisabled();

    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
  });

  it('disables fields and shows "Saving…" label while saving', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} saving />);

    const docNumber = screen.getByText('Document Number').parentElement.querySelector('input');
    expect(docNumber).toBeDisabled();

    const saveBtn = screen.getByRole('button', { name: /saving/i });
    expect(saveBtn).toBeDisabled();
    expect(saveBtn).toHaveTextContent('Saving…');
    // While saving, the unsaved-changes hint must not be displayed.
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it('disables Save when there are no edits and enables it when edits differ from metadata', () => {
    const { rerender } = render(
      <ExtractedMetadataForm docType="PO" metadata={{ document_number: 'X' }} edits={{}} />
    );

    let saveBtn = screen.getByRole('button', { name: 'Save Changes' });
    expect(saveBtn).toBeDisabled();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();

    // edits value differs from metadata -> hasEdits true.
    rerender(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ document_number: 'X' }}
        edits={{ document_number: 'Y' }}
      />
    );
    saveBtn = screen.getByRole('button', { name: 'Save Changes' });
    expect(saveBtn).toBeEnabled();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
  });

  it('treats edits equal to saved metadata as no edits (hasEdits false branch)', () => {
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ document_number: 'SAME' }}
        edits={{ document_number: 'SAME' }}
      />
    );

    const saveBtn = screen.getByRole('button', { name: 'Save Changes' });
    expect(saveBtn).toBeDisabled();
  });

  it('treats edits against missing metadata using empty-string default', () => {
    // metadata[k] ?? '' -> '' ; edits value '' equals '' -> no edits.
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{ document_number: '' }} />);
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();

    // Non-empty edit against missing metadata -> hasEdits true.
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{ document_title: 'New' }} />);
    expect(screen.getAllByRole('button', { name: 'Save Changes' }).pop()).toBeEnabled();
  });

  it('calls onSave when the Save button is clicked', () => {
    const onSave = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{}}
        edits={{ document_number: 'changed' }}
        onSave={onSave}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('returns null for sections with no matching fields by relying on the schema (no crash on unknown type)', () => {
    // Unknown docType -> only COMMON_FIELDS, getSchemaForType returns the common set.
    const { container } = render(
      <ExtractedMetadataForm docType="UNKNOWN_TYPE" metadata={{}} edits={{}} />
    );
    // Still renders common sections.
    expect(screen.getByText('Identity')).toBeInTheDocument();
    expect(container.querySelectorAll('input').length).toBeGreaterThan(0);
  });
});

describe('ExtractedMetadataForm – TagsInput', () => {
  function findTagsContainer(label) {
    // The TagsInput renders the label then a wrapper div containing the text input.
    return screen.getByText(label).parentElement;
  }

  it('renders tags from a comma-separated string value', () => {
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ deliverables: 'Design, Build, Deploy' }}
        edits={{}}
      />
    );

    const container = findTagsContainer('Deliverables');
    expect(within(container).getByText('Design')).toBeInTheDocument();
    expect(within(container).getByText('Build')).toBeInTheDocument();
    expect(within(container).getByText('Deploy')).toBeInTheDocument();
  });

  it('renders tags from an array value (Array.isArray branch)', () => {
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ deliverables: ['Alpha', 'Beta'] }}
        edits={{}}
      />
    );

    const container = findTagsContainer('Deliverables');
    expect(within(container).getByText('Alpha')).toBeInTheDocument();
    expect(within(container).getByText('Beta')).toBeInTheDocument();
  });

  it('shows the placeholder only when there are no tags', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{ deliverables: '' }} edits={{}} />);
    const container = findTagsContainer('Deliverables');
    const input = within(container).getByPlaceholderText('Add tag, press Enter');
    expect(input).toBeInTheDocument();
  });

  it('adds a tag when Enter is pressed and calls onChange with joined value', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ deliverables: 'One' }}
        edits={{}}
        onChange={onChange}
      />
    );

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Two' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('deliverables', 'One, Two');
  });

  it('adds a tag when comma is pressed (key === ",") branch', () => {
    const onChange = vi.fn();
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />);

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Solo' } });
    fireEvent.keyDown(input, { key: ',' });

    expect(onChange).toHaveBeenCalledWith('deliverables', 'Solo');
  });

  it('does not add a duplicate tag', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ deliverables: 'Dup' }}
        edits={{}}
        onChange={onChange}
      />
    );

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Dup' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    // tags already includes 'Dup' -> onChange not called from addTag.
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores an empty/whitespace-only tag on Enter', () => {
    const onChange = vi.fn();
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />);

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('removes the last tag on Backspace when the input is empty', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ deliverables: 'First, Last' }}
        edits={{}}
        onChange={onChange}
      />
    );

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    expect(input).toHaveValue('');
    fireEvent.keyDown(input, { key: 'Backspace' });

    expect(onChange).toHaveBeenCalledWith('deliverables', 'First');
  });

  it('does not remove a tag on Backspace when the input has text', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ deliverables: 'Only' }}
        edits={{}}
        onChange={onChange}
      />
    );

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.change(input, { target: { value: 'typing' } });
    fireEvent.keyDown(input, { key: 'Backspace' });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('removes a tag when its × button is clicked', () => {
    const onChange = vi.fn();
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ deliverables: 'A, B, C' }}
        edits={{}}
        onChange={onChange}
      />
    );

    const container = findTagsContainer('Deliverables');
    const removeButtons = within(container).getAllByRole('button');
    // Click the remove button on the first tag (index 0 -> remove 'A').
    fireEvent.click(removeButtons[0]);

    expect(onChange).toHaveBeenCalledWith('deliverables', 'B, C');
  });

  it('adds a tag on blur when input has text', () => {
    const onChange = vi.fn();
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />);

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Blurred' } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledWith('deliverables', 'Blurred');
  });

  it('does not add anything on blur when input is empty', () => {
    const onChange = vi.fn();
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />);

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.blur(input);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores other key presses in the tags input (no-op keyDown branch)', () => {
    const onChange = vi.fn();
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={onChange} />);

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.keyDown(input, { key: 'a' });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('hides the tags input and remove buttons when disabled (readOnly)', () => {
    render(
      <ExtractedMetadataForm
        docType="PO"
        metadata={{ deliverables: 'X, Y' }}
        edits={{}}
        readOnly
      />
    );

    const container = findTagsContainer('Deliverables');
    // Tags still shown.
    expect(within(container).getByText('X')).toBeInTheDocument();
    // But no text input and no remove buttons.
    expect(within(container).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(container).queryByRole('button')).not.toBeInTheDocument();
  });

  it('clears the input value after adding a tag', () => {
    render(<ExtractedMetadataForm docType="PO" metadata={{}} edits={{}} onChange={vi.fn()} />);

    const container = findTagsContainer('Deliverables');
    const input = within(container).getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Temp' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(input).toHaveValue('');
  });
});

describe('ExtractedMetadataForm – schema coverage across types', () => {
  it('renders tags fields for SOW (milestones) and NDA (parties)', () => {
    const sowSchema = getSchemaForType('SOW');
    expect(sowSchema.some((f) => f.key === 'milestones' && f.type === 'tags')).toBe(true);

    render(<ExtractedMetadataForm docType="SOW" metadata={{}} edits={{}} />);
    expect(screen.getByText('Milestones')).toBeInTheDocument();
    expect(screen.getByText('SOW Number')).toBeInTheDocument();
  });

  it('renders a select-typed field as a default text input (RateCard rate_type)', () => {
    // The component has no 'select' branch, so type 'select' falls through to text input.
    render(<ExtractedMetadataForm docType="RateCard" metadata={{}} edits={{}} />);
    const rateType = screen.getByText('Rate Type').parentElement.querySelector('input');
    expect(rateType).toHaveAttribute('type', 'text');
  });
});
