import { createRef } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../select';

function renderSelect(props = {}) {
  return render(
    <Select {...props}>
      <SelectTrigger showChevron isError={props.isError}>
        <SelectValue placeholder="Pick one" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Group</SelectLabel>
          <SelectItem value="a">Alpha</SelectItem>
          <SelectItem value="b" disabled>
            Beta
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

describe('Select', () => {
  it('renders the trigger with placeholder when no value', () => {
    renderSelect();
    expect(screen.getByText('Pick one')).toBeInTheDocument();
  });

  it('renders error styling', () => {
    renderSelect({ isError: true });
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('opens content on trigger click and selects an item (uncontrolled)', () => {
    const onValueChange = vi.fn();
    render(
      <Select defaultValue="" onValueChange={onValueChange}>
        <SelectTrigger>
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Alpha</SelectItem>
        </SelectContent>
      </Select>
    );
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByText('Alpha'));
    expect(onValueChange).toHaveBeenCalledWith('a');
  });

  it('renders selected value via controlled value', () => {
    render(
      <Select value="b" onValueChange={vi.fn()}>
        <SelectTrigger>
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Alpha</SelectItem>
          <SelectItem value="b">Beta</SelectItem>
        </SelectContent>
      </Select>
    );
    // SelectValue resolves ctx.value -> 'b'
    expect(screen.getByText('b')).toBeInTheDocument();
  });

  it('renders SelectValue with explicit children', () => {
    render(
      <Select>
        <SelectTrigger>
          <SelectValue>Custom</SelectValue>
        </SelectTrigger>
      </Select>
    );
    expect(screen.getByText('Custom')).toBeInTheDocument();
  });

  it('renders disabled select trigger', () => {
    render(
      <Select disabled>
        <SelectTrigger>
          <SelectValue placeholder="x" />
        </SelectTrigger>
      </Select>
    );
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('forwards the trigger ref', () => {
    const ref = createRef();
    render(
      <Select>
        <SelectTrigger ref={ref}>
          <SelectValue placeholder="x" />
        </SelectTrigger>
      </Select>
    );
    expect(ref.current).toBeTruthy();
  });

  it('forwards a callback ref to the trigger', () => {
    const cbRef = vi.fn();
    render(
      <Select>
        <SelectTrigger ref={cbRef}>
          <SelectValue placeholder="x" />
        </SelectTrigger>
      </Select>
    );
    expect(cbRef).toHaveBeenCalled();
  });

  it('renders the chevron when showChevron is set', () => {
    render(
      <Select>
        <SelectTrigger showChevron>
          <SelectValue placeholder="x" />
        </SelectTrigger>
      </Select>
    );
    // chevron is an svg sibling of the placeholder span
    expect(screen.getByRole('button').querySelector('svg')).toBeTruthy();
  });

  it('highlights the selected item and ignores clicks on disabled items when open', () => {
    const onValueChange = vi.fn();
    render(
      <Select value="a" onValueChange={onValueChange}>
        <SelectTrigger>
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Group</SelectLabel>
            <SelectItem value="a">Alpha</SelectItem>
            <SelectItem value="b" disabled>
              Beta
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    );
    // open the content
    fireEvent.click(screen.getByRole('button', { name: /Pick|a/ }));

    // selected item (value 'a') gets the accent styling branch
    const alpha = screen.getByText('Alpha').closest('button');
    expect(alpha.className).toMatch(/bg-accent/);

    // disabled item is rendered disabled and does not trigger setValue on click
    const beta = screen.getByText('Beta').closest('button');
    expect(beta).toBeDisabled();
    fireEvent.click(beta);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('handles wheel events inside the open content without throwing', () => {
    render(
      <Select defaultValue="a">
        <SelectTrigger>
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Alpha</SelectItem>
        </SelectContent>
      </Select>
    );
    fireEvent.click(screen.getByRole('button'));
    // The scroll container is the inner div wrapping the items.
    const item = screen.getByText('Alpha');
    const content = item.closest('div');
    expect(() => fireEvent.wheel(content, { deltaY: 40 })).not.toThrow();
  });

  it('allows content and item styles to override the compact defaults', () => {
    render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent className="w-56" data-testid="styled-select-content">
          <SelectItem
            value="a"
            className="px-5"
            contentClassName="overflow-visible whitespace-normal"
          >
            A long option that can wrap
          </SelectItem>
        </SelectContent>
      </Select>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Pick' }));
    const item = screen.getByRole('button', { name: 'A long option that can wrap' });
    expect(screen.getByTestId('styled-select-content')).toHaveClass('w-56');
    expect(item).toHaveClass('px-5');
    expect(item.firstChild).toHaveClass('overflow-visible', 'whitespace-normal');
  });

  it('tracks a replacement trigger node even when the measured width is unchanged', async () => {
    const offsetWidthDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'offsetWidth'
    );
    const OriginalResizeObserver = global.ResizeObserver;
    const OriginalWindowResizeObserver = window.ResizeObserver;
    const observedElements = new Map();

    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        return Number(this.dataset.width ?? 0);
      },
    });
    class ControllableResizeObserver {
      constructor(callback) {
        this.callback = callback;
        this.elements = new Set();
      }
      observe(element) {
        this.elements.add(element);
        observedElements.set(element, this.callback);
      }
      disconnect() {
        this.elements.forEach((element) => observedElements.delete(element));
        this.elements.clear();
      }
    }
    global.ResizeObserver = ControllableResizeObserver;
    window.ResizeObserver = ControllableResizeObserver;

    function SwappableSelect({ triggerKey, width }) {
      return (
        <Select>
          <SelectTrigger key={triggerKey} data-testid="select-trigger" data-width={width}>
            <SelectValue placeholder={`Pick ${triggerKey}`} />
          </SelectTrigger>
          <SelectContent data-testid="select-content">
            <SelectItem value="a">Alpha</SelectItem>
          </SelectContent>
        </Select>
      );
    }

    try {
      const { rerender } = render(<SwappableSelect triggerKey="first" width="144" />);

      await waitFor(() =>
        expect(screen.getByTestId('select-content').style.getPropertyValue('--trigger-width')).toBe(
          '144px'
        )
      );

      rerender(<SwappableSelect triggerKey="second" width="144" />);
      const replacementTrigger = screen.getByTestId('select-trigger');
      replacementTrigger.dataset.width = '192';
      observedElements.get(replacementTrigger)?.([]);

      await waitFor(() =>
        expect(screen.getByTestId('select-content').style.getPropertyValue('--trigger-width')).toBe(
          '192px'
        )
      );
    } finally {
      if (offsetWidthDescriptor) {
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidthDescriptor);
      } else {
        delete HTMLElement.prototype.offsetWidth;
      }
      global.ResizeObserver = OriginalResizeObserver;
      window.ResizeObserver = OriginalWindowResizeObserver;
    }
  });

  it('renders standalone SelectGroup and SelectLabel', () => {
    render(
      <SelectGroup>
        <SelectLabel>Standalone Label</SelectLabel>
      </SelectGroup>
    );
    expect(screen.getByText('Standalone Label')).toBeInTheDocument();
  });
});
