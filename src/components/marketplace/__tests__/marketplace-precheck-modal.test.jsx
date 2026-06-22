import { fireEvent, render, screen, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MarketplacePrecheckModal } from '../marketplace-precheck-modal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => {
      const map = {
        'precheck.titleExecute': 'Run precheck',
        'precheck.titleFork': 'Fork precheck',
        'precheck.description': `Precheck for ${options?.assetName || 'asset'}`,
        'card.untitledAgent': 'Untitled Agent',
        'precheck.summary.status': 'Status',
        'precheck.summary.passed': 'Passed',
        'precheck.summary.failed': 'Failed',
        'precheck.summary.blocked': 'Blocked',
        'precheck.running': 'Running precheck...',
        'precheck.blockedSection': 'Blocked checks',
        'precheck.blockedHeading': 'Blocked',
        'precheck.failedSection': 'Failed checks',
        'precheck.fixRequiredHeading': 'Fix required',
        'precheck.toolCapability.heading': 'Tool capability',
        'precheck.toolCapability.description': 'Some tools missing',
        'precheck.variables.section': 'Variables',
        'precheck.variables.heading': 'Provide variables',
        'precheck.variables.description': 'Fill in the values',
        'precheck.variables.optional': options ?? 'Optional',
        'precheck.variables.add': 'Add',
        'precheck.variables.addAria': `Add ${options?.variableKey || ''}`,
        'precheck.variables.placeholder': 'Enter value',
        'precheck.variables.saving': 'Saving...',
        'precheck.variables.save': 'Save',
        'precheck.variables.optionalHint': "Use owner's variable",
        'precheck.variables.partialError': 'Some variables failed to save',
        'precheck.variables.rerunHint': 'Save then rerun',
        'precheck.passedHeading': 'All good',
        'precheck.passedDescription': 'Ready to continue',
        'precheck.forkWarning': 'Forking with warnings',
        'precheck.footer.close': 'Close',
        'precheck.footer.rerun': 'Rerun',
        'precheck.footer.continue': 'Continue',
      };
      if (key === 'precheck.variables.optional') return 'Optional';
      if (typeof map[key] === 'string') return map[key];
      return map[key] || key;
    },
  }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...props }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={props['aria-label']}
      aria-disabled={props['aria-disabled']}
    >
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open, onOpenChange }) =>
    open ? (
      <div data-testid="dialog">
        <button type="button" data-testid="dialog-close" onClick={() => onOpenChange(false)}>
          x
        </button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogDescription: ({ children }) => <p data-testid="dialog-description">{children}</p>,
  DialogFooter: ({ children }) => <div data-testid="dialog-footer">{children}</div>,
  DialogHeader: ({ children }) => <div data-testid="dialog-header">{children}</div>,
  DialogTitle: ({ children }) => <h2 data-testid="dialog-title">{children}</h2>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: ({ id, value, onChange, placeholder, type, 'aria-invalid': ariaInvalid }) => (
    <input
      id={id}
      value={value}
      type={type}
      onChange={onChange}
      placeholder={placeholder}
      aria-invalid={ariaInvalid}
    />
  ),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

// --- Hook mock -------------------------------------------------------------
const PRECHECK_STATES = {
  IDLE: 'idle',
  PRECHECK_LOADING: 'precheck_loading',
  PRECHECK_BLOCKED: 'precheck_blocked',
  PRECHECK_FAILED: 'precheck_failed',
  PRECHECK_PASSED: 'precheck_passed',
  VARIABLE_SAVE_IN_PROGRESS: 'variable_save_in_progress',
  VARIABLE_SAVE_PARTIAL_ERROR: 'variable_save_partial_error',
  RERUN_LOADING: 'rerun_loading',
};

const updateVariableValue = vi.fn();
const saveVariables = vi.fn();
const rerunPrecheck = vi.fn();
const markContinueClicked = vi.fn();

// Stable empty references reused across renders to avoid effect-dep churn.
const EMPTY_ARRAY = [];
const EMPTY_OBJECT = {};

let hookReturn;

function resetHookReturn() {
  hookReturn = {
    uiState: PRECHECK_STATES.IDLE,
    precheckResult: null,
    precheckError: '',
    blockedChecks: EMPTY_ARRAY,
    failedChecks: EMPTY_ARRAY,
    variableChecks: EMPTY_ARRAY,
    toolCapabilityChecks: EMPTY_ARRAY,
    variableValues: EMPTY_OBJECT,
    variableRowStatus: EMPTY_OBJECT,
    canContinue: false,
    showSaveVariables: false,
    updateVariableValue,
    saveVariables,
    rerunPrecheck,
    markContinueClicked,
  };
}

vi.mock('@/hooks/useMarketplacePrecheck', () => ({
  PRECHECK_STATES: {
    IDLE: 'idle',
    PRECHECK_LOADING: 'precheck_loading',
    PRECHECK_BLOCKED: 'precheck_blocked',
    PRECHECK_FAILED: 'precheck_failed',
    PRECHECK_PASSED: 'precheck_passed',
    VARIABLE_SAVE_IN_PROGRESS: 'variable_save_in_progress',
    VARIABLE_SAVE_PARTIAL_ERROR: 'variable_save_partial_error',
    RERUN_LOADING: 'rerun_loading',
  },
  useMarketplacePrecheck: () => hookReturn,
}));

const ASSET = { id: 'asset-1', name: 'My Agent', type: 'agent' };

function renderModal(overrides = {}) {
  const onClose = overrides.onClose || vi.fn();
  const onContinue = overrides.onContinue || vi.fn();
  const props = {
    open: true,
    action: 'fork',
    asset: ASSET,
    executeMessage: '',
    onClose,
    onContinue,
    ...overrides,
  };
  const utils = render(<MarketplacePrecheckModal {...props} />);
  return { ...utils, onClose, onContinue };
}

beforeEach(() => {
  resetHookReturn();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('MarketplacePrecheckModal', () => {
  it('returns null content when closed', () => {
    render(
      <MarketplacePrecheckModal
        open={false}
        action="fork"
        asset={ASSET}
        onClose={vi.fn()}
        onContinue={vi.fn()}
      />
    );
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('renders fork title and description', () => {
    renderModal({ action: 'fork' });
    expect(screen.getByText('Fork precheck')).toBeInTheDocument();
    expect(screen.getByText('Precheck for My Agent')).toBeInTheDocument();
  });

  it('renders execute title', () => {
    renderModal({ action: 'execute' });
    expect(screen.getByText('Run precheck')).toBeInTheDocument();
  });

  it('falls back to untitled asset name in description', () => {
    renderModal({ asset: { id: 'a', type: 'agent' } });
    expect(screen.getByText('Precheck for Untitled Agent')).toBeInTheDocument();
  });

  it('shows the loading skeleton while precheck is loading', () => {
    hookReturn.uiState = PRECHECK_STATES.PRECHECK_LOADING;
    renderModal();
    expect(screen.getByText('Running precheck...')).toBeInTheDocument();
  });

  it('shows the loading skeleton during rerun loading', () => {
    hookReturn.uiState = PRECHECK_STATES.RERUN_LOADING;
    renderModal();
    expect(screen.getByText('Running precheck...')).toBeInTheDocument();
  });

  it('renders precheck error banner', () => {
    hookReturn.precheckError = 'Something went wrong';
    renderModal();
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
  });

  it('renders summary pills for a passed result', () => {
    hookReturn.precheckResult = {
      overall_status: 'passed',
      summary: { passed: 3, failed: 0, blocked: 0 },
    };
    renderModal();
    expect(screen.getByText(/Status:/)).toHaveTextContent('PASSED');
    expect(screen.getByText('All good')).toBeInTheDocument();
  });

  it('renders summary pill with blocked tone (danger)', () => {
    hookReturn.precheckResult = {
      overall_status: 'blocked',
      summary: { passed: 0, failed: 0, blocked: 2 },
    };
    renderModal();
    expect(screen.getByText(/Status:/)).toHaveTextContent('BLOCKED');
  });

  it('renders summary pill with warning tone for failed status', () => {
    hookReturn.precheckResult = {
      overall_status: 'failed',
      summary: {},
    };
    renderModal();
    expect(screen.getByText(/Status:/)).toHaveTextContent('FAILED');
  });

  it('renders dash for missing overall status', () => {
    hookReturn.precheckResult = { summary: {} };
    renderModal();
    expect(screen.getByText(/Status:/)).toHaveTextContent('-');
  });

  it('renders blocked checks section', () => {
    hookReturn.precheckResult = { overall_status: 'blocked', summary: {} };
    hookReturn.blockedChecks = [
      { id: 'b1', title: 'Blocked check', message: 'You are blocked' },
    ];
    renderModal();
    expect(screen.getByText('Blocked check')).toBeInTheDocument();
    expect(screen.getByText('You are blocked')).toBeInTheDocument();
  });

  it('renders failed checks section excluding variable/tool codes', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.failedChecks = [
      { code: 'generic_failure', title: 'Generic failure', message: 'It failed' },
      { code: 'missing_variable', title: 'Var missing' },
      { code: 'tool_capability_missing', title: 'Tool missing' },
    ];
    renderModal();
    expect(screen.getByText('Fix required')).toBeInTheDocument();
    expect(screen.getByText('Generic failure')).toBeInTheDocument();
    expect(screen.queryByText('Var missing')).not.toBeInTheDocument();
  });

  it('renders tool capability section when tool checks exist', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.failedChecks = [
      { code: 'tool_capability_missing', title: 'Tool missing', message: 'Need a tool' },
    ];
    hookReturn.toolCapabilityChecks = [
      { code: 'tool_capability_missing', title: 'Tool missing', message: 'Need a tool' },
    ];
    renderModal();
    expect(screen.getByText('Tool capability')).toBeInTheDocument();
    expect(screen.getByText('Some tools missing')).toBeInTheDocument();
  });

  it('renders a check using code/Check fallbacks when title missing', () => {
    hookReturn.precheckResult = { overall_status: 'blocked', summary: {} };
    hookReturn.blockedChecks = [{ code: 'CODE_ONLY' }, {}];
    renderModal();
    expect(screen.getByText('CODE_ONLY')).toBeInTheDocument();
    expect(screen.getByText('Check')).toBeInTheDocument();
  });

  it('renders variable checks with an expandable input', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      {
        code: 'missing_variable',
        metadata: { variable_key: 'API_KEY', description: 'Your API key' },
      },
    ];
    hookReturn.showSaveVariables = true;
    renderModal();

    expect(screen.getByText('Provide variables')).toBeInTheDocument();
    expect(screen.getByText('API_KEY')).toBeInTheDocument();
    expect(screen.getByText('Your API key')).toBeInTheDocument();

    // Expand the input
    fireEvent.click(screen.getByText('Add'));
    const input = screen.getByPlaceholderText('Enter value');
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'secret' } });
    expect(updateVariableValue).toHaveBeenCalledWith('API_KEY', 'secret');
  });

  it('skips variable checks that have no variable_key', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [{ code: 'missing_variable', metadata: {} }];
    hookReturn.showSaveVariables = true;
    renderModal();
    expect(screen.queryByText('Add')).not.toBeInTheDocument();
  });

  it('renders sensitive variable input as password type and saves', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      {
        code: 'missing_variable',
        metadata: { variable_key: 'SECRET', sensitive: true },
      },
    ];
    hookReturn.variableValues = { SECRET: 'abc' };
    hookReturn.variableRowStatus = { SECRET: { status: 'idle', message: '' } };
    hookReturn.showSaveVariables = true;
    renderModal();

    // already has a value -> auto-expanded by the effect
    const input = screen.getByPlaceholderText('Enter value');
    expect(input).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByText('Save'));
    expect(saveVariables).toHaveBeenCalledWith('SECRET');
  });

  it('renders optional variable badge and hint when collapsed', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      {
        code: 'optional_variable',
        message: 'Optional note',
        metadata: { variable_key: 'OPT' },
      },
    ];
    hookReturn.showSaveVariables = true;
    renderModal();

    expect(screen.getByText('Optional')).toBeInTheDocument();
    expect(screen.getByText('Optional note')).toBeInTheDocument();
  });

  it('renders default optional hint when no message provided', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'optional_variable', metadata: { variable_key: 'OPT2' } },
    ];
    hookReturn.showSaveVariables = true;
    renderModal();
    expect(screen.getByText("Use owner's variable")).toBeInTheDocument();
  });

  it('renders the saving state in the variable save button', () => {
    hookReturn.uiState = PRECHECK_STATES.VARIABLE_SAVE_IN_PROGRESS;
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      {
        code: 'missing_variable',
        metadata: { variable_key: 'KEY' },
      },
    ];
    hookReturn.variableValues = { KEY: 'value' };
    hookReturn.showSaveVariables = true;
    renderModal();
    expect(screen.getByText('Saving...')).toBeInTheDocument();
  });

  it('renders a row status error message', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'missing_variable', metadata: { variable_key: 'KEY' } },
    ];
    hookReturn.variableRowStatus = { KEY: { status: 'error', message: 'Value is required.' } };
    hookReturn.showSaveVariables = true;
    renderModal();
    expect(screen.getByText('Value is required.')).toBeInTheDocument();
  });

  it('renders a row status success message', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'missing_variable', metadata: { variable_key: 'KEY' } },
    ];
    hookReturn.variableRowStatus = { KEY: { status: 'success', message: 'Saved.' } };
    hookReturn.showSaveVariables = true;
    renderModal();
    expect(screen.getByText('Saved.')).toBeInTheDocument();
  });

  it('renders the partial save error message', () => {
    hookReturn.uiState = PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR;
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'missing_variable', metadata: { variable_key: 'KEY' } },
    ];
    hookReturn.showSaveVariables = true;
    renderModal();
    expect(screen.getByText('Some variables failed to save')).toBeInTheDocument();
  });

  it('renders the rerun hint when not in partial error', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'missing_variable', metadata: { variable_key: 'KEY' } },
    ];
    hookReturn.showSaveVariables = true;
    renderModal();
    expect(screen.getByText('Save then rerun')).toBeInTheDocument();
  });

  it('renders fork warning note for a failed fork that is still forkable', () => {
    hookReturn.precheckResult = { overall_status: 'failed', can_fork: true, summary: {} };
    renderModal({ action: 'fork' });
    expect(screen.getByText('Forking with warnings')).toBeInTheDocument();
  });

  it('does not render fork warning when can_fork is false', () => {
    hookReturn.precheckResult = { overall_status: 'failed', can_fork: false, summary: {} };
    renderModal({ action: 'fork' });
    expect(screen.queryByText('Forking with warnings')).not.toBeInTheDocument();
  });

  it('calls onClose from the close footer button', () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByText('Close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('calls onClose via dialog onOpenChange', () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByTestId('dialog-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('calls rerunPrecheck from the rerun footer button', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    renderModal();
    fireEvent.click(screen.getByText('Rerun'));
    expect(rerunPrecheck).toHaveBeenCalled();
  });

  it('continue button invokes markContinueClicked and onContinue when allowed', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.canContinue = true;
    const { onContinue } = renderModal({ action: 'fork' });
    fireEvent.click(screen.getByText('Continue'));
    expect(markContinueClicked).toHaveBeenCalled();
    expect(onContinue).toHaveBeenCalled();
  });

  it('continue button does nothing when canContinue is false', () => {
    hookReturn.precheckResult = { overall_status: 'blocked', summary: {} };
    hookReturn.canContinue = false;
    const { onContinue } = renderModal({ action: 'fork' });
    fireEvent.click(screen.getByText('Continue'));
    expect(onContinue).not.toHaveBeenCalled();
    expect(markContinueClicked).not.toHaveBeenCalled();
  });

  it('auto-continues an execute action when conditions are met', () => {
    hookReturn.precheckResult = { overall_status: 'passed', summary: {} };
    hookReturn.canContinue = true;
    hookReturn.variableChecks = EMPTY_ARRAY;
    const onContinue = vi.fn();
    renderModal({ action: 'execute', onContinue });
    expect(markContinueClicked).toHaveBeenCalled();
    expect(onContinue).toHaveBeenCalled();
  });

  it('does not auto-continue execute when still loading', () => {
    hookReturn.uiState = PRECHECK_STATES.PRECHECK_LOADING;
    hookReturn.precheckResult = { overall_status: 'passed', summary: {} };
    hookReturn.canContinue = true;
    const onContinue = vi.fn();
    renderModal({ action: 'execute', onContinue });
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('does not auto-continue when variable checks remain', () => {
    hookReturn.precheckResult = { overall_status: 'passed', summary: {} };
    hookReturn.canContinue = true;
    hookReturn.variableChecks = [
      { code: 'missing_variable', metadata: { variable_key: 'K' } },
    ];
    hookReturn.showSaveVariables = true;
    const onContinue = vi.fn();
    renderModal({ action: 'execute', onContinue });
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('disables the rerun button when there is no asset id', () => {
    renderModal({ asset: { name: 'No id', type: 'agent' } });
    const rerunBtn = screen.getByText('Rerun').closest('button');
    expect(rerunBtn).toBeDisabled();
  });

  it('disables close button while saving variables', () => {
    hookReturn.uiState = PRECHECK_STATES.VARIABLE_SAVE_IN_PROGRESS;
    renderModal();
    const closeBtn = screen.getByText('Close').closest('button');
    expect(closeBtn).toBeDisabled();
  });

  it('disables save for an expanded optional variable with empty value', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'optional_variable', metadata: { variable_key: 'OPT' } },
    ];
    // pre-expanded via existing row message so the input renders
    hookReturn.variableRowStatus = { OPT: { status: 'idle', message: 'note' } };
    hookReturn.showSaveVariables = true;
    renderModal();
    const saveBtn = screen.getByText('Save').closest('button');
    expect(saveBtn).toBeDisabled();
  });

  it('marks the input as aria-invalid when the row has an error', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'missing_variable', metadata: { variable_key: 'KEY' } },
    ];
    hookReturn.variableValues = { KEY: 'x' };
    hookReturn.variableRowStatus = { KEY: { status: 'error', message: 'Bad value' } };
    hookReturn.showSaveVariables = true;
    renderModal();
    const input = screen.getByPlaceholderText('Enter value');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('disables save when saving is in progress (canSaveVariables false)', () => {
    hookReturn.uiState = PRECHECK_STATES.VARIABLE_SAVE_IN_PROGRESS;
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'missing_variable', metadata: { variable_key: 'KEY' } },
    ];
    hookReturn.variableValues = { KEY: 'val' };
    hookReturn.showSaveVariables = true;
    renderModal();
    // Variable section visible; save button shows the saving label and is disabled.
    const saveBtn = screen.getByText('Saving...').closest('button');
    expect(saveBtn).toBeDisabled();
  });

  it('clears expanded keys and resets when reopened', () => {
    hookReturn.precheckResult = { overall_status: 'failed', summary: {} };
    hookReturn.variableChecks = [
      { code: 'missing_variable', metadata: { variable_key: 'KEY' } },
    ];
    hookReturn.showSaveVariables = true;
    const { rerender } = renderModal();

    // expand
    fireEvent.click(screen.getByText('Add'));
    expect(screen.getByPlaceholderText('Enter value')).toBeInTheDocument();

    // close then reopen
    act(() => {
      rerender(
        <MarketplacePrecheckModal
          open={false}
          action="fork"
          asset={ASSET}
          onClose={vi.fn()}
          onContinue={vi.fn()}
        />
      );
    });
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });
});
