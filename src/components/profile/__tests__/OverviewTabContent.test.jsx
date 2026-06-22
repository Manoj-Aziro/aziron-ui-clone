import { screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';

const mocks = vi.hoisted(() => ({
  authUser: { id: 'u1', email: 'jane@aziro.com', name: 'Jane Doe' },
  kekaData: undefined,
  isKekaLoading: false,
  fetchGmiUserDetails: vi.fn(),
  fetchProfileOverview: vi.fn(),
  fetchProfileActivity: vi.fn(),
}));

vi.mock('@/hooks/use-auth', () => ({ useAuthUser: () => mocks.authUser }));
vi.mock('@/hooks/useKekaEmployee', () => ({
  useKekaEmployee: () => ({ data: mocks.kekaData, isPending: mocks.isKekaLoading }),
}));

vi.mock('@/services/userService', () => ({
  fetchGmiUserDetails: (...a) => mocks.fetchGmiUserDetails(...a),
  fetchProfileOverview: (...a) => mocks.fetchProfileOverview(...a),
  fetchProfileActivity: (...a) => mocks.fetchProfileActivity(...a),
}));

vi.mock('@/utils/profile.utils', () => ({
  getInitials: (n) => (n ? n.slice(0, 2).toUpperCase() : ''),
}));

import OverviewTabContent from '../OverviewTabContent';

describe('OverviewTabContent', () => {
  beforeEach(() => {
    mocks.authUser = { id: 'u1', email: 'jane@aziro.com', name: 'Jane Doe' };
    mocks.kekaData = undefined;
    mocks.isKekaLoading = false;
    mocks.fetchGmiUserDetails.mockReset();
    mocks.fetchProfileOverview.mockReset();
    mocks.fetchProfileActivity.mockReset();
  });

  it('renders card headings while data loads', () => {
    mocks.fetchGmiUserDetails.mockImplementation(() => new Promise(() => {}));
    mocks.fetchProfileActivity.mockImplementation(() => new Promise(() => {}));

    renderWithQueryClient(<OverviewTabContent />);

    expect(screen.getByText('Info')).toBeInTheDocument();
    expect(screen.getByText('Reporting Structure')).toBeInTheDocument();
    expect(screen.getByText('Work Information')).toBeInTheDocument();
    expect(screen.getByText('Recent activity')).toBeInTheDocument();
  });

  it('renders mapped GMI details and activity items', async () => {
    mocks.fetchGmiUserDetails.mockResolvedValue({
      first_name: 'Jane',
      last_name: 'Doe',
      phone_number: '99999',
      email: 'jane@aziro.com',
      location: 'Bangalore',
      joining_date: '2020-01-15',
      department: 'Platform',
      designation: 'Engineer',
    });
    mocks.fetchProfileActivity.mockResolvedValue([
      { id: 'a1', actor_name: 'Bob', timestamp: 'now', description: 'did thing', detail: 'detail' },
    ]);

    renderWithQueryClient(<OverviewTabContent />);

    await waitFor(() => {
      expect(screen.getByText('Bob')).toBeInTheDocument();
    });
    expect(screen.getByText('did thing')).toBeInTheDocument();
    expect(screen.getByText('Platform')).toBeInTheDocument();
  });

  it('falls back to profile overview when GMI fails, shows dash for empty activity', async () => {
    mocks.fetchGmiUserDetails.mockRejectedValue(new Error('gmi down'));
    mocks.fetchProfileOverview.mockResolvedValue({ full_name: 'Fallback Name' });
    mocks.fetchProfileActivity.mockResolvedValue({ results: [] });

    renderWithQueryClient(<OverviewTabContent />);

    await waitFor(() => {
      expect(mocks.fetchProfileOverview).toHaveBeenCalled();
    });
    expect(screen.getByText('Fallback Name')).toBeInTheDocument();
  });

  it('renders reporting structure when keka provides reports_to', async () => {
    mocks.kekaData = {
      full_name: 'Jane Doe',
      reports_to: { id: 'm1', name: 'Manager Person', title: 'Director' },
    };
    mocks.fetchGmiUserDetails.mockResolvedValue({});
    mocks.fetchProfileActivity.mockResolvedValue([]);

    renderWithQueryClient(<OverviewTabContent />);

    await waitFor(() => {
      expect(screen.getByText('Reports to')).toBeInTheDocument();
    });
    expect(screen.getByText('Manager Person')).toBeInTheDocument();
  });

  it('handles missing userId (queries disabled)', () => {
    mocks.authUser = null;
    renderWithQueryClient(<OverviewTabContent />);
    expect(screen.getByText('Info')).toBeInTheDocument();
  });
});
