import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '../sheet';

describe('Sheet', () => {
  it.each(['top', 'bottom', 'left', 'right'])('renders open sheet with side=%s', (side) => {
    render(
      <Sheet open>
        <SheetTrigger>Open</SheetTrigger>
        <SheetContent side={side} className="custom">
          <SheetHeader>
            <SheetTitle>Title</SheetTitle>
            <SheetDescription>Description</SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <SheetClose>Close</SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
    expect(screen.getByText('Title')).toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();
  });

  it('renders default side (right)', () => {
    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>Default</SheetTitle>
        </SheetContent>
      </Sheet>
    );
    expect(screen.getByText('Default')).toBeInTheDocument();
  });

  it('applies custom classes to the default close button', () => {
    render(
      <Sheet open>
        <SheetContent closeClassName="custom-close">
          <SheetTitle>Custom close</SheetTitle>
        </SheetContent>
      </Sheet>
    );

    expect(screen.getByText('Close').closest('button')).toHaveClass('custom-close');
  });

  it('renders closed sheet (trigger only)', () => {
    render(
      <Sheet>
        <SheetTrigger>Trigger</SheetTrigger>
        <SheetContent>
          <SheetTitle>Hidden</SheetTitle>
        </SheetContent>
      </Sheet>
    );
    expect(screen.getByText('Trigger')).toBeInTheDocument();
  });
});
