import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, fallback, opts) => {
      if (opts && typeof fallback === 'string') {
        return fallback.replace(/\{\{name\}\}/g, opts.name ?? '');
      }
      return fallback;
    },
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

import { AgentUnpublishDialog } from '../AgentUnpublishDialog';

function renderDialog(overrides = {}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    agentName: 'Sales Agent',
    busy: false,
    onConfirm: vi.fn(),
    ...overrides,
  };
  render(<AgentUnpublishDialog {...props} />);
  return props;
}

describe('AgentUnpublishDialog', () => {
  it('renders the dialog with the interpolated agent name when open', () => {
    renderDialog();
    expect(screen.getByText('Unpublish "Sales Agent"?')).toBeInTheDocument();
  });

  it('falls back to the default name when agentName is empty', () => {
    renderDialog({ agentName: '' });
    expect(screen.getByText('Unpublish "this agent"?')).toBeInTheDocument();
  });

  it('calls onConfirm when the unpublish button is clicked', () => {
    const props = renderDialog();
    fireEvent.click(screen.getByText('Unpublish'));
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onOpenChange(false) when the keep-published button is clicked', () => {
    const props = renderDialog();
    fireEvent.click(screen.getByText('Keep published'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('disables the buttons and shows the spinner when busy', () => {
    renderDialog({ busy: true });
    expect(screen.getByText('Unpublish').closest('button')).toBeDisabled();
    expect(screen.getByText('Keep published').closest('button')).toBeDisabled();
  });

  it('does not render content when closed', () => {
    renderDialog({ open: false });
    expect(screen.queryByText(/Unpublish/)).not.toBeInTheDocument();
  });

  it('forwards the dialog onOpenChange wrapper when not busy (close icon)', () => {
    const props = renderDialog();
    fireEvent.click(screen.getByText('Close'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does not forward onOpenChange when busy (close icon short-circuits)', () => {
    const props = renderDialog({ busy: true });
    fireEvent.click(screen.getByText('Close'));
    expect(props.onOpenChange).not.toHaveBeenCalled();
  });

  it('shows the spinner inside the unpublish button when busy', () => {
    renderDialog({ busy: true });
    const btn = screen.getByText('Unpublish').closest('button');
    expect(btn.querySelector('svg')).toHaveClass('animate-spin');
  });
});
