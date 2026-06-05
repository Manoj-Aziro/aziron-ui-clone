import { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Cpu } from 'lucide-react';

import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectLabel,
  SelectItem,
} from '@/components/ui/select';
import { CANVAS_MODELS } from '@/constants/canvas-constants';
import { setModel, fetchModels } from '@/redux/slices/canvasSlice';

// Grouped model picker (Anthropic / OpenAI / …). The catalog is fetched from the backend
// (so adding a model is a backend config change); the built-in constants are a fallback for
// the first paint before the fetch lands. The UI sends the chosen `key`; the backend maps it
// to a concrete provider+model.
export default function ModelSelector({ className = '' }) {
  const dispatch = useDispatch();
  const model = useSelector((s) => s.canvas.model);
  const models = useSelector((s) => s.canvas.models);

  useEffect(() => {
    dispatch(fetchModels());
  }, [dispatch]);

  const list = useMemo(
    () => (models.length ? models : CANVAS_MODELS.map((m) => ({ ...m, group: 'Anthropic' }))),
    [models]
  );

  const groups = useMemo(() => {
    const order = [];
    const byGroup = {};
    for (const m of list) {
      const g = m.group || 'Models';
      if (!byGroup[g]) {
        byGroup[g] = [];
        order.push(g);
      }
      byGroup[g].push(m);
    }
    return order.map((g) => ({ group: g, items: byGroup[g] }));
  }, [list]);

  const selectedLabel = list.find((m) => m.key === model)?.label;

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`} title="Generation model">
      <Cpu className="h-3.5 w-3.5 text-muted-foreground" />
      <Select value={model} onValueChange={(v) => dispatch(setModel(v))}>
        <SelectTrigger className="h-7 w-[148px] px-2 text-xs" showChevron>
          <SelectValue placeholder="Model">{selectedLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {groups.map(({ group, items }) => (
            <SelectGroup key={group}>
              <SelectLabel>{group}</SelectLabel>
              {items.map((m) => (
                <SelectItem key={m.key} value={m.key}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
