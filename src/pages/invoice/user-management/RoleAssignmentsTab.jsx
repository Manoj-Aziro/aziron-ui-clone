import { flexRender } from '@tanstack/react-table';
import {
  AlertCircle,
  BriefcaseBusiness,
  Building2,
  ChevronsUpDown,
  UserPlus,
  Users,
} from 'lucide-react';

import { TEAM_CATEGORY_OPTIONS } from '@/constants';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';

import { EntityMultiSearchSelect } from './EntityMultiSearchSelect';
import { ROLE_TYPES } from './constants';
import { getInitials, getUserEmail, getUserGroups, getUserName } from './utils';

export function RoleAssignmentsTab({
  t,
  roleCatalogError,
  selectedRoleUser,
  roleCatalogLoading,
  projectRoleOptions,
  selectedProjectIds,
  selectedProjectRoleType,
  customerOptions,
  selectedCustomerId,
  selectedTeamCategory,
  assigningRoleScope,
  roleAssignmentsError,
  roleTable,
  renderRoleRows,
  getRoleLabel,
  isProjectRoleDisabled,
  isCustomerRoleDisabled,
  isBuHeadDisabled,
  onOpenRoleUserDialog,
  onSelectedProjectIdsChange,
  onSelectedProjectRoleTypeChange,
  onSelectedCustomerIdChange,
  onSelectedTeamCategoryChange,
  onAssignProjectRole,
  onAssignCustomerRole,
  onAssignBuHead,
}) {
  const assignmentControlsDisabled =
    !selectedRoleUser || roleCatalogLoading || Boolean(assigningRoleScope);
  const selectedTeamCategoryLabel =
    TEAM_CATEGORY_OPTIONS.find((option) => option.value === selectedTeamCategory)?.label ||
    selectedTeamCategory;

  return (
    <>
      <div className="rounded-lg border bg-background p-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-foreground">{t('roles.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('roles.subtitle')}</p>
        </div>
      </div>

      {roleCatalogError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{t('roles.catalogLoadFailed')}</AlertTitle>
          <AlertDescription>{roleCatalogError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="rounded-lg border bg-background p-5">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-foreground">{t('roles.user.title')}</h3>
              </div>
              <p className="text-sm text-muted-foreground">{t('roles.user.subtitle')}</p>
            </div>

            <Button onClick={onOpenRoleUserDialog} className="w-full shrink-0 sm:w-auto">
              <UserPlus className="mr-2 h-4 w-4" />
              {selectedRoleUser ? t('roles.user.changeAction') : t('roles.user.selectAction')}
            </Button>
          </div>

          <div>
            {selectedRoleUser ? (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 p-3">
                <Avatar className="h-10 w-10">
                  <AvatarFallback className="text-xs font-semibold">
                    {getInitials(selectedRoleUser)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {getUserName(selectedRoleUser)}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {getUserEmail(selectedRoleUser)}
                  </p>
                </div>
                {getUserGroups(selectedRoleUser).length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {getUserGroups(selectedRoleUser).map((group) => (
                      <Badge key={group} variant="secondary">
                        {group}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                {t('roles.user.emptyDescription')}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3 xl:items-stretch">
        <div className="flex h-full flex-col rounded-lg border bg-background p-5">
          <div className="flex h-full flex-col gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <BriefcaseBusiness className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-foreground">{t('roles.cards.project.title')}</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                {t('roles.cards.project.description')}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t('roles.dialog.roleLabel')}</label>
              <Select
                value={selectedProjectRoleType}
                onValueChange={onSelectedProjectRoleTypeChange}
                disabled={assignmentControlsDisabled}
              >
                <SelectTrigger
                  role="combobox"
                  aria-label={t('roles.dialog.roleLabel')}
                  className="disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <SelectValue placeholder={t('roles.dialog.roleLabel')} />
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ROLE_TYPES.pm}>{getRoleLabel(ROLE_TYPES.pm)}</SelectItem>
                  <SelectItem value={ROLE_TYPES.pmo}>{getRoleLabel(ROLE_TYPES.pmo)}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t('roles.context.project')}</label>
              <EntityMultiSearchSelect
                values={selectedProjectIds}
                onValuesChange={onSelectedProjectIdsChange}
                options={projectRoleOptions}
                placeholder={t('roles.context.selectProject')}
                searchPlaceholder={t('roles.context.selectProject')}
                emptyText={t('add.noResultsDescription')}
                disabled={assignmentControlsDisabled}
              />
            </div>

            <Button
              onClick={onAssignProjectRole}
              disabled={isProjectRoleDisabled || assigningRoleScope === 'project'}
              className="mt-auto w-full"
            >
              {assigningRoleScope === 'project' ? (
                t('actions.assignRole')
              ) : (
                <>
                  <UserPlus className="mr-2 h-4 w-4" />
                  {t('roles.cards.project.action')}
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="flex h-full flex-col rounded-lg border bg-background p-5">
          <div className="flex h-full flex-col gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-foreground">{t('roles.cards.customer.title')}</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                {t('roles.cards.customer.description')}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t('roles.context.customer')}</label>
              <EntitySearchSelect
                value={selectedCustomerId}
                onValueChange={onSelectedCustomerIdChange}
                options={customerOptions}
                placeholder={t('roles.context.selectCustomer')}
                searchPlaceholder={t('roles.context.selectCustomer')}
                emptyText={t('add.noResultsDescription')}
                disabled={assignmentControlsDisabled}
                aria-label={t('roles.context.selectCustomer')}
              />
            </div>

            <Button
              onClick={onAssignCustomerRole}
              disabled={isCustomerRoleDisabled || assigningRoleScope === 'customer'}
              className="mt-auto w-full"
            >
              {assigningRoleScope === 'customer' ? (
                t('actions.assignRole')
              ) : (
                <>
                  <UserPlus className="mr-2 h-4 w-4" />
                  {t('roles.cards.customer.action')}
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="flex h-full flex-col rounded-lg border bg-background p-5">
          <div className="flex h-full flex-col gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-foreground">
                  {t('roles.cards.team_category.title')}
                </h3>
              </div>
              <p className="text-sm text-muted-foreground">
                {t('roles.cards.team_category.description')}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t('roles.context.team_category')}</label>
              <Select
                value={selectedTeamCategory}
                onValueChange={onSelectedTeamCategoryChange}
                disabled={assignmentControlsDisabled}
              >
                <SelectTrigger
                  role="combobox"
                  aria-label={t('roles.context.selectTeamCategory')}
                  className="disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <SelectValue>
                    {selectedTeamCategoryLabel || (
                      <span className="text-muted-foreground">
                        {t('roles.context.selectTeamCategory')}
                      </span>
                    )}
                  </SelectValue>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </SelectTrigger>
                <SelectContent>
                  {TEAM_CATEGORY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              onClick={onAssignBuHead}
              disabled={isBuHeadDisabled || assigningRoleScope === 'team_category'}
              className="mt-auto w-full"
            >
              {assigningRoleScope === 'team_category' ? (
                t('actions.assignRole')
              ) : (
                <>
                  <UserPlus className="mr-2 h-4 w-4" />
                  {t('roles.cards.team_category.action')}
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {roleAssignmentsError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{t('roles.assignmentsLoadFailed')}</AlertTitle>
          <AlertDescription>{roleAssignmentsError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="overflow-hidden rounded-lg border bg-background">
        <div className="border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-foreground">{t('roles.table.title')}</h3>
            {selectedRoleUser ? (
              <Badge variant="outline">{getUserName(selectedRoleUser)}</Badge>
            ) : null}
          </div>
        </div>

        <div className="overflow-auto">
          <Table>
            <TableHeader>
              {roleTable.getHeaderGroups().map((headerGroup) => (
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
            <TableBody>{renderRoleRows()}</TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}
