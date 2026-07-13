import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Workspace from '../Workspace';

const mocks = vi.hoisted(() => ({
  pulseId: undefined,
  t: vi.fn((key) => key),
  pulseIDEProps: null,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ pulseId: mocks.pulseId }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock('@/components/pulse/PulseIDE', () => ({
  PulseIDE: (props) => {
    mocks.pulseIDEProps = props;
    return <div data-testid="pulse-ide">Pulse IDE Mock</div>;
  },
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
}));

describe('Workspace page', () => {
  it('uses route pulse id when provided and passes handlers into PulseIDE', () => {
    mocks.pulseId = '12345678-aaaa';

    render(<Workspace />);

    expect(screen.getByText('workspaceLabel: 12345678...')).toBeInTheDocument();
    expect(screen.getByTestId('pulse-ide')).toBeInTheDocument();
    expect(mocks.pulseIDEProps.pulseId).toBe('12345678-aaaa');
    expect(typeof mocks.pulseIDEProps.onFileOpened).toBe('function');
    expect(typeof mocks.pulseIDEProps.onError).toBe('function');
  });

  it('falls back to hardcoded pulse id when route param is missing', () => {
    mocks.pulseId = undefined;

    render(<Workspace />);

    expect(screen.getByText('workspaceLabel: f1a8c99c...')).toBeInTheDocument();
    expect(mocks.pulseIDEProps.pulseId).toBe('f1a8c99c-e024-4877-9375-0268ab025f22');
  });

  it('shows active file label after PulseIDE callback is invoked', () => {
    mocks.pulseId = 'abcd-1234';

    render(<Workspace />);

    act(() => {
      mocks.pulseIDEProps.onFileOpened('/tmp/example.js');
    });

    expect(screen.getByText(/activeFile/i)).toBeInTheDocument();
    expect(screen.getByText('/tmp/example.js')).toBeInTheDocument();
  });

  it('invokes onError handler without throwing', () => {
    mocks.pulseId = 'abcd-1234';
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<Workspace />);

    expect(() => {
      act(() => {
        mocks.pulseIDEProps.onError('boom');
      });
    }).not.toThrow();

    expect(errorSpy).toHaveBeenCalledWith('[Workspace] VS Code error:', 'boom');
    errorSpy.mockRestore();
  });
});
