import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, fallbackOrVars) => {
      if (key === 'landingGreeting') {
        return `Hello, ${fallbackOrVars?.name}`;
      }
      if (key === 'landingGreetingDefault') {
        return 'Hello';
      }
      return typeof fallbackOrVars === 'string' ? fallbackOrVars : key;
    },
  }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/agent/CustomMentionsEditor', () => ({
  default: ({
    value,
    onChange,
    onKeyDown,
    mentionData,
    onVaultCreated,
    agentOptions,
    onAgentSelect,
  }) => (
    <div>
      <textarea
        data-testid="mentions-input"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <span data-testid="mention-count">{mentionData?.length ?? 0}</span>
      <span data-testid="agent-count">{agentOptions?.length ?? 0}</span>
      <button type="button" onClick={() => onAgentSelect?.({ id: 'agent_from_landing' })}>
        select-agent
      </button>
      <button type="button" onClick={() => onVaultCreated?.({ key: 'vault_new' })}>
        create-vault
      </button>
    </div>
  ),
}));

vi.mock('../model-selector', () => ({
  default: () => <div>ModelSelector</div>,
}));

vi.mock('../database-selector', () => ({
  default: () => <div>DatabaseSelector</div>,
}));

vi.mock('../tool-selector', () => ({
  default: () => <div>ToolSelector</div>,
}));
vi.mock('../web-search-toggle', () => ({
  default: ({ enabled, onToggle }) => (
    <button type="button" onClick={() => onToggle(!enabled)}>
      WebSearchToggle:{String(enabled)}
    </button>
  ),
}));

vi.mock('@/components/voice/VoiceMicButton', () => ({
  VoiceMicButton: ({ onClick }) => (
    <button type="button" onClick={onClick}>
      VoiceMicButton
    </button>
  ),
}));

vi.mock('@/components/voice/VoiceOrbImp', () => ({
  default: ({ stopVoiceInput }) => (
    <button type="button" onClick={stopVoiceInput}>
      VoiceOrbImp
    </button>
  ),
}));

import LandingView from '../landing-view';

const defaultProps = {
  fullName: 'Jane Doe',
  inputValue: '',
  onInputChange: vi.fn(),
  onSubmit: vi.fn((e) => e?.preventDefault?.()),
  onKeyDown: vi.fn(),
  isSubmitting: false,
  onStopMessage: vi.fn(),
  selectedModel: '',
  onSelectModel: vi.fn(),
  modelSections: [],
  isModelLoading: false,
  selectedTool: '',
  onSelectTool: vi.fn(),
  webSearchEnabled: false,
  onToggleWebSearch: vi.fn(),
  toolCategories: [],
  isToolLoading: false,
  selectedDatabase: '',
  onSelectDatabase: vi.fn(),
  databaseOptions: [],
  isDatabaseLoading: false,
  vaultVariables: [{ key: 'vault_key_1' }],
  agentOptions: [{ id: 'agent-1', name: 'Agent One' }],
  isAgentLoading: false,
  onAgentSelect: vi.fn(),
  onVaultCreated: vi.fn(),
  isVoiceActive: false,
  onVoiceActivate: vi.fn(),
  onVoiceDeactivate: vi.fn(),
  isVoiceListening: false,
  isVoiceSpeaking: false,
  voiceTranscript: '',
  voiceInterimTranscript: '',
};

describe('LandingView', () => {
  beforeEach(() => {
    Object.defineProperty(window.navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/16.0 Safari/605.1.15',
      configurable: true,
    });
  });

  it('renders personalized greeting, mentions metadata, and input interactions', () => {
    const onInputChange = vi.fn();
    const onVaultCreated = vi.fn();

    render(
      <LandingView
        {...defaultProps}
        onInputChange={onInputChange}
        onVaultCreated={onVaultCreated}
        inputValue=""
      />
    );

    expect(screen.getByText('Hello, Jane Doe')).toBeInTheDocument();
    expect(screen.getByTestId('mention-count')).toHaveTextContent('1');
    expect(screen.getByTestId('agent-count')).toHaveTextContent('1');

    fireEvent.change(screen.getByTestId('mentions-input'), { target: { value: 'hello' } });
    expect(onInputChange).toHaveBeenCalledWith('hello');

    fireEvent.click(screen.getByRole('button', { name: 'create-vault' }));
    expect(onVaultCreated).toHaveBeenCalledWith({ key: 'vault_new' });
  });

  it('handles send/stop controls and voice activation when inactive', () => {
    const onStopMessage = vi.fn();
    const onVoiceActivate = vi.fn();

    const { rerender } = render(
      <LandingView
        {...defaultProps}
        inputValue=""
        isSubmitting={false}
        onStopMessage={onStopMessage}
        onVoiceActivate={onVoiceActivate}
      />
    );

    expect(screen.getByRole('button', { name: 'landingSendMessage' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'VoiceMicButton' }));
    expect(onVoiceActivate).toHaveBeenCalled();

    rerender(
      <LandingView
        {...defaultProps}
        inputValue="ask aziron"
        isSubmitting
        onStopMessage={onStopMessage}
      />
    );

    const stopButton = screen.getByRole('button', { name: 'landingStopMessage' });
    expect(stopButton).toBeEnabled();
    fireEvent.click(stopButton);
    expect(onStopMessage).toHaveBeenCalled();
  });

  it('renders voice orb when voice mode is active and supports deactivation', () => {
    const onVoiceDeactivate = vi.fn();

    render(<LandingView {...defaultProps} isVoiceActive onVoiceDeactivate={onVoiceDeactivate} />);

    expect(screen.queryByTestId('mentions-input')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'End voice session' }));
    expect(onVoiceDeactivate).toHaveBeenCalled();
  });

  it('falls back background image source on load error', () => {
    render(<LandingView {...defaultProps} />);

    const skyline = screen.getByRole('img', { name: 'City skyline' });
    const initialSrc = skyline.getAttribute('src');

    fireEvent.error(skyline);

    expect(screen.getByRole('img', { name: 'City skyline' }).getAttribute('src')).not.toBe(
      initialSrc
    );
  });

  it('uses default greeting and keeps static background unchanged on error for non-safari UA', () => {
    Object.defineProperty(window.navigator, 'userAgent', {
      value: 'Mozilla/5.0 Chrome/124.0.0.0 Safari/537.36',
      configurable: true,
    });

    render(<LandingView {...defaultProps} fullName="" />);

    expect(screen.getByText('Hello')).toBeInTheDocument();
    const skyline = screen.getByRole('img', { name: 'City skyline' });
    const initialSrc = skyline.getAttribute('src');

    fireEvent.error(skyline);
    expect(screen.getByRole('img', { name: 'City skyline' }).getAttribute('src')).toBe(initialSrc);
  });
});
