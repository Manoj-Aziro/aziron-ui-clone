import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FlowSettingsDialog } from '../FlowSettingsDialog';

describe('FlowSettingsDialog', () => {
  it('renders nothing when closed', () => {
    const { container } = render(
      <FlowSettingsDialog
        open={false}
        descriptionDraft=""
        setDescriptionDraft={vi.fn()}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders fields and counts description length when open', () => {
    render(
      <FlowSettingsDialog
        open
        descriptionDraft="hello"
        setDescriptionDraft={vi.fn()}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );
    expect(screen.getByText('Flow Settings')).toBeInTheDocument();
    expect(screen.getByText('5/500')).toBeInTheDocument();
  });

  it('updates description draft on change', () => {
    const setDescriptionDraft = vi.fn();
    render(
      <FlowSettingsDialog
        open
        descriptionDraft=""
        setDescriptionDraft={setDescriptionDraft}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );
    fireEvent.change(screen.getByPlaceholderText(/What this flow does/), {
      target: { value: 'new desc' },
    });
    expect(setDescriptionDraft).toHaveBeenCalledWith('new desc');
  });

  it('calls onClose via Cancel button and backdrop, and onSave via Save', () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    const { container } = render(
      <FlowSettingsDialog
        open
        descriptionDraft="x"
        setDescriptionDraft={vi.fn()}
        onClose={onClose}
        onSave={onSave}
      />
    );
    fireEvent.click(screen.getByText('Cancel'));
    fireEvent.click(screen.getByText('Save'));
    fireEvent.click(container.querySelector('.absolute.inset-0'));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
