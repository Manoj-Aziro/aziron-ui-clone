import { lazy } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => ({ groups: ['az_signal_user'] }),
  getSignalRole: () => 'responder',
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    meta: () =>
      Promise.resolve({
        instance_id: 'signal-local',
        environment: 'local',
        profile: 'live',
        scenarios_enabled: false,
      }),
  },
}));

import SignalLayout from '../SignalLayout';

// SignalLayout is a thin `<Suspense><Outlet/></Suspense>` shell (mirrors
// PulseLayout) — real navigation between Signal views is the sidebar, so the
// only behavior to prove here is that it (a) renders whichever child route is
// matched, through the real Outlet, and (b) shows its Suspense fallback while
// a lazy child route is still resolving.
function renderWithChild(indexElement) {
  return render(
    <MemoryRouter initialEntries={['/signal']}>
      <Routes>
        <Route path="/signal" element={<SignalLayout />}>
          <Route index element={indexElement} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('SignalLayout', () => {
  it('renders the matched child route through the Outlet', () => {
    renderWithChild(<div>child content</div>);
    expect(screen.getByText('child content')).toBeInTheDocument();
  });

  it('shows the Suspense fallback while a lazy child route is still pending', () => {
    const NeverResolves = lazy(() => new Promise(() => {})); // intentionally never settles
    renderWithChild(<NeverResolves />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('swaps the fallback for the lazy child once its import resolves', async () => {
    const LazyChild = lazy(() => Promise.resolve({ default: () => <div>lazy loaded child</div> }));
    renderWithChild(<LazyChild />);
    expect(await screen.findByText('lazy loaded child')).toBeInTheDocument();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });
});
