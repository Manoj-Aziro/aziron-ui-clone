import { AlertCircle, CheckCircle2, Loader2, Search, UserPlus, Users } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

import {
  getInitials,
  getUserEmail,
  getUserGroups,
  getUserId,
  getUserName,
  isUserInGroup,
} from './utils';

export function UserSearchDialog({
  open,
  onOpenChange,
  title,
  description,
  badgeLabel,
  searchId,
  searchLabel,
  searchPlaceholder,
  searchHelp,
  query,
  onQueryChange,
  error,
  errorTitle,
  loading,
  results,
  startTitle,
  startDescription,
  emptyTitle,
  emptyDescription,
  cancelLabel,
  mode,
  selectedUser,
  selectedGroupName,
  memberIds,
  assigningUserId,
  onAssignUser,
  onSelectUser,
  labels,
}) {
  const renderAction = (user) => {
    const userId = getUserId(user);

    if (mode === 'add') {
      const alreadyMember = isUserInGroup(user, selectedGroupName, memberIds);
      const assigning = assigningUserId === userId;

      return (
        <Button
          type="button"
          onClick={() => onAssignUser(user)}
          disabled={!userId || alreadyMember || Boolean(assigningUserId)}
          className={alreadyMember ? 'sm:w-fit sm:shrink-0' : 'sm:w-36'}
          variant={alreadyMember ? 'outline' : 'default'}
        >
          {assigning ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {labels.adding}
            </>
          ) : alreadyMember ? (
            <>
              <CheckCircle2 className="mr-2 h-4 w-4" />
              {labels.alreadyMember}
            </>
          ) : (
            <>
              <UserPlus className="mr-2 h-4 w-4" />
              {labels.add}
            </>
          )}
        </Button>
      );
    }

    const selected = getUserId(selectedUser) === userId;

    return (
      <Button
        type="button"
        onClick={() => onSelectUser(user)}
        className="sm:w-36"
        variant={selected ? 'outline' : 'default'}
      >
        {selected ? (
          <>
            <CheckCircle2 className="mr-2 h-4 w-4" />
            {labels.selected}
          </>
        ) : (
          <>
            <Users className="mr-2 h-4 w-4" />
            {labels.select}
          </>
        )}
      </Button>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0" bodyClassName="flex min-h-0 flex-col">
        <div className="border-b bg-gradient-to-r from-primary/10 via-background to-background px-6 py-5 pr-14">
          <DialogHeader className="space-y-3">
            {badgeLabel ? (
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <DialogTitle>{title}</DialogTitle>
                  <DialogDescription className="mt-2 max-w-2xl">{description}</DialogDescription>
                </div>
                <Badge
                  variant="secondary"
                  className="max-w-[min(18rem,calc(100vw-14rem))] shrink-0 truncate"
                >
                  {badgeLabel}
                </Badge>
              </div>
            ) : (
              <>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription className="mt-2 max-w-2xl">{description}</DialogDescription>
              </>
            )}
          </DialogHeader>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 py-5">
          <div className="rounded-xl border bg-background p-4 shadow-sm">
            <label htmlFor={searchId} className="mb-2 block text-sm font-medium">
              {searchLabel}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id={searchId}
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                placeholder={searchPlaceholder}
                className="pl-9"
                autoComplete="off"
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{searchHelp}</p>
          </div>

          {error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>{errorTitle}</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border bg-muted/20">
            <div className="h-full min-h-0 overflow-y-auto">
              {query.trim().length < 2 ? (
                <Empty className="h-full min-h-[18rem] border-0 bg-transparent">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Search className="h-7 w-7" />
                    </EmptyMedia>
                    <EmptyTitle className="text-lg">{startTitle}</EmptyTitle>
                    <EmptyDescription>{startDescription}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : loading ? (
                <div className="space-y-3 p-4">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={`user-search-loading-${index}`} className="h-16 w-full" />
                  ))}
                </div>
              ) : results.length === 0 ? (
                <Empty className="h-full min-h-[18rem] border-0 bg-transparent">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Users className="h-7 w-7" />
                    </EmptyMedia>
                    <EmptyTitle className="text-lg">{emptyTitle}</EmptyTitle>
                    <EmptyDescription>{emptyDescription}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="divide-y">
                  {results.map((user) => {
                    const userId = getUserId(user);

                    return (
                      <div
                        key={userId || `${getUserEmail(user)}-${getUserName(user)}`}
                        className="flex flex-col gap-3 p-4 transition-colors hover:bg-background/60 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar className="h-10 w-10">
                            <AvatarFallback className="text-xs font-semibold">
                              {getInitials(user)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {getUserName(user)}
                            </p>
                            <p className="truncate text-sm text-muted-foreground">
                              {getUserEmail(user)}
                            </p>
                            {getUserGroups(user).length > 0 ? (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {getUserGroups(user).map((group) => (
                                  <Badge key={group} variant="secondary">
                                    {group}
                                  </Badge>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </div>
                        {renderAction(user)}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="border-t bg-background px-6 py-4 sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{cancelLabel} or press Esc to close.</p>
          <DialogClose asChild>
            <Button
              type="button"
              variant="secondary"
              className="w-full rounded-full px-5 font-medium shadow-sm transition-shadow hover:shadow-md sm:w-auto"
            >
              {cancelLabel}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
