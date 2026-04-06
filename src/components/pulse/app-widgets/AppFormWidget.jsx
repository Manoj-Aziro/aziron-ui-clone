/**
 * AppFormWidget — renders a simple input form from node.props.fields.
 * On submit dispatches values to a backend API route via POST.
 * Fields shape: [{ name, label, type, required, placeholder }]
 */
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fetchDataRoute } from '@/services/pulseAppApiService';

const AppFormWidget = ({ node, appId }) => {
  const props = node?.props ?? {};
  const title = props.title ?? node?.label ?? 'Form';
  const fields = props.fields ?? [];
  const sourceId = props.source_id ?? node?.data_source_id ?? null;

  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.default ?? '']))
  );
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleChange = (name, value) => setValues((v) => ({ ...v, [name]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!appId || !sourceId) return;
    setSubmitting(true);
    setResult(null);
    setError(null);
    try {
      const data = await fetchDataRoute(appId, sourceId, values);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.error ?? err.message ?? 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className={`h-full ${node?.tailwind_css ?? ''}`}>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3">
          {fields.map((f) => (
            <div key={f.name} className="space-y-1">
              <Label htmlFor={f.name} className="text-xs">
                {f.label ?? f.name}
              </Label>
              <Input
                id={f.name}
                type={f.type ?? 'text'}
                placeholder={f.placeholder ?? ''}
                required={f.required ?? false}
                value={values[f.name] ?? ''}
                onChange={(e) => handleChange(f.name, e.target.value)}
                className="h-8 text-sm"
              />
            </div>
          ))}
          <Button type="submit" size="sm" disabled={submitting} className="w-full">
            {submitting ? 'Submitting…' : props.submit_label ?? 'Submit'}
          </Button>
          {error && <p className="text-xs text-destructive">{error}</p>}
          {result && (
            <pre className="mt-2 max-h-32 overflow-auto rounded bg-muted p-2 text-xs">
              {JSON.stringify(result, null, 2)}
            </pre>
          )}
        </form>
      </CardContent>
    </Card>
  );
};

export default AppFormWidget;
