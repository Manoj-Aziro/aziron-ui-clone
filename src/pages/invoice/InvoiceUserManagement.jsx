import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { DataTablePagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { cn } from '@/lib/utils';
import * as invoiceApi from '@/services/invoiceApiService';

const columnHelper = createColumnHelper();
const DEFAULT_PAGE_SIZE = 20;
const USER_SEARCH_LIMIT = 20;

const toArray = (payload, key) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.[key])) return payload[key];
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.[key])) return payload.data[key];
  return [];
};

const toNumber = (value, fallback = 0) => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};

const normalizeGroup = (group) => {
  if (typeof group === 'string') {
    return { name: group, description: '', member_count: 0 };
  }

  const name = String(group?.name ?? group?.group ?? group?.group_name ?? '').trim();
  return {
    name,
    description: group?.description ?? '',
    member_count: toNumber(group?.member_count ?? group?.members_count ?? group?.count, 0),
  };
};

const pickPreferredGroup = (groups) =>
  groups.find((group) => group.name === 'ar_admin')?.name ?? groups[0]?.name ?? '';

const getUserId = (user) => String(user?.id ?? user?.user_id ?? user?.uuid ?? '').trim();

const getUserName = (user) => {
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim();
  return (
    user?.username || user?.name || fullName || user?.email || getUserId(user) || 'Unknown user'
  );
};

const getUserEmail = (user) => user?.email || user?.mail || '-';

const getUserStatus = (user) => user?.status || user?.state || '-';

const normalizeGroupAccessKey = (group) => {
  if (typeof group === 'string') return group.trim();
  return String(group?.name ?? group?.code ?? group?.slug ?? '').trim();
};

const getUserGroups = (user) => {
  const groups = Array.isArray(user?.invoice_groups)
    ? user.invoice_groups
    : Array.isArray(user?.groups)
      ? user.groups
      : [];

  return groups.map(normalizeGroupAccessKey).filter(Boolean);
};

const getInitials = (user) => {
  const name = getUserName(user);
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2);
  return (parts.map((part) => part[0]).join('') || 'U').toUpperCase();
};

const isUserInGroup = (user, groupName, memberIds) => {
  const userId = getUserId(user);
  if (userId && memberIds.has(userId)) return true;
  const selectedAccessKey = String(groupName || '')
    .trim()
    .toLowerCase();
  return getUserGroups(user).some((group) => group.toLowerCase() === selectedAccessKey);
};

