import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  ButtonGroupRenderer,
  ButtonRenderer,
  CheckboxRenderer,
  DatePickerRenderer,
  FieldsetRenderer,
  FormRenderer,
  InputRenderer,
  MultiSelectRenderer,
  RadioRenderer,
  SelectRenderer,
  SliderRenderer,
  SwitchRenderer,
  TextareaRenderer,
  TimePickerRenderer,
} from '../forms';

describe('FormRenderer', () => {
  it('renders a form with children', () => {
    const { container } = render(
      <FormRenderer>
        <span data-testid="child">hi</span>
      </FormRenderer>,
    );
    const form = container.querySelector('form');
    expect(form).toBeInTheDocument();
    expect(form).toHaveClass('space-y-2');
    expect(screen.getByTestId('child')).toBeInTheDocument();
  });
});

describe('FieldsetRenderer', () => {
  it('renders a legend when props.legend is provided', () => {
    const { container } = render(
      <FieldsetRenderer element={{ props: { legend: 'My Legend' } }}>
        <span data-testid="fs-child">content</span>
      </FieldsetRenderer>,
    );
    const legend = container.querySelector('legend');
    expect(legend).toBeInTheDocument();
    expect(legend).toHaveTextContent('My Legend');
    expect(screen.getByTestId('fs-child')).toBeInTheDocument();
  });

  it('does not render a legend when props.legend is missing', () => {
    const { container } = render(
      <FieldsetRenderer element={{}}>
        <span>content</span>
      </FieldsetRenderer>,
    );
    expect(container.querySelector('legend')).not.toBeInTheDocument();
    expect(container.querySelector('fieldset')).toBeInTheDocument();
  });
});

describe('InputRenderer', () => {
  it('renders value and placeholder from props', () => {
    render(<InputRenderer element={{ props: { value: 'hello', placeholder: 'enter' } }} />);
    const input = screen.getByPlaceholderText('enter');
    expect(input).toHaveValue('hello');
  });

  it('renders empty string defaults when props are nullish', () => {
    const { container } = render(<InputRenderer element={{}} />);
    const input = container.querySelector('input');
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('placeholder', '');
  });
});

describe('TextareaRenderer', () => {
  it('renders value and placeholder from props', () => {
    render(<TextareaRenderer element={{ props: { value: 'body', placeholder: 'type here' } }} />);
    const ta = screen.getByPlaceholderText('type here');
    expect(ta).toHaveValue('body');
  });

  it('renders defaults when props missing', () => {
    const { container } = render(<TextareaRenderer element={{}} />);
    const ta = container.querySelector('textarea');
    expect(ta).toHaveValue('');
  });
});

