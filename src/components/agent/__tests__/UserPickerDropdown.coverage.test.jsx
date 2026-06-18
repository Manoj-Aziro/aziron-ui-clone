import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import UserPickerDropdown from '@/components/agent/UserPickerDropdown';

// lucide-react Loader2 -> tiny stub so we can find the spinner deterministically
vi.mock('lucide-react', () => ({
  Loader2: (props) => <svg data-testid="loader2" {...props} />,
}));

// radix avatar can be flaky in jsdom; stub with simple primitives that
// forward props (src/alt/style/className/children) so we can assert on them.
vi.mock('@/components/ui/avatar', () => ({
  Avatar: ({ children, className }) => (
    <div data-testid="avatar" className={className}>
      {children}
    </div>
  ),
  AvatarImage: ({ src, alt }) => <img data-testid="avatar-image" src={src} alt={alt} />,
  AvatarFallback: ({ children, style, className }) => (
    <span data-testid="avatar-fallback" style={style} className={className}>
      {children}
    </span>
  ),
}));

const makeUser = (overrides = {}) => ({
  id: 1,
  name: 'Ada Lovelace',
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  color: '#ff0000',
  avatar: 'https://img/ada.png',
  ...overrides,
});

// Helpers to capture the IntersectionObserver callback so we can simulate
// intersection. The global setup defines one without callback capture.
let observerCallbacks;
let observeSpy;
let disconnectSpy;
let OriginalIO;

beforeEach(() => {
  observerCallbacks = [];
  observeSpy = vi.fn();
  disconnectSpy = vi.fn();
  OriginalIO = global.IntersectionObserver;
  global.IntersectionObserver = class {
    constructor(cb, options) {
      this.cb = cb;
      this.options = options;
      observerCallbacks.push(cb);
    }
    observe(el) {
      observeSpy(el);
    }
    unobserve() {}
    disconnect() {
      disconnectSpy();
    }
    takeRecords() {
      return [];
    }
  };
  // jsdom doesn't implement scrollIntoView
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  global.IntersectionObserver = OriginalIO;
  vi.clearAllMocks();
});

