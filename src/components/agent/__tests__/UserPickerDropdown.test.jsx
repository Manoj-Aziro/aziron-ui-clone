import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/profile', () => ({
  getInitials: vi.fn(() => 'AB'),
}));

import UserPickerDropdown from '../UserPickerDropdown';
import { getInitials } from '@/utils/profile';

const USERS = [
  { id: 'u1', name: 'Alice Smith', firstName: 'Alice', lastName: 'Smith', email: 'alice@x.com' },
  {
    id: 'u2',
    name: 'Bob Jones',
    firstName: 'Bob',
    lastName: 'Jones',
    email: 'bob@x.com',
    color: '#ff0000',
    avatar: 'http://img/bob.png',
  },
];

describe('UserPickerDropdown', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom does not implement scrollIntoView
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('returns null when there are no users and not loading more', () => {
    const { container } = render(<UserPickerDropdown users={[]} onSelect={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the suggestions header and one button per user', () => {
    render(<UserPickerDropdown users={USERS} onSelect={vi.fn()} />);
    expect(screen.getByText('Suggestions')).toBeInTheDocument();
    expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('bob@x.com')).toBeInTheDocument();
    expect(getInitials).toHaveBeenCalled();
  });

  it('invokes onSelect on mouseDown of a user row', () => {
    const onSelect = vi.fn();
    render(<UserPickerDropdown users={USERS} onSelect={onSelect} activeIndex={0} />);
    fireEvent.mouseDown(screen.getByText('Alice Smith'));
    expect(onSelect).toHaveBeenCalledWith(USERS[0]);
  });

  it('highlights the active index row', () => {
    render(<UserPickerDropdown users={USERS} onSelect={vi.fn()} activeIndex={1} />);
    const activeRow = screen.getByText('Bob Jones').closest('button');
    expect(activeRow.className).toContain('bg-accent');
  });

  it('renders the sentinel and triggers onLoadMore via IntersectionObserver when hasMore', () => {
    const onLoadMore = vi.fn();
    const observe = vi.fn();
    let capturedCb;
    const originalIO = window.IntersectionObserver;
    window.IntersectionObserver = class {
      constructor(cb) {
        capturedCb = cb;
      }
      observe = observe;
      disconnect = vi.fn();
      unobserve = vi.fn();
    };

    render(
      <UserPickerDropdown users={USERS} onSelect={vi.fn()} onLoadMore={onLoadMore} hasMore />
    );

    expect(observe).toHaveBeenCalled();
    // Simulate the sentinel intersecting
    capturedCb([{ isIntersecting: true }]);
    expect(onLoadMore).toHaveBeenCalled();

    // Non-intersecting entry should not trigger onLoadMore again
    onLoadMore.mockClear();
    capturedCb([{ isIntersecting: false }]);
    expect(onLoadMore).not.toHaveBeenCalled();

    window.IntersectionObserver = originalIO;
  });

  it('renders the loading spinner when loadingMore is true', () => {
    const { container } = render(
      <UserPickerDropdown users={USERS} onSelect={vi.fn()} loadingMore />
    );
    expect(container.querySelector('.animate-spin')).toBeTruthy();
  });

  it('renders the list shell even with empty users when loadingMore is true', () => {
    render(<UserPickerDropdown users={[]} onSelect={vi.fn()} loadingMore />);
    expect(screen.getByText('Suggestions')).toBeInTheDocument();
  });
});
