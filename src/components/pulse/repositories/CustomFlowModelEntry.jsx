import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { FLOW_MODEL_MAX_LENGTH, normalizeCustomFlowModel } from './flowModelConstants';

export default function CustomFlowModelEntry({ seed = '', disabled, onSubmit }) {
  const [value, setValue] = useState(seed);

  useEffect(() => {
    setValue(seed);
  }, [seed]);

  const submit = (event) => {
    event.preventDefault();
    const { model, error } = normalizeCustomFlowModel(value);
    if (error) {
      toast.error(error);
      return;
    }
    onSubmit(model);
  };

  return (
    <form onSubmit={submit} className="border-t p-2" onKeyDown={(event) => event.stopPropagation()}>
      <div className="flex items-center gap-1.5">
        <Input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Custom model id"
          disabled={disabled}
          maxLength={FLOW_MODEL_MAX_LENGTH}
          className="h-7 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          disabled={disabled}
          className="h-7 px-2 text-xs"
        >
          Set
        </Button>
      </div>
    </form>
  );
}
