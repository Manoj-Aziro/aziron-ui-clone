import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { Loader2, X } from 'lucide-react';

import UserPickerDropdown from '@/components/agent/UserPickerDropdown';
import { debounce } from '@/components/agent/utils';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { searchUsers } from '@/services/userService';

import {
  dedupePeopleEmails,
  normalizeUsersResponse,
  validatePeopleEmails,
} from './peopleVariableUtils';

const USER_MENTION_LIMIT = 30;

function detectMentionQuery(text, cursorPos) {
  const before = String(text || '').slice(0, cursorPos);
  const atIndex = before.lastIndexOf('@');
  if (atIndex === -1) return null;
  if (atIndex > 0 && !/\s/.test(before[atIndex - 1])) return null;

  const query = before.slice(atIndex + 1);
  if (/\s/.test(query)) return null;

  return { query, atIndex };
}

function PeopleVariableInputComponent({
  id,
  value,
  disabled = false,
  invalid = false,
  onChange,
  className,
}) {
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const selectedEmails = useMemo(() => dedupePeopleEmails(value), [value]);
  const [inputValue, setInputValue] = useState('');
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [baseUsers, setBaseUsers] = useState([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [userLabels, setUserLabels] = useState({});
  const currentQueryRef = useRef('');
  const basePaginationRef = useRef({ offset: USER_MENTION_LIMIT, hasMore: false });
  const lastSearchQueryRef = useRef('');
  const baseUsersLoadedRef = useRef(false);
  const filteredUsersRef = useRef([]);
  const activeIndexRef = useRef(0);

  const filteredUsers = useMemo(() => {
    const baseList = mentionQuery.length >= 3 ? users : baseUsers;
    if (!mentionQuery) return baseList;
    const query = mentionQuery.toLowerCase();
    return baseList.filter(
      (user) =>
        user.name?.toLowerCase().includes(query) || user.email?.toLowerCase().includes(query)
    );
  }, [baseUsers, mentionQuery, users]);

  useLayoutEffect(() => {
    filteredUsersRef.current = filteredUsers;
    activeIndexRef.current = activeIndex;
  });

  useEffect(() => {
    if (!mentionOpen || baseUsersLoadedRef.current) return undefined;

    let cancelled = false;
    setLoadingInitial(true);

    searchUsers('', USER_MENTION_LIMIT, 0)
      .then((data) => {
        if (cancelled) return;
        const normalized = normalizeUsersResponse(data);
        setBaseUsers(normalized);
        setUsers(normalized);
        setHasMore(normalized.length === USER_MENTION_LIMIT);
        setOffset(USER_MENTION_LIMIT);
        basePaginationRef.current = {
          offset: USER_MENTION_LIMIT,
          hasMore: normalized.length === USER_MENTION_LIMIT,
        };
        baseUsersLoadedRef.current = true;
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingInitial(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mentionOpen]);

  const debouncedSearch = useMemo(
    () =>
      debounce((query) => {
        currentQueryRef.current = query;
        setLoadingSearch(true);
        searchUsers(query, USER_MENTION_LIMIT, 0)
          .then((data) => {
            const normalized = normalizeUsersResponse(data);
            setUsers(normalized);
            setHasMore(normalized.length === USER_MENTION_LIMIT);
            setOffset(USER_MENTION_LIMIT);
          })
          .catch(() => {})
          .finally(() => setLoadingSearch(false));
      }, 500),
    []
  );

  useEffect(() => {
    if (!mentionOpen) {
      debouncedSearch.cancel();
      lastSearchQueryRef.current = '';
      setLoadingSearch(false);
      return;
    }

    if (mentionQuery.length >= 3) {
      if (mentionQuery === lastSearchQueryRef.current) return;
      lastSearchQueryRef.current = mentionQuery;
      debouncedSearch(mentionQuery);
      return;
    }

    debouncedSearch.cancel();
    lastSearchQueryRef.current = '';
    currentQueryRef.current = '';
    setOffset(basePaginationRef.current.offset);
    setHasMore(basePaginationRef.current.hasMore);
    setLoadingSearch(false);
  }, [mentionOpen, mentionQuery, debouncedSearch]);

  const handleLoadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const searchQuery = currentQueryRef.current;
    const apiQuery = searchQuery.length >= 3 ? searchQuery : '';
    searchUsers(apiQuery, USER_MENTION_LIMIT, offset)
      .then((data) => {
        const normalized = normalizeUsersResponse(data);
        if (apiQuery.length >= 3) {
          setUsers((current) => [...current, ...normalized]);
        } else {
          setBaseUsers((current) => [...current, ...normalized]);
        }
        const nextOffset = offset + USER_MENTION_LIMIT;
        const nextHasMore = normalized.length === USER_MENTION_LIMIT;
        setHasMore(nextHasMore);
        setOffset(nextOffset);
        if (!apiQuery) {
          basePaginationRef.current = { offset: nextOffset, hasMore: nextHasMore };
        }
      })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  }, [hasMore, loadingMore, offset]);

  const emitChange = useCallback(
    (nextEmails) => {
      const normalized = dedupePeopleEmails(nextEmails);
      const validation = validatePeopleEmails(normalized);
      onChange?.({
        emails: normalized,
        valid: validation.valid,
        validationMessage: validation.message,
      });
    },
    [onChange]
  );

  const closeMention = useCallback(() => {
    setMentionOpen(false);
    setMentionQuery('');
    setActiveIndex(0);
  }, []);

  const addUser = useCallback(
    (user) => {
      const email = String(user?.email || '')
        .trim()
        .toLowerCase();
      if (!email || selectedEmails.includes(email)) {
        closeMention();
        setInputValue('');
        return;
      }

      setUserLabels((current) => ({
        ...current,
        [email]: user?.name || email,
      }));

      const input = inputRef.current;
      const cursorPos = input?.selectionStart ?? inputValue.length;
      const mention = detectMentionQuery(inputValue, cursorPos);
      let nextInput = inputValue;
      if (mention) {
        nextInput =
          `${inputValue.slice(0, mention.atIndex)}${inputValue.slice(cursorPos)}`.trimEnd();
      }

      setInputValue(nextInput);
      closeMention();
      emitChange([...selectedEmails, email]);
      requestAnimationFrame(() => input?.focus());
    },
    [closeMention, emitChange, inputValue, selectedEmails]
  );

  const removeEmail = useCallback(
    (email) => {
      emitChange(selectedEmails.filter((entry) => entry !== email));
    },
    [emitChange, selectedEmails]
  );

  const syncMentionState = useCallback(
    (text, cursorPos) => {
      const mention = detectMentionQuery(text, cursorPos);
      if (!mention) {
        closeMention();
        return;
      }
      currentQueryRef.current = mention.query.length >= 3 ? mention.query : '';
      setMentionOpen(true);
      setMentionQuery(mention.query);
      setActiveIndex(0);
    },
    [closeMention]
  );

  const handleInputChange = (event) => {
    const nextValue = event.target.value;
    setInputValue(nextValue);
    syncMentionState(nextValue, event.target.selectionStart ?? nextValue.length);
  };

  const handleInputKeyDown = (event) => {
    if (!mentionOpen) return;

    if (event.key === 'ArrowDown' && filteredUsersRef.current.length > 0) {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % filteredUsersRef.current.length);
      return;
    }

    if (event.key === 'ArrowUp' && filteredUsersRef.current.length > 0) {
      event.preventDefault();
      setActiveIndex(
        (current) =>
          (current - 1 + filteredUsersRef.current.length) % filteredUsersRef.current.length
      );
      return;
    }

    if (event.key === 'Enter' && filteredUsersRef.current.length > 0) {
      event.preventDefault();
      const user = filteredUsersRef.current[activeIndexRef.current] ?? filteredUsersRef.current[0];
      if (user) addUser(user);
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      closeMention();
    }
  };

  useLayoutEffect(() => {
    const dropdown = dropdownRef.current;
    const input = inputRef.current;
    if (!mentionOpen || !dropdown || !input) return;

    const rect = input.getBoundingClientRect();
    const dropdownHeight = dropdown.offsetHeight || 280;
    const viewportWidth = window.innerWidth;
    const gap = 4;

    let top = rect.bottom + gap;
    if (top + dropdownHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - dropdownHeight - gap);
    }

    let left = rect.left;
    const width = rect.width;
    if (left + width > viewportWidth - 8) {
      left = viewportWidth - width - 8;
    }
    left = Math.max(8, left);

    dropdown.style.top = `${top}px`;
    dropdown.style.left = `${left}px`;
    dropdown.style.width = `${width}px`;
    dropdown.style.visibility = 'visible';
  }, [mentionOpen, filteredUsers.length, loadingInitial, loadingSearch, loadingMore, activeIndex]);

  useEffect(() => {
    if (!mentionOpen) return undefined;

    const reposition = () => {
      const dropdown = dropdownRef.current;
      const input = inputRef.current;
      if (!dropdown || !input) return;
      const rect = input.getBoundingClientRect();
      dropdown.style.top = `${rect.bottom + 4}px`;
      dropdown.style.left = `${rect.left}px`;
      dropdown.style.width = `${rect.width}px`;
    };

    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [mentionOpen]);

  const getLabel = (email) => userLabels[email] || email;
  const showDropdownLoading =
    mentionOpen && (loadingInitial || (mentionQuery.length >= 3 && loadingSearch));

  const mentionDropdown =
    mentionOpen &&
    createPortal(
      <div
        ref={dropdownRef}
        className="fixed z-[10000]"
        style={{ visibility: 'hidden', top: 0, left: 0 }}
      >
        {showDropdownLoading ? (
          <div className="flex items-center justify-center rounded-lg border border-border bg-popover px-4 py-6 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        ) : filteredUsers.length > 0 ? (
          <UserPickerDropdown
            users={filteredUsers}
            onSelect={addUser}
            onLoadMore={handleLoadMore}
            hasMore={hasMore}
            loadingMore={loadingMore}
            activeIndex={activeIndex}
          />
        ) : (
          <div className="rounded-lg border border-border bg-popover px-3 py-4 text-xs text-muted-foreground">
            No users found
          </div>
        )}
      </div>,
      document.body
    );

  return (
    <div className={cn('space-y-2', className)}>
      {selectedEmails.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedEmails.map((email) => (
            <span
              key={email}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-600 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-400"
            >
              <span className="truncate">@{getLabel(email)}</span>
              {!disabled && (
                <button
                  type="button"
                  className="rounded-full p-0.5 text-blue-600 hover:bg-blue-100 dark:text-blue-400 dark:hover:bg-blue-900/40"
                  aria-label={`Remove ${email}`}
                  onClick={() => removeEmail(email)}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      <Input
        ref={inputRef}
        id={id}
        value={inputValue}
        disabled={disabled}
        isError={invalid}
        placeholder="Type @ to add people"
        className="text-xs"
        onChange={handleInputChange}
        onKeyDown={handleInputKeyDown}
        onClick={(event) => syncMentionState(event.target.value, event.target.selectionStart ?? 0)}
        onFocus={(event) => syncMentionState(event.target.value, event.target.selectionStart ?? 0)}
      />

      {mentionDropdown}
    </div>
  );
}

PeopleVariableInputComponent.propTypes = {
  id: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.array, PropTypes.string]),
  disabled: PropTypes.bool,
  invalid: PropTypes.bool,
  onChange: PropTypes.func,
  className: PropTypes.string,
};

PeopleVariableInputComponent.defaultProps = {
  value: [],
  disabled: false,
  invalid: false,
  onChange: null,
  className: '',
};

function arePeopleValuesEqual(left, right) {
  const leftEmails = dedupePeopleEmails(left);
  const rightEmails = dedupePeopleEmails(right);
  if (leftEmails.length !== rightEmails.length) return false;
  return leftEmails.every((email, index) => email === rightEmails[index]);
}

export const PeopleVariableInput = memo(PeopleVariableInputComponent, (prev, next) => {
  return (
    prev.id === next.id &&
    prev.disabled === next.disabled &&
    prev.invalid === next.invalid &&
    prev.className === next.className &&
    prev.onChange === next.onChange &&
    arePeopleValuesEqual(prev.value, next.value)
  );
});

export default PeopleVariableInput;
