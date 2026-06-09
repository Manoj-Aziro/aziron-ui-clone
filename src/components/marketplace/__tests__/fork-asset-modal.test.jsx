import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ForkAssetModal } from '../fork-asset-modal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => {
      const map = {
        'forkModal.assetAgent': 'Agent',
        'forkModal.assetFlow': 'Flow',
        'forkModal.title': `Fork ${options?.assetTitle || 'Asset'}`,
        'forkModal.description': 'Create a copy of this asset in your workspace.',
        'forkModal.name': 'Name',
        'forkModal.namePlaceholder': `Enter ${options?.type || 'asset'} name`,
        'forkModal.descriptionLabel': 'Description',
        'forkModal.optional': '(optional)',
        'forkModal.descriptionPlaceholder': 'Enter a description',
        'forkModal.cancel': 'Cancel',
        'forkModal.forkNow': 'Fork Now',
        'forkModal.forking': 'Forking...',
      };
      return map[key] || key;
    },
  }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...props }) => (
    <button type={props.type || 'button'} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogDescription: ({ children }) => <p data-testid="dialog-description">{children}</p>,
  DialogFooter: ({ children }) => <div data-testid="dialog-footer">{children}</div>,
  DialogHeader: ({ children }) => <div data-testid="dialog-header">{children}</div>,
  DialogTitle: ({ children }) => <h2 data-testid="dialog-title">{children}</h2>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: ({ id, value, onChange, placeholder, disabled, autoFocus }) => (
    <input
      id={id}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
      autoFocus={autoFocus}
    />
  ),
}));

vi.mock('@/components/ui/textarea', () => ({
  Textarea: ({ id, value, onChange, placeholder, rows, disabled }) => (
    <textarea
      id={id}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={rows}
      disabled={disabled}
    />
  ),
}));

const baseAsset = {
  id: 'asset-1',
  type: 'agent',
  name: 'My Agent',
  description: 'Agent description',
};

describe('ForkAssetModal', () => {
  it('renders nothing when open is false', () => {
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={false}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('renders dialog with title and description when open', () => {
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByTestId('dialog')).toBeInTheDocument();
    expect(screen.getByText('Fork Agent')).toBeInTheDocument();
    expect(screen.getByText('Create a copy of this asset in your workspace.')).toBeInTheDocument();
  });

  it('populates name and description from asset prop', () => {
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByDisplayValue('My Agent')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Agent description')).toBeInTheDocument();
  });

  it('renders Flow title when asset type is flows', () => {
    const asset = { ...baseAsset, type: 'flows' };
    render(
      <ForkAssetModal
        asset={asset}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByText('Fork Flow')).toBeInTheDocument();
  });

  it('calls onSubmit with trimmed name and description on confirm', () => {
    const onSubmit = vi.fn();
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />
    );

    fireEvent.change(screen.getByDisplayValue('My Agent'), {
      target: { value: '  Forked Agent  ' },
    });
    fireEvent.change(screen.getByDisplayValue('Agent description'), {
      target: { value: '  New desc  ' },
    });

    fireEvent.click(screen.getByText('Fork Now'));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Forked Agent',
      description: 'New desc',
    });
  });

  it('disables confirm button when name is empty or whitespace', () => {
    render(
      <ForkAssetModal
        asset={{ ...baseAsset, name: '' }}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByText('Fork Now')).toBeDisabled();
  });

  it('disables inputs and buttons while submitting', () => {
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={true}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByDisplayValue('My Agent')).toBeDisabled();
    expect(screen.getByDisplayValue('Agent description')).toBeDisabled();
    expect(screen.getByText('Cancel')).toBeDisabled();
    expect(screen.getByText('Forking...')).toBeDisabled();
  });

  it('shows loading state text while submitting', () => {
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={true}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByText('Forking...')).toBeInTheDocument();
    expect(screen.queryByText('Fork Now')).not.toBeInTheDocument();
  });

  it('displays error alert when error prop is provided', () => {
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={false}
        error="Something went wrong"
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });

  it('does not display error alert when error is not provided', () => {
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('calls onOpenChange with false when cancel is clicked', () => {
    const onOpenChange = vi.fn();
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={false}
        onOpenChange={onOpenChange}
        onSubmit={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('Cancel'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('resets fields when asset becomes null', () => {
    const { rerender } = render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByDisplayValue('My Agent')).toBeInTheDocument();

    rerender(
      <ForkAssetModal
        asset={null}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.queryByDisplayValue('My Agent')).not.toBeInTheDocument();
  });

  it('updates name field on user input', () => {
    render(
      <ForkAssetModal
        asset={baseAsset}
        open={true}
        isSubmitting={false}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );

    fireEvent.change(screen.getByDisplayValue('My Agent'), {
      target: { value: 'Updated Name' },
    });

    expect(screen.getByDisplayValue('Updated Name')).toBeInTheDocument();
  });
});