describe('UserPickerDropdown', () => {
  it('returns null when there are no users and not loading more', () => {
    const { container } = render(
      <UserPickerDropdown users={[]} onSelect={vi.fn()} loadingMore={false} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders the Suggestions header and a row per user', () => {
    const users = [
      makeUser({ id: 1, name: 'Ada Lovelace', email: 'ada@example.com' }),
      makeUser({ id: 2, name: 'Alan Turing', email: 'alan@example.com' }),
    ];
    render(<UserPickerDropdown users={users} onSelect={vi.fn()} />);

    expect(screen.getByText('Suggestions')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getByText('Alan Turing')).toBeInTheDocument();
    expect(screen.getByText('alan@example.com')).toBeInTheDocument();

    // two clickable buttons (one per user)
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('passes avatar src/alt and renders fallback initials with the user color', () => {
    const users = [makeUser({ id: 1 })];
    render(<UserPickerDropdown users={users} onSelect={vi.fn()} />);

    const img = screen.getByTestId('avatar-image');
    expect(img).toHaveAttribute('src', 'https://img/ada.png');
    expect(img).toHaveAttribute('alt', 'Ada Lovelace');

    const fallback = screen.getByTestId('avatar-fallback');
    // initials from first+last name
    expect(fallback).toHaveTextContent('AL');
    expect(fallback).toHaveStyle({ backgroundColor: '#ff0000' });
  });

  it('falls back to the muted-foreground color when user.color is missing', () => {
    const users = [makeUser({ id: 1, color: undefined })];
    render(<UserPickerDropdown users={users} onSelect={vi.fn()} />);
    const fallback = screen.getByTestId('avatar-fallback');
    expect(fallback.getAttribute('style')).toContain('var(--muted-foreground)');
  });

  it('derives initials from username when names are absent', () => {
    const users = [
      makeUser({ id: 1, firstName: undefined, lastName: undefined, name: 'zorro' }),
    ];
    render(<UserPickerDropdown users={users} onSelect={vi.fn()} />);
    expect(screen.getByTestId('avatar-fallback')).toHaveTextContent('ZO');
  });

  it('calls onSelect with the user on mouse down', () => {
    const onSelect = vi.fn();
    const user = makeUser({ id: 7, name: 'Grace Hopper', email: 'grace@example.com' });
    render(<UserPickerDropdown users={[user]} onSelect={onSelect} />);

    fireEvent.mouseDown(screen.getByRole('button'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(user);
  });

  it('mouse down prevents default to keep editor focus', () => {
    const onSelect = vi.fn();
    render(<UserPickerDropdown users={[makeUser()]} onSelect={onSelect} />);
    const btn = screen.getByRole('button');
    const evt = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    fireEvent(btn, evt);
    expect(evt.defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalled();
  });

  it('highlights the active index row and applies a top border to non-first rows', () => {
    const users = [
      makeUser({ id: 1 }),
      makeUser({ id: 2, name: 'Two', email: 'two@example.com' }),
      makeUser({ id: 3, name: 'Three', email: 'three@example.com' }),
    ];
    render(<UserPickerDropdown users={users} onSelect={vi.fn()} activeIndex={1} />);

    const buttons = screen.getAllByRole('button');
    // first button: no top border, not active
    expect(buttons[0].className).not.toContain('border-t');
    expect(buttons[0].className).toContain('hover:bg-muted');
    // second button (active): accent styling and a top border
    expect(buttons[1].className).toContain('bg-accent');
    expect(buttons[1].className).toContain('border-t');
    // third button: top border, not active
    expect(buttons[2].className).toContain('border-t');
    expect(buttons[2].className).not.toContain('bg-accent');

    // data-index attributes set
    expect(buttons[0]).toHaveAttribute('data-index', '0');
    expect(buttons[2]).toHaveAttribute('data-index', '2');
  });

  it('scrolls the active item into view via the activeIndex effect', () => {
    const users = [
      makeUser({ id: 1 }),
      makeUser({ id: 2, name: 'Two', email: 'two@example.com' }),
    ];
    render(<UserPickerDropdown users={users} onSelect={vi.fn()} activeIndex={1} />);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('renders the sentinel and wires up the IntersectionObserver when hasMore', () => {
    const onLoadMore = vi.fn();
    render(
      <UserPickerDropdown
        users={[makeUser()]}
        onSelect={vi.fn()}
        onLoadMore={onLoadMore}
        hasMore
      />
    );
    // observer should have been created and observe called on the sentinel
    expect(observerCallbacks.length).toBeGreaterThan(0);
    expect(observeSpy).toHaveBeenCalled();
  });

  it('invokes onLoadMore when the sentinel intersects', () => {
    const onLoadMore = vi.fn();
    render(
      <UserPickerDropdown
        users={[makeUser()]}
        onSelect={vi.fn()}
        onLoadMore={onLoadMore}
        hasMore
      />
    );
    // simulate the sentinel entering the viewport
    observerCallbacks[0]([{ isIntersecting: true }]);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('does not invoke onLoadMore when the sentinel is not intersecting', () => {
    const onLoadMore = vi.fn();
    render(
      <UserPickerDropdown
        users={[makeUser()]}
        onSelect={vi.fn()}
        onLoadMore={onLoadMore}
        hasMore
      />
    );
    observerCallbacks[0]([{ isIntersecting: false }]);
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it('disconnects the observer on unmount/dep change', () => {
    const onLoadMore = vi.fn();
    const { unmount } = render(
      <UserPickerDropdown
        users={[makeUser()]}
        onSelect={vi.fn()}
        onLoadMore={onLoadMore}
        hasMore
      />
    );
    unmount();
    expect(disconnectSpy).toHaveBeenCalled();
  });

  it('does not create an observer when hasMore is false (no sentinel)', () => {
    render(
      <UserPickerDropdown users={[makeUser()]} onSelect={vi.fn()} onLoadMore={vi.fn()} hasMore={false} />
    );
    // no sentinel rendered -> observe not called
    expect(observeSpy).not.toHaveBeenCalled();
  });

  it('does not create an observer when onLoadMore is missing even if hasMore', () => {
    render(<UserPickerDropdown users={[makeUser()]} onSelect={vi.fn()} hasMore />);
    // sentinel is rendered (hasMore) but observe is skipped without onLoadMore
    expect(observeSpy).not.toHaveBeenCalled();
  });

  it('shows the loading spinner when loadingMore is true', () => {
    render(
      <UserPickerDropdown users={[makeUser()]} onSelect={vi.fn()} loadingMore />
    );
    expect(screen.getByTestId('loader2')).toBeInTheDocument();
  });

  it('renders the spinner even with no users when loadingMore is true', () => {
    const { container } = render(
      <UserPickerDropdown users={[]} onSelect={vi.fn()} loadingMore />
    );
    expect(container.firstChild).not.toBeNull();
    expect(screen.getByTestId('loader2')).toBeInTheDocument();
    // header still rendered
    expect(screen.getByText('Suggestions')).toBeInTheDocument();
  });
});
