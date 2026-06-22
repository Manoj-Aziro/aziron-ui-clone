import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BriefcaseBusiness, Loader2, RefreshCw, ShieldCheck, Trash2, Users } from 'lucide-react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';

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
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { cn } from '@/lib/utils';
import * as invoiceApi from '@/services/invoiceApiService';

import { AccessGroupsTab } from './user-management/AccessGroupsTab';
import { ADMIN_TABS, DEFAULT_PAGE_SIZE, ROLE_TYPES } from './user-management/constants';
import { RoleAssignmentsTab } from './user-management/RoleAssignmentsTab';
import { UserSearchDialog } from './user-management/UserSearchDialog';
import { useInvoiceUserSearch } from './user-management/useInvoiceUserSearch';
import {
  formatDate,
  getInitials,
  getUserEmail,
  getUserGroups,
  getUserId,
  getUserName,
  getUserStatus,
  normalizeEntityOption,
  normalizeGroup,
  normalizeRoleAssignment,
  normalizeSearchText,
  pickPreferredGroup,
  toArray,
  toNumber,
} from './user-management/utils';

const columnHelper = createColumnHelper();

export default function InvoiceUserManagement() {
  const { t } = useTranslation(['invoice-users', 'invoice-common']);
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const translate = useCallback((...args) => tRef.current(...args), []);

  const [activeAdminTab, setActiveAdminTab] = useState(ADMIN_TABS.access);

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
  const [assigningUserId, setAssigningUserId] = useState('');
  const [memberRemoval, setMemberRemoval] = useState(null);
  const [removingMemberId, setRemovingMemberId] = useState('');
  const addUserSearch = useInvoiceUserSearch(
    addDialogOpen,
    translate,
    invoiceApi.searchInvoiceAdminUsers
  );

  const [roleCatalogLoading, setRoleCatalogLoading] = useState(false);
  const [roleCatalogLoaded, setRoleCatalogLoaded] = useState(false);
  const [roleCatalogAttempted, setRoleCatalogAttempted] = useState(false);
  const [roleCatalogError, setRoleCatalogError] = useState('');
  const [projectOptions, setProjectOptions] = useState([]);
  const [customerOptions, setCustomerOptions] = useState([]);

  const [selectedRoleUser, setSelectedRoleUser] = useState(null);
  const [roleAssignments, setRoleAssignments] = useState([]);
  const [roleAssignmentsLoading, setRoleAssignmentsLoading] = useState(false);
  const [roleAssignmentsError, setRoleAssignmentsError] = useState('');
  const [removeRoleAssignmentId, setRemoveRoleAssignmentId] = useState('');

  const [roleUserDialogOpen, setRoleUserDialogOpen] = useState(false);
  const roleUserSearch = useInvoiceUserSearch(
    roleUserDialogOpen,
    translate,
    invoiceApi.searchInvoiceAdminUsers
  );

  const [selectedProjectIds, setSelectedProjectIds] = useState([]);
  const [selectedProjectRoleType, setSelectedProjectRoleType] = useState(ROLE_TYPES.pm);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedTeamCategory, setSelectedTeamCategory] = useState('');
  const [assigningRoleScope, setAssigningRoleScope] = useState('');

  const selectedGroup = useMemo(
    () => groups.find((group) => group.name === selectedGroupName) ?? null,
    [groups, selectedGroupName]
  );

  const memberIds = useMemo(() => new Set(members.map(getUserId).filter(Boolean)), [members]);

  const projectLabelById = useMemo(
    () => Object.fromEntries(projectOptions.map((option) => [option.value, option.label])),
    [projectOptions]
  );

  const customerLabelById = useMemo(
    () => Object.fromEntries(customerOptions.map((option) => [option.value, option.label])),
    [customerOptions]
  );

  const getRoleLabel = useCallback((roleType) => t(`roles.roleLabels.${roleType}`, roleType), [t]);

  const roleUserSearchResults = useMemo(() => {
    const query = normalizeSearchText(roleUserSearch.query);
    if (!query) return roleUserSearch.results;

    return roleUserSearch.results.filter((user) =>
      [getUserName(user), getUserEmail(user), getUserId(user)]
        .map(normalizeSearchText)
        .some((value) => value.includes(query))
    );
  }, [roleUserSearch.query, roleUserSearch.results]);

  const getRoleScopeLabel = useCallback(
    (assignment) => {
      if (assignment.entity_type === 'project') {
        return projectLabelById[assignment.entity_id] || assignment.entity_id || '-';
      }
      if (assignment.entity_type === 'customer') {
        return customerLabelById[assignment.entity_id] || assignment.entity_id || '-';
      }
      return assignment.team_category || '-';
    },
    [customerLabelById, projectLabelById]
  );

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
      setGroupsError(getErrorMessage(error, translate('errors.groups')));
      return [];
    } finally {
      setGroupsLoading(false);
    }
  }, [translate]);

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
      setMembersError(getErrorMessage(error, translate('errors.members')));
      return [];
    } finally {
      setMembersLoading(false);
    }
  }, [memberPagination.pageIndex, memberPagination.pageSize, selectedGroupName, translate]);

  const loadRoleCatalog = useCallback(async () => {
    setRoleCatalogLoading(true);
    setRoleCatalogError('');
    setRoleCatalogAttempted(true);

    try {
      const [projectsResponse, customersResponse] = await Promise.all([
        invoiceApi.getProjects(),
        invoiceApi.getCustomers(),
      ]);

      const nextProjects = toArray(projectsResponse, 'projects')
        .map((item) => normalizeEntityOption(item))
        .filter(Boolean)
        .sort((left, right) => left.label.localeCompare(right.label));
      const nextCustomers = toArray(customersResponse, 'customers')
        .map((item) => normalizeEntityOption(item))
        .filter(Boolean)
        .sort((left, right) => left.label.localeCompare(right.label));

      setProjectOptions(nextProjects);
      setCustomerOptions(nextCustomers);
      setRoleCatalogLoaded(true);
      return { projects: nextProjects, customers: nextCustomers };
    } catch (error) {
      setProjectOptions([]);
      setCustomerOptions([]);
      setRoleCatalogLoaded(false);
      setRoleCatalogError(getErrorMessage(error, translate('errors.roleCatalog')));
      return { projects: [], customers: [] };
    } finally {
      setRoleCatalogLoading(false);
    }
  }, [translate]);

  const loadRoleAssignments = useCallback(async () => {
    const roleUserId = getUserId(selectedRoleUser);
    if (!roleUserId) {
      setRoleAssignments([]);
      setRoleAssignmentsError('');
      return [];
    }

    setRoleAssignmentsLoading(true);
    setRoleAssignmentsError('');

    try {
      const response = await invoiceApi.getInvoiceAdminRoleAssignments({
        user_id: roleUserId,
      });
      const nextAssignments = toArray(response, 'assignments')
        .map(normalizeRoleAssignment)
        .filter((assignment) => assignment.id);
      setRoleAssignments(nextAssignments);
      return nextAssignments;
    } catch (error) {
      setRoleAssignments([]);
      setRoleAssignmentsError(getErrorMessage(error, translate('errors.roleAssignments')));
      return [];
    } finally {
      setRoleAssignmentsLoading(false);
    }
  }, [selectedRoleUser, translate]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    if (
      activeAdminTab !== ADMIN_TABS.roles ||
      roleCatalogLoaded ||
      roleCatalogLoading ||
      roleCatalogAttempted
    ) {
      return;
    }
    loadRoleCatalog();
  }, [
    activeAdminTab,
    loadRoleCatalog,
    roleCatalogAttempted,
    roleCatalogLoaded,
    roleCatalogLoading,
  ]);

  useEffect(() => {
    if (activeAdminTab !== ADMIN_TABS.roles) return;
    loadRoleAssignments();
  }, [activeAdminTab, loadRoleAssignments]);

  const handleAddDialogOpenChange = (open) => {
    setAddDialogOpen(open);
    if (!open) {
      addUserSearch.reset();
      setAssigningUserId('');
    }
  };

  const handleRoleUserDialogOpenChange = (open) => {
    setRoleUserDialogOpen(open);
    if (!open) {
      roleUserSearch.reset();
    }
  };

  const handleGroupSelect = (groupName) => {
    setSelectedGroupName(groupName);
    setMemberPagination((current) => ({ ...current, pageIndex: 0 }));
  };

  const handleRefresh = async () => {
    await loadGroups();
    await loadMembers();

    if (activeAdminTab === ADMIN_TABS.roles) {
      await loadRoleCatalog();
      await loadRoleAssignments();
    }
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

  const handleSelectRoleUser = (user) => {
    if (getUserId(user) !== getUserId(selectedRoleUser)) {
      setSelectedProjectIds([]);
      setSelectedCustomerId('');
      setSelectedTeamCategory('');
    }
    setSelectedRoleUser(user);
    handleRoleUserDialogOpenChange(false);
  };

  const isRoleAlreadyAssigned = useCallback(
    ({ roleType, entityType, entityId = '', teamCategory = '' }) =>
      roleAssignments.some(
        (assignment) =>
          assignment.role_type === roleType &&
          assignment.entity_type === entityType &&
          assignment.entity_id === entityId &&
          String(assignment.team_category || '') === String(teamCategory || '')
      ),
    [roleAssignments]
  );

  const selectedAssignableProjectIds = useMemo(
    () =>
      selectedProjectIds.filter(
        (projectId) =>
          !isRoleAlreadyAssigned({
            roleType: selectedProjectRoleType,
            entityType: 'project',
            entityId: projectId,
          })
      ),
    [isRoleAlreadyAssigned, selectedProjectIds, selectedProjectRoleType]
  );

  const projectRoleOptions = useMemo(
    () =>
      projectOptions.map((option) => ({
        ...option,
        disabled:
          Boolean(selectedRoleUser) &&
          isRoleAlreadyAssigned({
            roleType: selectedProjectRoleType,
            entityType: 'project',
            entityId: option.value,
          }),
      })),
    [isRoleAlreadyAssigned, projectOptions, selectedProjectRoleType, selectedRoleUser]
  );

  const handleAssignProjectRole = async () => {
    const roleUserId = getUserId(selectedRoleUser);
    if (!roleUserId || selectedAssignableProjectIds.length === 0 || !selectedProjectRoleType) {
      return;
    }

    setAssigningRoleScope('project');
    try {
      await Promise.all(
        selectedAssignableProjectIds.map((projectId) =>
          invoiceApi.assignInvoiceAdminRole({
            user_id: roleUserId,
            role_type: selectedProjectRoleType,
            entity_type: 'project',
            entity_id: projectId,
          })
        )
      );
      toast.success(
        t('messages.roleAssigned', {
          user: getUserName(selectedRoleUser),
          role: getRoleLabel(selectedProjectRoleType),
        })
      );
      await loadRoleAssignments();
    } catch (error) {
      toast.error(getErrorMessage(error, t('errors.assignRole')));
    } finally {
      setAssigningRoleScope('');
    }
  };

  const handleAssignCustomerRole = async () => {
    const roleUserId = getUserId(selectedRoleUser);
    if (!roleUserId || !selectedCustomerId) return;

    setAssigningRoleScope('customer');
    try {
      await invoiceApi.assignInvoiceAdminRole({
        user_id: roleUserId,
        role_type: ROLE_TYPES.salesPerson,
        entity_type: 'customer',
        entity_id: selectedCustomerId,
      });
      toast.success(
        t('messages.roleAssigned', {
          user: getUserName(selectedRoleUser),
          role: getRoleLabel(ROLE_TYPES.salesPerson),
        })
      );
      await loadRoleAssignments();
    } catch (error) {
      toast.error(getErrorMessage(error, t('errors.assignRole')));
    } finally {
      setAssigningRoleScope('');
    }
  };

  const handleAssignBuHead = async () => {
    const roleUserId = getUserId(selectedRoleUser);
    if (!roleUserId || !selectedTeamCategory) return;

    setAssigningRoleScope('team_category');
    try {
      await invoiceApi.assignInvoiceAdminRole({
        user_id: roleUserId,
        role_type: ROLE_TYPES.buHead,
        entity_type: 'team_category',
        team_category: selectedTeamCategory,
      });
      toast.success(
        t('messages.roleAssigned', {
          user: getUserName(selectedRoleUser),
          role: getRoleLabel(ROLE_TYPES.buHead),
        })
      );
      await loadRoleAssignments();
    } catch (error) {
      toast.error(getErrorMessage(error, t('errors.assignRole')));
    } finally {
      setAssigningRoleScope('');
    }
  };

  const handleRemoveRoleAssignment = useCallback(
    async (assignmentId) => {
      if (!assignmentId) return;

      setRemoveRoleAssignmentId(assignmentId);
      try {
        await invoiceApi.removeInvoiceAdminRoleAssignment(assignmentId);
        toast.success(t('messages.roleRemoved'));
        await loadRoleAssignments();
      } catch (error) {
        toast.error(getErrorMessage(error, t('errors.removeRole')));
      } finally {
        setRemoveRoleAssignmentId('');
      }
    },
    [loadRoleAssignments, t]
  );

  const handleRequestRemoveMember = useCallback(
    (user) => {
      const userId = getUserId(user);
      if (!userId || !selectedGroupName) return;
      setMemberRemoval({ user, groupName: selectedGroupName });
    },
    [selectedGroupName]
  );

  const handleMemberRemovalOpenChange = useCallback(
    (open) => {
      if (!open && !removingMemberId) {
        setMemberRemoval(null);
      }
    },
    [removingMemberId]
  );

  const handleConfirmRemoveMember = useCallback(async () => {
    const user = memberRemoval?.user;
    const groupName = memberRemoval?.groupName;
    const userId = getUserId(user);

    if (!userId || !groupName) return;

    setRemovingMemberId(userId);
    try {
      await invoiceApi.removeInvoiceAdminUserFromGroup(userId, groupName);
      toast.success(
        t('messages.removed', {
          user: getUserName(user),
          group: groupName,
        })
      );
      setMemberRemoval(null);
      await loadGroups();
      await loadMembers();
    } catch (error) {
      toast.error(getErrorMessage(error, t('errors.remove')));
    } finally {
      setRemovingMemberId('');
    }
  }, [loadGroups, loadMembers, memberRemoval, t]);

  const memberColumns = useMemo(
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
            {formatDate(row.original?.created_at)}
          </span>
        ),
      }),
      columnHelper.display({
        id: 'actions',
        header: t('table.actions'),
        cell: ({ row }) => {
          const user = row.original;
          const userId = getUserId(user);
          const isRemoving = removingMemberId === userId;

          return (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleRequestRemoveMember(user)}
              disabled={isRemoving}
              aria-label={t('members.remove.actionForUser', { user: getUserName(user) })}
            >
              {isRemoving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                </>
              )}
            </Button>
          );
        },
      }),
    ],
    [handleRequestRemoveMember, removingMemberId, t]
  );

  const roleAssignmentColumns = useMemo(
    () => [
      columnHelper.display({
        id: 'role',
        header: t('roles.table.role'),
        cell: ({ row }) => (
          <Badge variant="secondary">{getRoleLabel(row.original.role_type)}</Badge>
        ),
      }),
      columnHelper.display({
        id: 'scope',
        header: t('roles.table.scope'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {getRoleScopeLabel(row.original)}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {row.original.entity_type === 'team_category'
                ? row.original.entity_type
                : row.original.entity_id || row.original.entity_type}
            </p>
          </div>
        ),
      }),
      columnHelper.display({
        id: 'assigned_by',
        header: t('roles.table.assignedBy'),
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">{row.original.assigned_by || '-'}</span>
        ),
      }),
      columnHelper.display({
        id: 'assigned_at',
        header: t('roles.table.assignedAt'),
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {formatDate(row.original.assigned_at)}
          </span>
        ),
      }),
      columnHelper.display({
        id: 'actions',
        header: t('roles.table.actions'),
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleRemoveRoleAssignment(row.original.id)}
            disabled={removeRoleAssignmentId === row.original.id}
          >
            {removeRoleAssignmentId === row.original.id ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Trash2 className="mr-2 h-4 w-4" />
                {t('roles.remove.action')}
              </>
            )}
          </Button>
        ),
      }),
    ],
    [getRoleLabel, getRoleScopeLabel, handleRemoveRoleAssignment, removeRoleAssignmentId, t]
  );

  const memberTable = useReactTable({
    data: members,
    columns: memberColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    manualPagination: true,
    pageCount: Math.max(1, Math.ceil(membersTotal / memberPagination.pageSize)),
    rowCount: membersTotal,
    state: { pagination: memberPagination },
    onPaginationChange: setMemberPagination,
  });

  const roleTable = useReactTable({
    data: roleAssignments,
    columns: roleAssignmentColumns,
    getCoreRowModel: getCoreRowModel(),
  });

  const renderMemberRows = () => {
    if (membersLoading) {
      return Array.from({ length: 5 }).map((_, index) => (
        <TableRow key={`member-loading-${index}`}>
          {memberColumns.map((column) => (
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
          <TableCell colSpan={memberColumns.length} className="h-48">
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

    return memberTable.getRowModel().rows.map((row) => (
      <TableRow key={row.id}>
        {row.getVisibleCells().map((cell) => (
          <TableCell key={cell.id}>
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </TableCell>
        ))}
      </TableRow>
    ));
  };

  const renderRoleRows = () => {
    if (roleAssignmentsLoading) {
      return Array.from({ length: 4 }).map((_, index) => (
        <TableRow key={`role-loading-${index}`}>
          {roleAssignmentColumns.map((column) => (
            <TableCell key={column.id}>
              <Skeleton className="h-8 w-full" />
            </TableCell>
          ))}
        </TableRow>
      ));
    }

    if (!selectedRoleUser) {
      return (
        <TableRow>
          <TableCell colSpan={roleAssignmentColumns.length} className="h-48">
            <Empty className="border-0 bg-transparent p-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Users className="h-7 w-7" />
                </EmptyMedia>
                <EmptyTitle className="text-lg">{t('roles.user.emptyTitle')}</EmptyTitle>
                <EmptyDescription>{t('roles.user.emptyDescription')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </TableCell>
        </TableRow>
      );
    }

    if (roleAssignments.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={roleAssignmentColumns.length} className="h-48">
            <Empty className="border-0 bg-transparent p-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <BriefcaseBusiness className="h-7 w-7" />
                </EmptyMedia>
                <EmptyTitle className="text-lg">{t('roles.table.emptyTitle')}</EmptyTitle>
                <EmptyDescription>{t('roles.table.emptyDescription')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </TableCell>
        </TableRow>
      );
    }

    return roleTable.getRowModel().rows.map((row) => (
      <TableRow key={row.id}>
        {row.getVisibleCells().map((cell) => (
          <TableCell key={cell.id}>
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </TableCell>
        ))}
      </TableRow>
    ));
  };

  const isProjectRoleDisabled =
    !selectedRoleUser ||
    selectedProjectIds.length === 0 ||
    selectedAssignableProjectIds.length === 0;

  const isCustomerRoleDisabled =
    !selectedRoleUser ||
    !selectedCustomerId ||
    isRoleAlreadyAssigned({
      roleType: ROLE_TYPES.salesPerson,
      entityType: 'customer',
      entityId: selectedCustomerId,
    });

  const isBuHeadDisabled =
    !selectedRoleUser ||
    !selectedTeamCategory ||
    isRoleAlreadyAssigned({
      roleType: ROLE_TYPES.buHead,
      entityType: 'team_category',
      teamCategory: selectedTeamCategory,
    });

  const memberRemovalUserName = getUserName(memberRemoval?.user);
  const memberRemovalGroupName = memberRemoval?.groupName || selectedGroupName;
  const isRemovingMember = Boolean(removingMemberId);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={
              groupsLoading || membersLoading || roleCatalogLoading || roleAssignmentsLoading
            }
          >
            <RefreshCw
              className={cn(
                'mr-2 h-4 w-4',
                (groupsLoading || membersLoading || roleCatalogLoading || roleAssignmentsLoading) &&
                  'animate-spin'
              )}
            />
            {t('actions.refresh')}
          </Button>
        }
      />

      <Tabs value={activeAdminTab} onValueChange={setActiveAdminTab}>
        <TabsList className="h-auto w-full max-w-md justify-start gap-1.5 rounded-full bg-muted/70 p-1.5 sm:w-fit">
          <TabsTrigger
            value={ADMIN_TABS.access}
            className="flex-1 gap-2 rounded-full px-4 py-2 text-sm font-semibold shadow-none data-[state=inactive]:bg-transparent data-[state=inactive]:text-muted-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm sm:flex-none"
          >
            <Users className="h-4 w-4" />
            {t('tabs.access')}
          </TabsTrigger>
          <TabsTrigger
            value={ADMIN_TABS.roles}
            className="flex-1 gap-2 rounded-full px-4 py-2 text-sm font-semibold shadow-none data-[state=inactive]:bg-transparent data-[state=inactive]:text-muted-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm sm:flex-none"
          >
            <ShieldCheck className="h-4 w-4" />
            {t('tabs.roles')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value={ADMIN_TABS.access} className="space-y-6">
          <AccessGroupsTab
            t={t}
            groups={groups}
            groupsLoading={groupsLoading}
            groupsError={groupsError}
            selectedGroup={selectedGroup}
            selectedGroupName={selectedGroupName}
            membersError={membersError}
            memberTable={memberTable}
            renderMemberRows={renderMemberRows}
            onGroupSelect={handleGroupSelect}
            onAddUser={() => setAddDialogOpen(true)}
          />
        </TabsContent>

        <TabsContent value={ADMIN_TABS.roles} className="space-y-6">
          <RoleAssignmentsTab
            t={t}
            roleCatalogError={roleCatalogError}
            selectedRoleUser={selectedRoleUser}
            roleCatalogLoading={roleCatalogLoading}
            projectRoleOptions={projectRoleOptions}
            selectedProjectIds={selectedProjectIds}
            selectedProjectRoleType={selectedProjectRoleType}
            customerOptions={customerOptions}
            selectedCustomerId={selectedCustomerId}
            selectedTeamCategory={selectedTeamCategory}
            assigningRoleScope={assigningRoleScope}
            roleAssignmentsError={roleAssignmentsError}
            roleTable={roleTable}
            renderRoleRows={renderRoleRows}
            getRoleLabel={getRoleLabel}
            isProjectRoleDisabled={isProjectRoleDisabled}
            isCustomerRoleDisabled={isCustomerRoleDisabled}
            isBuHeadDisabled={isBuHeadDisabled}
            onOpenRoleUserDialog={() => setRoleUserDialogOpen(true)}
            onSelectedProjectIdsChange={setSelectedProjectIds}
            onSelectedProjectRoleTypeChange={setSelectedProjectRoleType}
            onSelectedCustomerIdChange={setSelectedCustomerId}
            onSelectedTeamCategoryChange={setSelectedTeamCategory}
            onAssignProjectRole={handleAssignProjectRole}
            onAssignCustomerRole={handleAssignCustomerRole}
            onAssignBuHead={handleAssignBuHead}
          />
        </TabsContent>
      </Tabs>

      <UserSearchDialog
        open={addDialogOpen}
        onOpenChange={handleAddDialogOpenChange}
        title={t('add.title', { group: selectedGroupName })}
        description={t('add.description')}
        badgeLabel={selectedGroup?.name || selectedGroupName || t('members.noGroupSelected')}
        searchId="invoice-user-search"
        searchLabel={t('add.searchLabel')}
        searchPlaceholder={t('add.searchPlaceholder')}
        searchHelp={t('add.startSearchDescription')}
        query={addUserSearch.query}
        onQueryChange={addUserSearch.setQuery}
        error={addUserSearch.error}
        errorTitle={t('add.searchFailed')}
        loading={addUserSearch.loading}
        results={addUserSearch.results}
        startTitle={t('add.startSearchTitle')}
        startDescription={t('add.startSearchDescription')}
        emptyTitle={t('add.noResultsTitle')}
        emptyDescription={t('add.noResultsDescription')}
        cancelLabel={t('invoice-common:common.cancel')}
        mode="add"
        selectedGroupName={selectedGroupName}
        memberIds={memberIds}
        assigningUserId={assigningUserId}
        onAssignUser={handleAssignUser}
        labels={{
          add: t('add.add'),
          adding: t('add.adding'),
          alreadyMember: t('add.alreadyMember'),
        }}
      />

      <UserSearchDialog
        open={roleUserDialogOpen}
        onOpenChange={handleRoleUserDialogOpenChange}
        title={t('roles.user.dialogTitle')}
        description={t('roles.user.dialogDescription')}
        searchId="invoice-role-user-search"
        searchLabel={t('roles.user.searchLabel')}
        searchPlaceholder={t('roles.user.searchPlaceholder')}
        searchHelp={t('roles.user.searchHelp')}
        query={roleUserSearch.query}
        onQueryChange={roleUserSearch.setQuery}
        error={roleUserSearch.error}
        errorTitle={t('add.searchFailed')}
        loading={roleUserSearch.loading}
        results={roleUserSearchResults}
        startTitle={t('add.startSearchTitle')}
        startDescription={t('roles.user.searchHelp')}
        emptyTitle={t('roles.user.emptySearchTitle')}
        emptyDescription={t('roles.user.emptySearchDescription')}
        cancelLabel={t('invoice-common:common.cancel')}
        mode="select"
        selectedUser={selectedRoleUser}
        onSelectUser={handleSelectRoleUser}
        labels={{
          select: t('roles.user.selectAction'),
          selected: t('roles.user.selectedAction'),
        }}
      />

      <Dialog open={Boolean(memberRemoval)} onOpenChange={handleMemberRemovalOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('members.remove.title')}</DialogTitle>
            <DialogDescription>
              {t('members.remove.description', {
                user: memberRemovalUserName,
                group: memberRemovalGroupName,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6 gap-3 sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMemberRemoval(null)}
              disabled={isRemovingMember}
              className="min-w-28"
            >
              {t('invoice-common:common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmRemoveMember}
              disabled={isRemovingMember}
              className="min-w-36"
            >
              {isRemovingMember ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t('members.remove.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
