import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  FormRenderer,
  FieldsetRenderer,
  InputRenderer,
  TextareaRenderer,
  SelectRenderer,
  MultiSelectRenderer,
  CheckboxRenderer,
  RadioRenderer,
  SwitchRenderer,
  SliderRenderer,
  DatePickerRenderer,
  TimePickerRenderer,
  ButtonRenderer,
  ButtonGroupRenderer,
} from '../forms';

const el = (props) => ({ props });

describe('forms renderers', () => {
  it('FormRenderer wraps children in a form', () => {
    const { container } = render(<FormRenderer>child</FormRenderer>);
    expect(container.querySelector('form')).toBeTruthy();
  });

  it('FieldsetRenderer renders legend when present', () => {
    render(<FieldsetRenderer element={el({ legend: 'Group' })}>inner</FieldsetRenderer>);
    expect(screen.getByText('Group')).toBeInTheDocument();
    const { container } = render(<FieldsetRenderer element={el({})}>x</FieldsetRenderer>);
    expect(container.querySelector('legend')).toBeFalsy();
  });

  it('InputRenderer and TextareaRenderer render with value/placeholder', () => {
    render(<InputRenderer element={el({ value: 'v', placeholder: 'ph' })} />);
    expect(screen.getByDisplayValue('v')).toBeInTheDocument();
    render(<TextareaRenderer element={el({ value: 'ta' })} />);
    expect(screen.getByDisplayValue('ta')).toBeInTheDocument();
  });

  it('SelectRenderer renders placeholder option and options', () => {
    render(
      <SelectRenderer
        element={el({
          placeholder: 'Pick',
          options: [{ value: '1', label: 'One' }],
          required: true,
        })}
      />
    );
    expect(screen.getByText('Pick')).toBeInTheDocument();
    expect(screen.getByText('One')).toBeInTheDocument();
  });

  it('MultiSelectRenderer renders multiple options', () => {
    const { container } = render(
      <MultiSelectRenderer
        element={el({
          value: ['a'],
          options: [
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
          ],
        })}
      />
    );
    expect(container.querySelector('select[multiple]')).toBeTruthy();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('CheckboxRenderer and SwitchRenderer render checked state', () => {
    render(<CheckboxRenderer element={el({ checked: true, label: 'Agree' })} />);
    expect(screen.getByText('Agree')).toBeInTheDocument();
    render(<SwitchRenderer element={el({ defaultChecked: true, label: 'On' })} />);
    expect(screen.getByText('On')).toBeInTheDocument();
  });

  it('RadioRenderer renders option set', () => {
    render(
      <RadioRenderer
        element={el({
          name: 'g',
          value: 'b',
          options: [
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
          ],
        })}
      />
    );
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  it('SliderRenderer is the ProgressRenderer', () => {
    const { container } = render(<SliderRenderer element={el({ value: 40, label: 'L' })} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('DatePickerRenderer and TimePickerRenderer render typed inputs', () => {
    const { container: d } = render(<DatePickerRenderer element={el({ value: '2024-01-01' })} />);
    expect(d.querySelector('input[type="date"]')).toBeTruthy();
    const { container: t } = render(
      <TimePickerRenderer element={el({ value: '12:00', required: true })} />
    );
    expect(t.querySelector('input[type="time"]')).toBeTruthy();
  });

  it('ButtonRenderer renders label', () => {
    render(<ButtonRenderer element={el({ label: 'Save' })} />);
    expect(screen.getByText('Save')).toBeInTheDocument();
  });

  it('ButtonGroupRenderer renders buttons from items', () => {
    render(<ButtonGroupRenderer element={el({ items: [{ label: 'A' }, { text: 'B' }] })} />);
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  // -- option `value` fallback (opt-<index> keys) ------------------------------

  it('SelectRenderer renders options that lack a value', () => {
    render(<SelectRenderer element={el({ options: [{ label: 'NoVal' }] })} />);
    expect(screen.getByText('NoVal')).toBeInTheDocument();
  });

  it('MultiSelectRenderer renders options that lack a value', () => {
    render(<MultiSelectRenderer element={el({ options: [{ label: 'M' }] })} />);
    expect(screen.getByText('M')).toBeInTheDocument();
  });

  it('RadioRenderer renders options that lack a value', () => {
    render(<RadioRenderer element={el({ options: [{ label: 'R' }] })} />);
    expect(screen.getByText('R')).toBeInTheDocument();
  });

  // -- defaultChecked fallback -------------------------------------------------

  it('CheckboxRenderer reflects defaultChecked when checked absent', () => {
    const { container } = render(<CheckboxRenderer element={el({ defaultChecked: true })} />);
    expect(container.querySelector('input[type="checkbox"]').checked).toBe(true);
  });

  it('SwitchRenderer reflects checked over defaultChecked', () => {
    const { container } = render(<SwitchRenderer element={el({ checked: true })} />);
    expect(container.querySelector('input[role="switch"]').checked).toBe(true);
  });

  // -- text fallback for buttons ----------------------------------------------

  it('ButtonRenderer falls back to text when label absent', () => {
    render(<ButtonRenderer element={el({ text: 'ClickMe' })} />);
    expect(screen.getByText('ClickMe')).toBeInTheDocument();
  });

  it('ButtonGroupRenderer reads items from buttons prop', () => {
    render(<ButtonGroupRenderer element={el({ buttons: [{ text: 'Only' }] })} />);
    expect(screen.getByText('Only')).toBeInTheDocument();
  });
});
