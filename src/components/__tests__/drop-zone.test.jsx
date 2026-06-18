import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, createEvent, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

import DropZone from '../drop-zone';

/**
 * Helper: fire a drop event that carries a list of File objects.
 * We use createEvent + Object.defineProperty because DragEvent.dataTransfer
 * is spec-readonly and cannot be set via Object.assign.
 */
function fireDropWithFiles(element, files = []) {
  const event = createEvent.drop(element);
  Object.defineProperty(event, 'dataTransfer', {
    value: { files },
    configurable: true,
  });
  fireEvent(element, event);
}

describe('DropZone', () => {
  const onDrop = vi.fn();

  beforeEach(() => {
    onDrop.mockClear();
  });

  describe('rendering', () => {
    it('renders with the correct aria-label', () => {
      render(<DropZone onDrop={onDrop} />);
      expect(screen.getByLabelText('File upload drop zone')).toBeInTheDocument();
    });

    it('renders its children', () => {
      render(
        <DropZone onDrop={onDrop}>
          <p>Drop files here</p>
        </DropZone>
      );
      expect(screen.getByText('Drop files here')).toBeInTheDocument();
    });

    it('applies custom className to the wrapper', () => {
      const { container } = render(<DropZone onDrop={onDrop} className="my-zone" />);
      expect(container.firstChild).toHaveClass('my-zone');
    });
  });

  describe('drag enter / drag over / drag leave', () => {
    it('activates (adds ring-2 class) on dragEnter', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      fireEvent.dragEnter(container.firstChild);
      expect(container.firstChild).toHaveClass('ring-2');
    });

    it('deactivates (removes ring-2 class) after dragLeave when counter reaches zero', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      fireEvent.dragEnter(zone);
      fireEvent.dragLeave(zone);
      expect(zone).not.toHaveClass('ring-2');
    });

    it('stays active when inner element re-enters before the outer element leaves', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      // Simulate enter twice (outer + inner child), then leave once (inner child)
      fireEvent.dragEnter(zone);
      fireEvent.dragEnter(zone);
      fireEvent.dragLeave(zone); // counter drops from 2 → 1 → still active
      expect(zone).toHaveClass('ring-2');
    });

    it('deactivates only after all drag-enter events have corresponding drag-leave events', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      fireEvent.dragEnter(zone);
      fireEvent.dragEnter(zone);
      fireEvent.dragLeave(zone);
      fireEvent.dragLeave(zone); // now counter = 0
      expect(zone).not.toHaveClass('ring-2');
    });

    it('stays active during dragOver', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      fireEvent.dragEnter(zone);
      fireEvent.dragOver(zone);
      expect(zone).toHaveClass('ring-2');
    });
  });

  describe('file drop', () => {
    it('calls onDrop with an array containing the dropped file', () => {
      const file = new File(['hello'], 'hello.txt', { type: 'text/plain' });
      const { container } = render(<DropZone onDrop={onDrop} />);
      fireDropWithFiles(container.firstChild, [file]);
      expect(onDrop).toHaveBeenCalledWith([file]);
    });

    it('calls onDrop with multiple files at once', () => {
      const fileA = new File(['a'], 'a.txt', { type: 'text/plain' });
      const fileB = new File(['b'], 'b.pdf', { type: 'application/pdf' });
      const { container } = render(<DropZone onDrop={onDrop} />);
      fireDropWithFiles(container.firstChild, [fileA, fileB]);
      expect(onDrop).toHaveBeenCalledWith([fileA, fileB]);
    });

    it('calls onDrop with an empty array when no files are dropped', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      fireDropWithFiles(container.firstChild, []);
      expect(onDrop).toHaveBeenCalledWith([]);
    });

    it('resets the drag-active state after a drop', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      fireEvent.dragEnter(zone);
      expect(zone).toHaveClass('ring-2');
      fireDropWithFiles(zone, []);
      expect(zone).not.toHaveClass('ring-2');
    });
  });

  describe('disabled state', () => {
    it('renders with pointer-events-none when disabled', () => {
      const { container } = render(<DropZone onDrop={onDrop} disabled />);
      expect(container.firstChild).toHaveClass('pointer-events-none');
    });

    it('does NOT call onDrop when disabled', () => {
      const file = new File(['x'], 'a.txt', { type: 'text/plain' });
      const { container } = render(<DropZone onDrop={onDrop} disabled />);
      fireDropWithFiles(container.firstChild, [file]);
      expect(onDrop).not.toHaveBeenCalled();
    });

    it('does NOT activate on dragEnter when disabled', () => {
      const { container } = render(<DropZone onDrop={onDrop} disabled />);
      const zone = container.firstChild;
      fireEvent.dragEnter(zone);
      expect(zone).not.toHaveClass('ring-2');
    });

    it('does NOT activate on dragOver when disabled', () => {
      const { container } = render(<DropZone onDrop={onDrop} disabled />);
      const zone = container.firstChild;
      fireEvent.dragOver(zone);
      expect(zone).not.toHaveClass('ring-2');
    });

    it('does NOT change drag state on dragLeave when disabled', () => {
      const { container } = render(<DropZone onDrop={onDrop} disabled />);
      const zone = container.firstChild;
      fireEvent.dragLeave(zone);
      expect(zone).not.toHaveClass('ring-2');
    });
  });

  describe('dataTransfer edge cases', () => {
    it('sets dropEffect to copy on dragEnter when dataTransfer is present', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      const event = createEvent.dragEnter(zone);
      const dataTransfer = { dropEffect: '' };
      Object.defineProperty(event, 'dataTransfer', {
        value: dataTransfer,
        configurable: true,
      });
      fireEvent(zone, event);
      expect(dataTransfer.dropEffect).toBe('copy');
      expect(zone).toHaveClass('ring-2');
    });

    it('sets dropEffect to copy on dragOver when dataTransfer is present', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      const event = createEvent.dragOver(zone);
      const dataTransfer = { dropEffect: '' };
      Object.defineProperty(event, 'dataTransfer', {
        value: dataTransfer,
        configurable: true,
      });
      fireEvent(zone, event);
      expect(dataTransfer.dropEffect).toBe('copy');
    });

    it('does NOT call onDrop when the drop event has no dataTransfer', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      const event = createEvent.drop(zone);
      Object.defineProperty(event, 'dataTransfer', {
        value: null,
        configurable: true,
      });
      fireEvent(zone, event);
      expect(onDrop).not.toHaveBeenCalled();
    });

    it('calls onDrop with an empty array when dataTransfer.files is nullish', () => {
      const { container } = render(<DropZone onDrop={onDrop} />);
      const zone = container.firstChild;
      const event = createEvent.drop(zone);
      Object.defineProperty(event, 'dataTransfer', {
        value: { files: undefined },
        configurable: true,
      });
      fireEvent(zone, event);
      expect(onDrop).toHaveBeenCalledWith([]);
    });
  });
});
