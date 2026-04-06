/**
 * DataFormWidget — shadcn Form with react-hook-form.
 *
 * Props (from node.config):
 *   fields          — array of {name, label, type: "text"|"number"|"email"|"select", options?, required?}
 *   submitEndpoint  — relative endpoint path (appended to /api/v1/pulse/apps/{appId}/data/{endpoint})
 *   successMessage  — shown on successful POST (default "Submitted successfully")
 *   appId           — app UUID (from AppNode)
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

export default function DataFormWidget({ node, appId }) {
  const cfg = node?.config ?? node?.props ?? {};
  const {
    fields = [],
    submitEndpoint,
    successMessage = 'Submitted successfully',
  } = cfg;

  const { register, handleSubmit, formState: { errors, isSubmitting }, reset, setValue } = useForm();
  const [status, setStatus] = useState(null); // null | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  const onSubmit = async (data) => {
    if (!submitEndpoint || !appId) return;
    setStatus(null);
    try {
      const url = API_ENDPOINTS.PULSE_APPS.DATA(appId, submitEndpoint);
      await apiClient.post(url, data);
      setStatus('success');
      reset();
    } catch (err) {
      setStatus('error');
      setErrorMsg(err?.response?.data?.error ?? err?.message ?? 'Submission failed');
    }
  };

  return (
    <Card className="w-full">
      <CardContent className="pt-5">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {fields.map((field) => (
            <div key={field.name} className="space-y-1.5">
              <Label htmlFor={field.name}>
                {field.label}
                {field.required && <span className="text-destructive ml-0.5">*</span>}
              </Label>

              {field.type === 'select' ? (
                <Select
                  onValueChange={(val) => setValue(field.name, val)}
                  defaultValue=""
                >
                  <SelectTrigger id={field.name}>
                    <SelectValue placeholder={`Select ${field.label}`} />
                  </SelectTrigger>
                  <SelectContent>
                    {(field.options ?? []).map((opt) => (
                      <SelectItem key={opt.value ?? opt} value={String(opt.value ?? opt)}>
                        {opt.label ?? opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id={field.name}
                  type={field.type ?? 'text'}
                  placeholder={field.placeholder ?? ''}
                  {...register(field.name, { required: field.required })}
                  className={errors[field.name] ? 'border-destructive' : ''}
                />
              )}

              {errors[field.name] && (
                <p className="text-xs text-destructive">{field.label} is required</p>
              )}
            </div>
          ))}

          {status === 'success' && (
            <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMessage}
            </div>
          )}

          {status === 'error' && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {errorMsg}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting…' : 'Submit'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