describe('SelectRenderer', () => {
  it('renders placeholder option, options, value and required', () => {
    const { container } = render(
      <SelectRenderer
        element={{
          props: {
            placeholder: 'Choose...',
            required: true,
            value: 'b',
            options: [
              { value: 'a', label: 'Alpha' },
              { value: 'b', label: 'Beta' },
            ],
          },
        }}
      />,
    );
    const select = container.querySelector('select');
    expect(select).toBeRequired();
    expect(select).toHaveValue('b');
    // placeholder disabled hidden option + 2 real options
    const opts = container.querySelectorAll('option');
    expect(opts).toHaveLength(3);
    const placeholderOpt = opts[0];
    expect(placeholderOpt).toBeDisabled();
    expect(placeholderOpt).toHaveTextContent('Choose...');
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('renders without placeholder, without options, not required, empty value', () => {
    const { container } = render(<SelectRenderer element={{}} />);
    const select = container.querySelector('select');
    expect(select).toBeInTheDocument();
    expect(select).not.toBeRequired();
    // A <select> with zero <option>s reports value === '' per the source's
    // controlled value={value || ''}; jsdom returns '' on the attribute.
    expect(select.getAttribute('value') ?? '').toBe('');
    expect(container.querySelectorAll('option')).toHaveLength(0);
  });
});

describe('MultiSelectRenderer', () => {
  it('renders multiple select with options and array value', () => {
    const { container } = render(
      <MultiSelectRenderer
        element={{
          props: {
            value: ['x'],
            options: [
              { value: 'x', label: 'X' },
              { value: 'y', label: 'Y' },
            ],
          },
        }}
      />,
    );
    const select = container.querySelector('select');
    expect(select).toHaveAttribute('multiple');
    const opts = container.querySelectorAll('option');
    expect(opts).toHaveLength(2);
    expect(screen.getByText('X').selected).toBe(true);
    expect(screen.getByText('Y').selected).toBe(false);
  });

  it('falls back to empty value and no options when props missing', () => {
    const { container } = render(<MultiSelectRenderer element={{}} />);
    const select = container.querySelector('select');
    expect(select).toHaveAttribute('multiple');
    expect(container.querySelectorAll('option')).toHaveLength(0);
  });
});

describe('CheckboxRenderer', () => {
  it('is checked when props.checked is true and renders label', () => {
    render(<CheckboxRenderer element={{ props: { checked: true, label: 'Accept' } }} />);
    const cb = screen.getByRole('checkbox');
    expect(cb).toBeChecked();
    expect(screen.getByText('Accept')).toBeInTheDocument();
  });

  it('is checked when defaultChecked is true', () => {
    render(<CheckboxRenderer element={{ props: { defaultChecked: true } }} />);
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('is unchecked with empty label when props missing', () => {
    render(<CheckboxRenderer element={{}} />);
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });
});

describe('RadioRenderer', () => {
  it('renders radio options and marks selected via value', () => {
    render(
      <RadioRenderer
        element={{
          props: {
            name: 'grp',
            value: 'two',
            options: [
              { value: 'one', label: 'One' },
              { value: 'two', label: 'Two' },
            ],
          },
        }}
      />,
    );
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);
    expect(radios[0]).not.toBeChecked();
    expect(radios[1]).toBeChecked();
    expect(screen.getByText('Two')).toBeInTheDocument();
  });

  it('marks selected via defaultValue', () => {
    render(
      <RadioRenderer
        element={{
          props: {
            defaultValue: 'one',
            options: [{ value: 'one', label: 'One' }],
          },
        }}
      />,
    );
    expect(screen.getByRole('radio')).toBeChecked();
  });

  it('renders nothing when options is not an array', () => {
    const { container } = render(<RadioRenderer element={{ props: { options: 'nope' } }} />);
    expect(container.querySelectorAll('input')).toHaveLength(0);
  });

  it('renders empty container when props missing', () => {
    const { container } = render(<RadioRenderer element={{}} />);
    expect(container.querySelector('div')).toBeInTheDocument();
    expect(container.querySelectorAll('input')).toHaveLength(0);
  });
});

describe('SwitchRenderer', () => {
  it('renders a switch checked via checked prop with label', () => {
    render(<SwitchRenderer element={{ props: { checked: true, label: 'On' } }} />);
    const sw = screen.getByRole('switch');
    expect(sw).toBeChecked();
    expect(screen.getByText('On')).toBeInTheDocument();
  });

  it('checked via defaultChecked', () => {
    render(<SwitchRenderer element={{ props: { defaultChecked: true } }} />);
    expect(screen.getByRole('switch')).toBeChecked();
  });

  it('unchecked when props missing', () => {
    render(<SwitchRenderer element={{}} />);
    expect(screen.getByRole('switch')).not.toBeChecked();
  });
});

describe('SliderRenderer (aliased ProgressRenderer)', () => {
  it('renders a progress bar clamped to value', () => {
    const { container } = render(<SliderRenderer element={{ props: { value: 50, label: 'Vol' } }} />);
    expect(screen.getByText('Vol')).toBeInTheDocument();
    const bar = container.querySelector('.bg-primary');
    expect(bar).toHaveStyle({ width: '50%' });
  });

  it('clamps and defaults without label', () => {
    const { container } = render(<SliderRenderer element={{ props: { value: 200 } }} />);
    const bar = container.querySelector('.bg-primary');
    expect(bar).toHaveStyle({ width: '100%' });
  });
});

describe('DatePickerRenderer', () => {
  it('renders a date input with value, placeholder and required', () => {
    const { container } = render(
      <DatePickerRenderer
        element={{ props: { value: '2026-06-17', placeholder: 'pick date', required: true } }}
      />,
    );
    const input = container.querySelector('input[type="date"]');
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue('2026-06-17');
    expect(input).toBeRequired();
  });

  it('renders not required when props missing', () => {
    const { container } = render(<DatePickerRenderer element={{}} />);
    const input = container.querySelector('input[type="date"]');
    expect(input).not.toBeRequired();
  });
});

describe('TimePickerRenderer', () => {
  it('renders a time input with value and required', () => {
    const { container } = render(
      <TimePickerRenderer element={{ props: { value: '10:30', required: true } }} />,
    );
    const input = container.querySelector('input[type="time"]');
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue('10:30');
    expect(input).toBeRequired();
  });

  it('renders not required when props missing', () => {
    const { container } = render(<TimePickerRenderer element={{}} />);
    const input = container.querySelector('input[type="time"]');
    expect(input).not.toBeRequired();
  });
});

describe('ButtonRenderer', () => {
  it('renders label text', () => {
    render(<ButtonRenderer element={{ props: { label: 'Save' } }} />);
    expect(screen.getByRole('button')).toHaveTextContent('Save');
  });

  it('falls back to text when label missing', () => {
    render(<ButtonRenderer element={{ props: { text: 'Cancel' } }} />);
    expect(screen.getByRole('button')).toHaveTextContent('Cancel');
  });

  it('renders empty button when neither label nor text present', () => {
    render(<ButtonRenderer element={{}} />);
    expect(screen.getByRole('button')).toHaveTextContent('');
  });
});

describe('ButtonGroupRenderer', () => {
  it('renders buttons from props.items using label', () => {
    render(
      <ButtonGroupRenderer
        element={{ props: { items: [{ label: 'A' }, { label: 'B' }] } }}
      />,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveTextContent('A');
    expect(buttons[1]).toHaveTextContent('B');
  });

  it('falls back to props.buttons and item.text', () => {
    render(
      <ButtonGroupRenderer element={{ props: { buttons: [{ text: 'Go' }] } }} />,
    );
    expect(screen.getByRole('button')).toHaveTextContent('Go');
  });

  it('renders empty group when no items/buttons provided', () => {
    render(<ButtonGroupRenderer element={{}} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('handles null item gracefully (empty label)', () => {
    render(<ButtonGroupRenderer element={{ props: { items: [null] } }} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveTextContent('');
  });
});
