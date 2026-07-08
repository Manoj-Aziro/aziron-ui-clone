import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';

import PulseLayout from '../PulseLayout';

function Overview() {
  return (
    <div className="pulse-root">
      <Link to="/pulse/pr-review">PR Review</Link>
      <div className="pulse-grid">Overview</div>
    </div>
  );
}

function PrReview() {
  return (
    <div className="pulse-root">
      <div className="pulse-grid">PR Review Page</div>
    </div>
  );
}

function renderPulseRoutes() {
  const view = render(
    <MemoryRouter initialEntries={['/pulse']}>
      <div className="overflow-y-auto" data-testid="app-scroll">
        <Routes>
          <Route path="/pulse" element={<PulseLayout />}>
            <Route index element={<Overview />} />
            <Route path="pr-review" element={<PrReview />} />
          </Route>
        </Routes>
      </div>
    </MemoryRouter>
  );

  return view;
}

describe('PulseLayout', () => {
  it('resets the app scroll container when navigating between Pulse views', () => {
    renderPulseRoutes();

    const scrollContainer = screen.getByTestId('app-scroll');
    scrollContainer.scrollTop = 420;

    fireEvent.click(screen.getByRole('link', { name: /pr review/i }));

    expect(screen.getByText('PR Review Page')).toBeInTheDocument();
    expect(scrollContainer.scrollTop).toBe(0);
  });
});
