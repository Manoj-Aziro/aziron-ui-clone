import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FlowSettingsDialog } from '../FlowSettingsDialog';

function setup(overrides = {}) {
  const props = {
    open: true,
    descriptionDraft: '',
    setDescriptionDraft: vi.fn(),
    onClose: vi.fn(),
    onSave: vi.fn(),
    ...overrides,
  };
  const utils = render(<FlowSettingsDialog {...props} />);
  return { props, ...utils };
}

describe('FlowSettingsDialog', () => {
  it('renders nothing when open is false', () => {
    const { container } = render(
      <FlowSettingsDialog
        open={false}
        descriptionDraft=""
        setDescriptionDraft={vi.fn()}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
    expect(screen.queryByText('Flow Settings')).not.toBeInTheDocument();
  });

  it('renders the dialog and all field labels when open', () => {
    setup();
    expect(screen.getByText('Flow Settings')).toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(screen.getByText('Execution Timeout')).toBeInTheDocument();
    expect(screen.getByText('Max Retries')).toBeInTheDocument();
    expect(screen.getByText('Retry Delay')).toBeInTheDocument();
  });

  it('renders the description textarea with the provided draft value', () => {
    setup({ descriptionDraft: 'My flow does cool stuff' });
    const textarea = screen.getByPlaceholderText(
      'What this flow does (shown on the flow list and in the assistant overview).',
    );
    expect(textarea).toBeInTheDocument();
    expect(textarea).toHaveValue('My flow does cool stuff');
  });

  it('shows the character counter reflecting the draft length', () => {
    setup({ descriptionDraft: 'abcde' });
    expect(screen.getByText('5/500')).toBeInTheDocument();
  });

  it('shows 0/500 when the draft is empty', () => {
    setup({ descriptionDraft: '' });
    expect(screen.getByText('0/500')).toBeInTheDocument();
  });

  it('calls setDescriptionDraft with new text when typing in the textarea', () => {
    const { props } = setup({ descriptionDraft: '' });
    const textarea = screen.getByPlaceholderText(
      'What this flow does (shown on the flow list and in the assistant overview).',
    );
    fireEvent.change(textarea, { target: { value: 'hello world' } });
    expect(props.setDescriptionDraft).toHaveBeenCalledTimes(1);
    expect(props.setDescriptionDraft).toHaveBeenCalledWith('hello world');
  });

  it('renders the default values for the static config inputs', () => {
    setup();
    expect(screen.getByDisplayValue('30 seconds')).toBeInTheDocument();
    expect(screen.getByDisplayValue('3')).toBeInTheDocument();
    expect(screen.getByDisplayValue('1 second')).toBeInTheDocument();
  });

  it('calls onClose when the Cancel button is clicked', () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onSave when the Save button is clicked', () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when the backdrop overlay is clicked', () => {
    const { props, container } = setup();
    const overlay = container.querySelector('.absolute.inset-0');
    expect(overlay).toBeTruthy();
    fireEvent.click(overlay);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
