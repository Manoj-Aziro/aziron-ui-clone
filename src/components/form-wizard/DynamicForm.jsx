import { useCallback } from 'react';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import { Switch } from '../ui/switch';
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '../ui/form';
import { Controller } from 'react-hook-form';

export function DynamicForm({ label, valObj, isRequired, setFormVal, form }) {
  const { type, description, enum: enumArr } = valObj;
  // const { type, description, enum: enumArr, default: defaultValue } = valObj;

  console.log(form, 'arrrrrrrr');

  let Slot = testObj[type] || testObj.string;

  if (enumArr?.length > 0) {
    Slot = testObj?.enum;
  }

  return (
    <section>
      <Label>{label}</Label>

      <Controller
        name={label || 'justtest'}
        control={form?.control}
        key={label}
        render={({ field }) => {
          return (
            <Slot
              name={label}
              // onChange={field?.onChange}
              type={type}
              enumArr={enumArr}
              {...field}
              // defaultValue={defaultValue}
            />
          );
        }}
      />

      {description && <p>{description}</p>}
    </section>
  );
}

const testObj = {
  enum: SelComp,
  string: InputComp,
  boolean: SwitchComp,
};

function SelComp({ onChange, enumArr, ...props }) {
  return (
    <Select onValueChange={onChange} {...props}>
      <SelectTrigger>
        <SelectValue placeholder="Select provider" />
      </SelectTrigger>

      <SelectContent>
        <SelectGroup>
          {enumArr?.map((provider) => (
            <SelectItem key={provider} value={provider}>
              {provider}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function InputComp(props) {
  return <Input {...props} />;
}

function SwitchComp({ ...props }) {
  return <Switch {...props} />;
}
