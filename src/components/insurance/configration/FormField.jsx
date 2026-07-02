import PropTypes from 'prop-types';

export function FormField({ label, required, children, hint }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-foreground">
        {label}

        {required && <span className="text-destructive ml-0.5">*</span>}
      </label>

      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

FormField.propTypes = {
  label: PropTypes.node,
  required: PropTypes.bool,
  children: PropTypes.node,
  hint: PropTypes.node,
};
