import PropTypes from 'prop-types';
import { useState } from 'react';
import { getSchemaForType, getSectionsForType } from '../../constants/documentTypeSchemas';

const metadataValuePropType = PropTypes.oneOfType([
  PropTypes.string,
  PropTypes.number,
  PropTypes.bool,
  PropTypes.arrayOf(PropTypes.string),
  PropTypes.object,
]);

const metadataPropType = PropTypes.objectOf(metadataValuePropType);

const fieldPropType = PropTypes.shape({
  key: PropTypes.string,
  label: PropTypes.string,
  section: PropTypes.string,
  type: PropTypes.string,
  readOnly: PropTypes.bool,
});

const getInputType = (fieldType) => {
  if (fieldType === 'number') return 'number';
  if (fieldType === 'email') return 'email';
  if (fieldType === 'date') return 'date';
  return 'text';
};

/**
 * ExtractedMetadataForm
 *
 * Schema-driven form for viewing and editing extracted document metadata.
 *
 * Props:
 *  - docType        {string}   - Document type (PO, MSA, SOW, …)
 *  - metadata       {object}   - Current saved metadata from server
 *  - edits          {object}   - Local unsaved edits (controlled by parent)
 *  - onChange       {fn(key, value)} - Called on any field change
 *  - onSave         {fn()}     - Called when user clicks "Save Changes"
 *  - saving         {boolean}  - True while save request is in-flight
 *  - readOnly       {boolean}  - If true, all fields are disabled
 */
export default function ExtractedMetadataForm({
  docType,
  metadata = {},
  edits = {},
  onChange,
  onSave,
  saving = false,
  readOnly = false,
}) {
  const sections = getSectionsForType(docType);
  const schema = getSchemaForType(docType);

  // Determine if any local edits exist (comparing against saved metadata).
  const hasEdits = Object.keys(edits).some((k) => edits[k] !== (metadata[k] ?? ''));

  function getValue(field) {
    return edits[field.key] !== undefined ? edits[field.key] : (metadata[field.key] ?? '');
  }

  function handleChange(field, value) {
    if (readOnly === false && field.readOnly !== true && Boolean(onChange)) {
      onChange(field.key, value);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {sections.map((section) => {
        const sectionFields = schema.filter((f) => f.section === section);
        if (sectionFields.length === 0) return null;
        return (
          <div key={section}>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-vscode-descriptionForeground mb-2">
              {section}
            </h4>
            <div className="grid grid-cols-1 gap-3">
              {sectionFields.map((field) => (
                <FieldInput
                  key={field.key}
                  field={field}
                  value={getValue(field)}
                  onChange={handleChange}
                  disabled={readOnly || field.readOnly || saving}
                />
              ))}
            </div>
          </div>
        );
      })}

      {!readOnly && (
        <div className="flex items-center gap-3 pt-2 border-t border-vscode-panel-border">
          <button
            type="button"
            onClick={onSave}
            disabled={saving || !hasEdits}
            className="px-4 py-1.5 text-sm rounded bg-vscode-button-background text-vscode-button-foreground
                       hover:bg-vscode-button-hoverBackground disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
          {hasEdits && !saving && (
            <span className="text-xs text-vscode-editorWarning-foreground">Unsaved changes</span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── FieldInput ──────────────────────────────────────────────────────────────

function FieldInput({ field, value, onChange, disabled }) {
  const baseClass =
    'w-full bg-vscode-input-background text-vscode-input-foreground border border-vscode-input-border ' +
    'rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-vscode-focusBorder ' +
    'disabled:opacity-60 disabled:cursor-default';

  if (field.type === 'textarea') {
    return (
      <div>
        <label className="block text-xs text-vscode-descriptionForeground mb-1">
          {field.label}
        </label>
        <textarea
          rows={3}
          value={value}
          onChange={(e) => onChange(field, e.target.value)}
          disabled={disabled}
          className={baseClass + ' resize-y'}
        />
      </div>
    );
  }

  if (field.type === 'tags') {
    return (
      <TagsInput
        label={field.label}
        value={value}
        onChange={(v) => onChange(field, v)}
        disabled={disabled}
      />
    );
  }

  return (
    <div>
      <label className="block text-xs text-vscode-descriptionForeground mb-1">{field.label}</label>
      <input
        type={getInputType(field.type)}
        value={value}
        onChange={(e) => onChange(field, e.target.value)}
        disabled={disabled}
        className={baseClass}
      />
    </div>
  );
}

// ─── TagsInput ───────────────────────────────────────────────────────────────

function TagsInput({ label, value, onChange, disabled }) {
  // value is stored as comma-separated string or array.
  const tags = Array.isArray(value)
    ? value
    : (value || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

  const [inputVal, setInputVal] = useState('');

  function addTag(raw) {
    const tag = raw.trim();
    if (tag && !tags.includes(tag)) {
      onChange([...tags, tag].join(', '));
    }
    setInputVal('');
  }

  function removeTag(index) {
    const next = tags.filter((_, i) => i !== index);
    onChange(next.join(', '));
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(inputVal);
    } else if (e.key === 'Backspace' && inputVal === '' && tags.length > 0) {
      removeTag(tags.length - 1);
    }
  }

  return (
    <div>
      <label className="block text-xs text-vscode-descriptionForeground mb-1">{label}</label>
      <div className="flex flex-wrap gap-1 min-h-[32px] w-full bg-vscode-input-background border border-vscode-input-border rounded px-2 py-1">
        {tags.map((tag, i) => (
          <span
            key={tag}
            className="flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-vscode-badge-background text-vscode-badge-foreground"
          >
            {tag}
            {!disabled && (
              <button
                onClick={() => removeTag(i)}
                className="ml-0.5 text-vscode-descriptionForeground hover:text-vscode-foreground"
                type="button"
              >
                ×
              </button>
            )}
          </span>
        ))}
        {!disabled && (
          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => inputVal.trim() && addTag(inputVal)}
            placeholder={tags.length === 0 ? 'Add tag, press Enter' : ''}
            className="flex-1 min-w-[80px] bg-transparent outline-none text-sm text-vscode-input-foreground"
          />
        )}
      </div>
    </div>
  );
}

ExtractedMetadataForm.propTypes = {
  docType: PropTypes.string,
  metadata: metadataPropType,
  edits: metadataPropType,
  onChange: PropTypes.func,
  onSave: PropTypes.func,
  saving: PropTypes.bool,
  readOnly: PropTypes.bool,
};

FieldInput.propTypes = {
  field: fieldPropType,
  value: metadataValuePropType,
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
};

TagsInput.propTypes = {
  label: PropTypes.string,
  value: metadataValuePropType,
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
};