export default function InvoiceUserManagement() {
  const { t } = useTranslation(['invoice-users', 'invoice-common']);
  const [groups, setGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState('');
  const [selectedGroupName, setSelectedGroupName] = useState('');

  const [members, setMembers] = useState([]);
  const [membersTotal, setMembersTotal] = useState(0);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState('');
  const [memberPagination, setMemberPagination] = useState({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [userSearchError, setUserSearchError] = useState('');
  const [assigningUserId, setAssigningUserId] = useState('');

  const selectedGroup = useMemo(
    () => groups.find((group) => group.name === selectedGroupName) ?? null,
    [groups, selectedGroupName]
  );

  const memberIds = useMemo(() => new Set(members.map(getUserId).filter(Boolean)), [members]);

  const loadGroups = useCallback(async () => {
    setGroupsLoading(true);
    setGroupsError('');

    try {
      const response = await invoiceApi.getInvoiceAdminGroups();
      const nextGroups = toArray(response, 'groups')
        .map(normalizeGroup)
        .filter((group) => group.name);
      setGroups(nextGroups);
      setSelectedGroupName((current) =>
        current && nextGroups.some((group) => group.name === current)
          ? current
          : pickPreferredGroup(nextGroups)
      );
      return nextGroups;
    } catch (error) {
      setGroups([]);
      setSelectedGroupName('');
      setGroupsError(getErrorMessage(error, t('errors.groups')));
      return [];
    } finally {
      setGroupsLoading(false);
    }
  }, [t]);

  const loadMembers = useCallback(async () => {
    if (!selectedGroupName) {
      setMembers([]);
      setMembersTotal(0);
      return [];
    }

    setMembersLoading(true);
    setMembersError('');

    try {
      const offset = memberPagination.pageIndex * memberPagination.pageSize;
      const response = await invoiceApi.getInvoiceAdminGroupMembers(selectedGroupName, {
        limit: memberPagination.pageSize,
        offset,
      });
      const nextMembers = toArray(response, 'members');
      setMembers(nextMembers);
      setMembersTotal(toNumber(response?.total ?? response?.data?.total, nextMembers.length));
      return nextMembers;
    } catch (error) {
      setMembers([]);
      setMembersTotal(0);
      setMembersError(getErrorMessage(error, t('errors.members')));
      return [];
    } finally {
      setMembersLoading(false);
    }
  }, [memberPagination.pageIndex, memberPagination.pageSize, selectedGroupName, t]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    if (!addDialogOpen) return undefined;

    const query = userSearch.trim();
    setUserSearchError('');

    if (query.length < 2) {
      setUserSearchResults([]);
      setUserSearchLoading(false);
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      setUserSearchLoading(true);
      try {
        const response = await invoiceApi.searchInvoiceAdminUsers({
          q: query,
          limit: USER_SEARCH_LIMIT,
          offset: 0,
        });
        if (!active) return;
        setUserSearchResults(toArray(response, 'users'));
      } catch (error) {
        if (!active) return;
        setUserSearchResults([]);
        setUserSearchError(getErrorMessage(error, t('errors.search')));
      } finally {
        if (active) {
          setUserSearchLoading(false);
        }
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [addDialogOpen, t, userSearch]);

  const resetAddDialog = () => {
    setUserSearch('');
    setUserSearchResults([]);
    setUserSearchError('');
    setUserSearchLoading(false);
    setAssigningUserId('');
  };

  const handleAddDialogOpenChange = (open) => {
    setAddDialogOpen(open);
    if (!open) {
      resetAddDialog();
    }
  };

  const handleGroupSelect = (groupName) => {
    setSelectedGroupName(groupName);
    setMemberPagination((current) => ({ ...current, pageIndex: 0 }));
  };

  const handleRefresh = async () => {
    await loadGroups();
    await loadMembers();
  };

  const handleAssignUser = async (user) => {
    const userId = getUserId(user);
    if (!userId || !selectedGroupName) return;

    setAssigningUserId(userId);

    try {
      await invoiceApi.assignInvoiceAdminUserToGroup(userId, selectedGroupName);
      toast.success(
        t('messages.assigned', {
          user: getUserName(user),
          group: selectedGroupName,
        })
      );
      handleAddDialogOpenChange(false);
      await loadGroups();
      await loadMembers();
    } catch (error) {
      toast.error(getErrorMessage(error, t('errors.assign')));
    } finally {
      setAssigningUserId('');
    }
  };

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: 'user',
        header: t('table.user'),
        cell: ({ row }) => {
          const user = row.original;
          return (
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="h-9 w-9">
                <AvatarFallback className="text-xs font-semibold">
                  {getInitials(user)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">{getUserName(user)}</p>
                <p className="truncate text-xs text-muted-foreground">{getUserEmail(user)}</p>
              </div>
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'status',
        header: t('table.status'),
        cell: ({ row }) => (
          <Badge variant="outline" className="capitalize">
            {getUserStatus(row.original)}
          </Badge>
        ),
      }),
      columnHelper.display({
        id: 'groups',
        header: t('table.groups'),
        cell: ({ row }) => {
          const invoiceGroups = getUserGroups(row.original);
          if (invoiceGroups.length === 0) {
            return <span className="text-sm text-muted-foreground">-</span>;
          }

          return (
            <div className="grid justify-items-center">
              <div className="flex max-w-[28rem] flex-wrap justify-center gap-1.5">
                {invoiceGroups.map((group) => (
                  <Badge key={group} variant="secondary" className="max-w-full truncate">
                    {group}
                  </Badge>
                ))}
              </div>
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'created_at',
        header: t('table.createdAt'),
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {row.original?.created_at
              ? new Date(row.original.created_at).toLocaleDateString('en-IN', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })
              : '-'}
          </span>
        ),
      }),
    ],
    [t]
  );

  const table = useReactTable({
    data: members,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    manualPagination: true,
    pageCount: Math.max(1, Math.ceil(membersTotal / memberPagination.pageSize)),
    rowCount: membersTotal,
    state: { pagination: memberPagination },
    onPaginationChange: setMemberPagination,
  });

  const renderMemberRows = () => {
    if (membersLoading) {
      return Array.from({ length: 5 }).map((_, index) => (
        <TableRow key={`member-loading-${index}`}>
          {columns.map((column) => (
            <TableCell key={column.id}>
              <Skeleton className="h-8 w-full" />
            </TableCell>
          ))}
        </TableRow>
      ));
    }

    if (members.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={columns.length} className="h-48">
            <Empty className="border-0 bg-transparent p-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Users className="h-7 w-7" />
                </EmptyMedia>
                <EmptyTitle className="text-lg">{t('members.emptyTitle')}</EmptyTitle>
                <EmptyDescription>{t('members.emptyDescription')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </TableCell>
        </TableRow>
      );
    }

    return table.getRowModel().rows.map((row) => (
      <TableRow key={row.id}>
        {row.getVisibleCells().map((cell) => (
          <TableCell key={cell.id}>
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </TableCell>
        ))}
      </TableRow>
    ));
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={groupsLoading || membersLoading}
          >
            <RefreshCw
              className={cn('mr-2 h-4 w-4', (groupsLoading || membersLoading) && 'animate-spin')}
            />
            {t('actions.refresh')}
          </Button>
        }
      />

      <div className="grid items-stretch gap-6 lg:grid-cols-[19rem,minmax(0,1fr)] xl:grid-cols-[20rem,minmax(0,1fr)]">
        <aside className="min-w-0 self-stretch lg:h-[calc(100svh-12rem)] xl:h-[calc(100svh-11rem)]">
          <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-background">
            <div className="border-b p-4">
              <h2 className="font-semibold text-foreground">{t('groups.title')}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('groups.subtitle')}</p>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {groupsError ? (
                <div className="p-4">
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>{t('groups.loadFailed')}</AlertTitle>
                    <AlertDescription>{groupsError}</AlertDescription>
                  </Alert>
                </div>
              ) : null}

              <div className="space-y-2 p-3">
                {groupsLoading
                  ? Array.from({ length: 4 }).map((_, index) => (
                      <Skeleton key={`group-loading-${index}`} className="h-20 w-full rounded-lg" />
                    ))
                  : groups.map((group) => {
                      const selected = group.name === selectedGroupName;
                      return (
                        <button
                          key={group.name}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => handleGroupSelect(group.name)}
                          className={cn(
                            'w-full rounded-lg border bg-background p-4 text-left transition-colors',
                            'hover:border-primary/60 hover:bg-muted/50',
                            selected && 'border-primary bg-primary/5 shadow-sm'
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2">
                                {group.name === 'ar_admin' ? (
                                  <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                                ) : (
                                  <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
                                )}
                                <p className="truncate font-medium text-foreground">{group.name}</p>
                              </div>
                              {group.description ? (
                                <p className="line-clamp-2 text-xs text-muted-foreground">
                                  {group.description}
                                </p>
                              ) : null}
                            </div>
                            <Badge
                              variant={selected ? 'default' : 'secondary'}
                              className="shrink-0"
                            >
                              {group.member_count}
                            </Badge>
                          </div>
                        </button>
                      );
                    })}
              </div>

              {!groupsLoading && groups.length === 0 && !groupsError ? (
                <div className="p-3 pt-0">
                  <Empty className="border border-dashed bg-transparent p-6">
                    <EmptyHeader>
                      <EmptyTitle className="text-lg">{t('groups.emptyTitle')}</EmptyTitle>
                      <EmptyDescription>{t('groups.emptyDescription')}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </div>
              ) : null}
            </div>
          </div>
        </aside>

        <div className="min-w-0 self-stretch lg:h-[calc(100svh-12rem)] xl:h-[calc(100svh-11rem)]">
          <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-background">
            <div className="flex flex-col gap-4 border-b p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 gap-2">
                  <h2 className="truncate text-xl font-semibold text-foreground">
                    {selectedGroup?.name || t('members.noGroupSelected')}
                  </h2>
                  {selectedGroup?.name === 'ar_admin' ? (
                    <Badge variant="outline" className="gap-1">
                      <ShieldCheck className="h-3 w-3" />
                      {t('groups.arAdmin')}
                    </Badge>
                  ) : null}
                </div>
              </div>
              <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
                <Button
                  onClick={() => setAddDialogOpen(true)}
                  disabled={!selectedGroupName}
                  className="w-full sm:w-auto"
                >
                  <UserPlus className="mr-2 h-4 w-4" />
                  {t('actions.addUser')}
                </Button>
              </div>
            </div>

            {membersError ? (
              <div className="p-4">
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>{t('members.loadFailed')}</AlertTitle>
                  <AlertDescription>{membersError}</AlertDescription>
                </Alert>
              </div>
            ) : null}

            <div className="min-h-0 flex-1 overflow-auto">
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id}>
                      {headerGroup.headers.map((header) => (
                        <TableHead key={header.id}>
                          {header.isPlaceholder
                            ? null
                            : flexRender(header.column.columnDef.header, header.getContext())}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>{renderMemberRows()}</TableBody>
              </Table>
            </div>

            <div className="border-t">
              <DataTablePagination table={table} pageSizeOptions={[10, 20, 50, 100]} />
            </div>
          </div>
        </div>
      </div>

      <Dialog open={addDialogOpen} onOpenChange={handleAddDialogOpenChange}>
        <DialogContent className="max-w-4xl p-0" bodyClassName="flex min-h-0 flex-col">
          <div className="border-b bg-gradient-to-r from-primary/10 via-background to-background px-6 py-5 pr-14">
            <DialogHeader className="space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <DialogTitle>{t('add.title', { group: selectedGroupName })}</DialogTitle>
                  <DialogDescription className="mt-2 max-w-2xl">
                    {t('add.description')}
                  </DialogDescription>
                </div>
                <Badge
                  variant="secondary"
                  className="max-w-[min(18rem,calc(100vw-14rem))] shrink-0 truncate"
                >
                  {selectedGroup?.name || selectedGroupName || t('members.noGroupSelected')}
                </Badge>
              </div>
            </DialogHeader>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 py-5">
            <div className="rounded-xl border bg-background p-4 shadow-sm">
              <label htmlFor="invoice-user-search" className="mb-2 block text-sm font-medium">
                {t('add.searchLabel')}
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="invoice-user-search"
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder={t('add.searchPlaceholder')}
                  className="pl-9"
                  autoComplete="off"
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {t('add.startSearchDescription')}
              </p>
            </div>

            {userSearchError ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>{t('add.searchFailed')}</AlertTitle>
                <AlertDescription>{userSearchError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border bg-muted/20">
              <div className="min-h-0 h-full overflow-y-auto">
                {userSearch.trim().length < 2 ? (
                  <Empty className="h-full min-h-[18rem] border-0 bg-transparent">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Search className="h-7 w-7" />
                      </EmptyMedia>
                      <EmptyTitle className="text-lg">{t('add.startSearchTitle')}</EmptyTitle>
                      <EmptyDescription>{t('add.startSearchDescription')}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : userSearchLoading ? (
                  <div className="space-y-3 p-4">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <Skeleton key={`user-search-loading-${index}`} className="h-16 w-full" />
                    ))}
                  </div>
                ) : userSearchResults.length === 0 ? (
                  <Empty className="h-full min-h-[18rem] border-0 bg-transparent">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Users className="h-7 w-7" />
                      </EmptyMedia>
                      <EmptyTitle className="text-lg">{t('add.noResultsTitle')}</EmptyTitle>
                      <EmptyDescription>{t('add.noResultsDescription')}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="divide-y">
                    {userSearchResults.map((user) => {
                      const userId = getUserId(user);
                      const alreadyMember = isUserInGroup(user, selectedGroupName, memberIds);
                      const assigning = assigningUserId === userId;

                      return (
                        <div
                          key={userId || `${getUserEmail(user)}-${getUserName(user)}`}
                          className="flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between hover:bg-background/60"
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
                          <Button
                            type="button"
                            onClick={() => handleAssignUser(user)}
                            disabled={!userId || alreadyMember || Boolean(assigningUserId)}
                            className="sm:w-36"
                            variant={alreadyMember ? 'outline' : 'default'}
                          >
                            {assigning ? (
                              <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                {t('add.adding')}
                              </>
                            ) : alreadyMember ? (
                              <>
                                <CheckCircle2 className="mr-2 h-4 w-4" />
                                {t('add.alreadyMember')}
                              </>
                            ) : (
                              <>
                                <UserPlus className="mr-2 h-4 w-4" />
                                {t('add.add')}
                              </>
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="border-t bg-background px-6 py-4 sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              {t('invoice-common:common.cancel')} or press Esc to close.
            </p>
            <DialogClose asChild>
              <Button
                type="button"
                variant="secondary"
                className="w-full sm:w-auto rounded-full px-5 font-medium shadow-sm transition-shadow hover:shadow-md"
              >
                {t('invoice-common:common.cancel')}
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
