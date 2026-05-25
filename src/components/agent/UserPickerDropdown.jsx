import { useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { getInitials } from '@/utils/profile';
import { Loader2 } from 'lucide-react';

function UserPickerDropdown({
  users = [],
  query = '',
  onSelect,
  onLoadMore,
  hasMore = false,
  loadingMore = false,
  activeIndex = 0,
}) {
  const listRef = useRef(null);
  const sentinelRef = useRef(null);

  const filtered = users.filter(
    (u) =>
      !query ||
      u.name?.toLowerCase().includes(query.toLowerCase()) ||
      u.email?.toLowerCase().includes(query.toLowerCase())
  );

  // Observe the sentinel element — when it enters the viewport trigger load-more
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const list = listRef.current;
    if (!sentinel || !list || !onLoadMore || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onLoadMore();
        }
      },
      { root: list, threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [onLoadMore, hasMore, filtered.length]);

  // Scroll the active (keyboard-highlighted) item into view
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const el = list.querySelector(`[data-index="${activeIndex}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (filtered.length === 0 && !loadingMore) return null;

  return (
    <div
      ref={listRef}
      className="bg-popover text-popover-foreground border border-border rounded-lg"
    >
      <div className="px-3 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider border-b border-border sticky top-0 bg-popover rounded-t-lg">
        Suggestions
      </div>
      <div className="overflow-y-auto" style={{ maxHeight: 260 }}>
        {filtered.map((user, idx) => (
          <button
            key={user.id}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(user);
            }}
            data-index={idx}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
              idx !== 0 ? 'border-t border-border' : ''
            } ${idx === activeIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'}`}
          >
            <Avatar className="h-[30px] w-[30px]">
              <AvatarImage src={user.avatar} alt={user.name} />

              <AvatarFallback
                className="text-xs font-medium text-primary-foreground"
                style={{
                  backgroundColor: user.color || 'var(--muted-foreground)',
                }}
              >
                {getInitials({
                  firstName: user?.firstName,
                  lastName: user?.lastName,
                  username: user?.name,
                })}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-col min-w-0 gap-0.5">
              <span className="text-sm font-medium text-foreground leading-5 truncate">
                {user.name}
              </span>

              <span className="text-xs text-muted-foreground leading-4 truncate">{user.email}</span>
            </div>
          </button>
        ))}
      </div>

      {/* Intersection sentinel — triggers onLoadMore when scrolled into view */}
      {hasMore && <div ref={sentinelRef} className="h-1" />}

      {loadingMore && (
        <div className="flex items-center justify-center py-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      )}
    </div>
  );
}

UserPickerDropdown.propTypes = {
  users: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      name: PropTypes.string,
      firstName: PropTypes.string,
      lastName: PropTypes.string,
      email: PropTypes.string.isRequired,
      color: PropTypes.string,
    })
  ),
  query: PropTypes.string,
  onSelect: PropTypes.func.isRequired,
  onLoadMore: PropTypes.func,
  hasMore: PropTypes.bool,
  loadingMore: PropTypes.bool,
  activeIndex: PropTypes.number,
};

export default UserPickerDropdown;
