import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, fallback) => fallback,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

import { AgentPublishDialog } from '../AgentPublishDialog';

function renderDialog(overrides = {}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    agentName: 'Sales Agent',
    busy: false,
    onConfirm: vi.fn(),
    ...overrides,
  };
  render(<AgentPublishDialog {...props} />);
  return props;
}

describe('AgentPublishDialog', () => {
  it('renders the dialog body with the agent name when open', () => {
    renderDialog();
    expect(screen.getByText('Publish this agent?')).toBeInTheDocument();
    expect(screen.getByText('Sales Agent')).toBeInTheDocument();
    expect(screen.getByText('Visible to all users')).toBeInTheDocument();
  });

  it('falls back to the default name when agentName is empty', () => {
    renderDialog({ agentName: '' });
    expect(screen.getByText('This agent')).toBeInTheDocument();
  });

  it('calls onConfirm when the publish button is clicked', () => {
    const props = renderDialog();
    fireEvent.click(screen.getByText('Publish'));
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onOpenChange(false) when cancel is clicked', () => {
    const props = renderDialog();
    fireEvent.click(screen.getByText('Cancel'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('disables the action buttons and shows the spinner when busy', () => {
    renderDialog({ busy: true });
    const publishBtn = screen.getByText('Publish').closest('button');
    const cancelBtn = screen.getByText('Cancel').closest('button');
    expect(publishBtn).toBeDisabled();
    expect(cancelBtn).toBeDisabled();
  });

  it('does not render content when closed', () => {
    renderDialog({ open: false });
    expect(screen.queryByText('Publish this agent?')).not.toBeInTheDocument();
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

  it('shows the spinner inside the publish button when busy', () => {
    renderDialog({ busy: true });
    const publishBtn = screen.getByText('Publish').closest('button');
    expect(publishBtn.querySelector('svg')).toHaveClass('animate-spin');
  });
});
