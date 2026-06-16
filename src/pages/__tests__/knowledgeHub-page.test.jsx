import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { fetchMicrosoftConnections } from '@/lib/appConnections';
import KnowledgeHub from '../KnowledgeHub';

const mocks = vi.hoisted(() => ({
  state: { isInitialPage: false },
  dispatch: vi.fn(),
  useTranslation: vi.fn(() => ({ t: (key, fallback) => fallback ?? `t:${key}` })),
  toggleModal: vi.fn((mode) => ({ type: 'khub/toggleModal', payload: mode })),
  setTabValue: vi.fn((value) => ({ type: 'khub/setTabValue', payload: value })),
}));

vi.mock('react-redux', () => ({
  useSelector: (selector) => selector({ kHub: mocks.state }),
  useDispatch: () => mocks.dispatch,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => mocks.useTranslation(),
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  toggleModal: (mode) => mocks.toggleModal(mode),
  setTabValue: (value) => mocks.setTabValue(value),
  setCloudConnections: (connections) => ({
    type: 'khub/setCloudConnections',
    payload: connections,
  }),
}));

vi.mock('@/lib/appConnections', () => ({
  fetchMicrosoftConnections: vi.fn(() => Promise.resolve([])),
}));

vi.mock('@/components/knowledge-hub/KHubDocViewer', () => ({
  default: () => <div data-testid="khub-doc-viewer">DocViewer</div>,
}));

vi.mock('@/constants/khub-constants', () => ({
  FILE_UPLOAD_MODE: {
    ADD: 'add',
  },
}));

vi.mock('@/components/knowledge-hub/KHubResources', () => ({
  default: () => <div data-testid="khub-resources">Resources</div>,
}));

vi.mock('@/components/knowledge-hub/KnowledgeHub', () => ({
  default: ({ modalOnly }) => (
    <div data-testid="khub-initial" data-modal-only={String(Boolean(modalOnly))}>
      Initial
    </div>
  ),
}));

vi.mock('@/components/LoadingScreen', () => ({
  LoadingScreen: ({ className }) => <div data-testid="loading-screen" data-class={className} />,
}));

vi.mock('@/components/suspense-with-err-bry', () => ({
  default: ({ children, fallback }) => (
    <div data-testid="suspense-wrapper">
      <div data-testid="suspense-fallback">{fallback}</div>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
}));

describe('KnowledgeHub page', () => {
  it('renders initial-page mode without header and with full-height main', () => {
    mocks.state = { isInitialPage: true };

    const { container } = render(<KnowledgeHub />);

    expect(screen.queryByRole('heading', { name: /knowledge hub/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('khub-initial')).toHaveAttribute('data-modal-only', 'false');
    expect(screen.queryByTestId('khub-resources')).not.toBeInTheDocument();

    const main = container.querySelector('main');
    expect(main).toHaveClass('h-full');
  });

  it('renders non-initial mode, shows resources, and dispatches create actions', () => {
    mocks.state = { isInitialPage: false };
    mocks.dispatch.mockClear();

    render(<KnowledgeHub />);

    expect(screen.getByText('t:title')).toBeInTheDocument();
    expect(screen.getByText('t:subtitle')).toBeInTheDocument();
    expect(screen.getByTestId('khub-resources')).toBeInTheDocument();
    expect(screen.getByTestId('khub-initial')).toHaveAttribute('data-modal-only', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Add Knowledge Hub/i }));

    expect(mocks.toggleModal).toHaveBeenCalledWith('add');
    expect(mocks.setTabValue).toHaveBeenCalledWith('upload');
    expect(mocks.dispatch).toHaveBeenNthCalledWith(1, {
      type: 'khub/toggleModal',
      payload: 'add',
    });
    expect(mocks.dispatch).toHaveBeenNthCalledWith(2, {
      type: 'khub/setTabValue',
      payload: 'upload',
    });
  });

  it('renders the full-page document viewer when viewerFile is set', () => {
    mocks.state = { isInitialPage: false, viewerFile: { id: 'doc-1' } };

    render(<KnowledgeHub />);

    expect(screen.getByTestId('khub-doc-viewer')).toBeInTheDocument();
    expect(screen.queryByTestId('khub-resources')).not.toBeInTheDocument();
  });

  it('handles return from Microsoft OAuth by fetching connections and opening cloud tab', async () => {
    mocks.state = { isInitialPage: false };
    mocks.dispatch.mockClear();

    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    const originalLocation = window.location;
    delete window.location;
    window.location = { search: '?onedrive_auth=success', pathname: '/knowledge-hub' };

    fetchMicrosoftConnections.mockResolvedValueOnce([{ id: 'conn-1' }]);

    render(<KnowledgeHub />);

    await waitFor(() => {
      expect(fetchMicrosoftConnections).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(mocks.dispatch).toHaveBeenCalledWith({
        type: 'khub/setCloudConnections',
        payload: [{ id: 'conn-1' }],
      });
    });
    expect(replaceStateSpy).toHaveBeenCalled();

    window.location = originalLocation;
    replaceStateSpy.mockRestore();
  });

  it('ignores OAuth failure without throwing', async () => {
    mocks.state = { isInitialPage: false };
    const originalLocation = window.location;
    delete window.location;
    window.location = { search: '?onedrive_auth=success', pathname: '/knowledge-hub' };

    fetchMicrosoftConnections.mockRejectedValueOnce(new Error('nope'));

    expect(() => render(<KnowledgeHub />)).not.toThrow();

    await waitFor(() => {
      expect(fetchMicrosoftConnections).toHaveBeenCalled();
    });

    window.location = originalLocation;
  });
});
