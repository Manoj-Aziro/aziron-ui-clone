export function StepFieldHint({ message, showValidation, fallback }) {
  if (showValidation && message) {
    return <p className="text-sm text-destructive">{message}</p>;
  }
  return <p className="text-xs text-muted-foreground">{fallback}</p>;
}
