import { flexRender } from '@tanstack/react-table';
import { AlertCircle, ShieldCheck, UserPlus, Users } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { DataTablePagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export function AccessGroupsTab({
  t,
  groups,
  groupsLoading,
  groupsError,
  selectedGroup,
  selectedGroupName,
  membersError,
  memberTable,
  renderMemberRows,
  onGroupSelect,
  onAddUser,
}) {
  return (
    <div className="grid items-stretch gap-6 lg:grid-cols-[19rem,minmax(0,1fr)] xl:grid-cols-[20rem,minmax(0,1fr)]">
      <aside className="min-w-0 self-stretch lg:h-[calc(100svh-14rem)] xl:h-[calc(100svh-12rem)]">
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
                        onClick={() => onGroupSelect(group.name)}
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
                          <Badge variant={selected ? 'default' : 'secondary'} className="shrink-0">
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

      <div className="min-w-0 self-stretch lg:h-[calc(100svh-14rem)] xl:h-[calc(100svh-12rem)]">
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
                onClick={onAddUser}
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
                {memberTable.getHeaderGroups().map((headerGroup) => (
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
            <DataTablePagination table={memberTable} pageSizeOptions={[10, 20, 50, 100]} />
          </div>
        </div>
      </div>
    </div>
  );
}
