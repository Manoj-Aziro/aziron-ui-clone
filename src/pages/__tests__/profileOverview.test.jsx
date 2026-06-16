import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ProfileOverview from '../ProfileOverview';

vi.mock('@/components/profile/OverviewTabContent', () => ({
  default: () => <div data-testid="overview-tab-content">Overview</div>,
}));

describe('ProfileOverview page', () => {
  it('renders the overview tab content', () => {
    render(<ProfileOverview />);
    expect(screen.getByTestId('overview-tab-content')).toBeInTheDocument();
  });
});
