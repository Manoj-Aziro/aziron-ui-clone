import { useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { getInitials } from '@/utils/profile';
import { getAgentAvatar } from '@/utils/agent-assets';
import { Loader2 } from 'lucide-react';

function UserPickerDropdown({
  users = [],
  agents = [],
  onSelect,
  onSelectAgent,
  onLoadMore,
  hasMore = false,
  loadingMore = false,
  activeIndex = 0,
}) {
  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);
  const loadingMoreRef = useRef(loadingMore);

  // Agents occupy the first slots in the flat index, users follow.
  const agentCount = agents.length;

  useEffect(() => {
    loadingMoreRef.current = loadingMore;
  }, [loadingMore]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const scrollRoot = scrollRef.current;
    if (!sentinel || !scrollRoot || !onLoadMore || !hasMore) return;

    const maybeLoadMore = () => {
      if (loadingMoreRef.current) return;

      const isScrollable = scrollRoot.scrollHeight > scrollRoot.clientHeight + 1;
      const atBottom =
        scrollRoot.scrollTop + scrollRoot.clientHeight >= scrollRoot.scrollHeight - 8;

      if (isScrollable && atBottom) {
        onLoadMore();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          maybeLoadMore();
        }
      },
      { root: scrollRoot, threshold: 0.1 }
    );

    observer.observe(sentinel);
    scrollRoot.addEventListener('scroll', maybeLoadMore, { passive: true });

    return () => {
      observer.disconnect();
      scrollRoot.removeEventListener('scroll', maybeLoadMore);
    };
  }, [onLoadMore, hasMore, users.length]);

  useEffect(() => {
    const scrollRoot = scrollRef.current;
    if (!scrollRoot) return;
    const el = scrollRoot.querySelector(`[data-index="${activeIndex}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (users.length === 0 && agents.length === 0 && !loadingMore) return null;

  // The People header still renders when there are users, when loading more, or
  // when there is no agents section at all (preserves the original empty-state shell).
  const showPeopleHeader = users.length > 0 || loadingMore || agentCount === 0;

  return (
    <div className="bg-popover text-popover-foreground border border-border rounded-lg">
      <div ref={scrollRef} className="overflow-y-auto" style={{ maxHeight: 300 }}>
        {agentCount > 0 && (
          <>
            <div className="px-3 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider border-b border-border sticky top-0 bg-popover rounded-t-lg z-10">
              Agents
            </div>
            {agents.map((agent, idx) => {
              const avatar = getAgentAvatar(agent);
              const avatarSrc = avatar.type === 'icon' ? avatar.icon : avatar.src;
              const flatIndex = idx;
              return (
                <button
                  key={`agent-${agent.id}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelectAgent?.(agent);
                  }}
                  data-index={flatIndex}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                    idx !== 0 ? 'border-t border-border' : ''
                  } ${
                    flatIndex === activeIndex
                      ? 'bg-accent text-accent-foreground'
                      : 'hover:bg-muted'
                  }`}
                >
                  <Avatar className="h-[30px] w-[30px] rounded-md border p-0.5">
                    <AvatarImage
                      src={avatarSrc}
                      alt={agent.name}
                      className="h-full w-full object-contain"
                    />
                    <AvatarFallback className="text-xs font-medium">
                      {(agent.name?.[0] || 'A').toUpperCase()}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex flex-col min-w-0 gap-0.5">
                    <span className="text-sm font-medium text-foreground leading-5 truncate">
                      {agent.name}
                    </span>
                    {agent.description ? (
                      <span className="text-xs text-muted-foreground leading-4 truncate">
                        {agent.description}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </>
        )}

        {showPeopleHeader && (
          <div className="px-3 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider border-b border-border sticky top-0 bg-popover z-10">
            Suggestions
          </div>
        )}

        {users.map((user, idx) => {
          const flatIndex = agentCount + idx;
          return (
            <button
              key={user.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(user);
              }}
              data-index={flatIndex}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                idx !== 0 ? 'border-t border-border' : ''
              } ${flatIndex === activeIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'}`}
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

                <span className="text-xs text-muted-foreground leading-4 truncate">
                  {user.email}
                </span>
              </div>
            </button>
          );
        })}

        {hasMore && <div ref={sentinelRef} className="h-1 shrink-0" aria-hidden="true" />}

        {loadingMore && (
          <div className="flex items-center justify-center py-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        )}
      </div>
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
  agents: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      name: PropTypes.string,
      description: PropTypes.string,
    })
  ),
  onSelect: PropTypes.func.isRequired,
  onSelectAgent: PropTypes.func,
  onLoadMore: PropTypes.func,
  hasMore: PropTypes.bool,
  loadingMore: PropTypes.bool,
  activeIndex: PropTypes.number,
};

export default UserPickerDropdown;
