import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  BriefcaseBusiness,
  Building2,
  ChevronsUpDown,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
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

import { TEAM_CATEGORY_OPTIONS } from '@/constants';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { DataTablePagination } from '@/components/ui/pagination';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { cn } from '@/lib/utils';
import * as invoiceApi from '@/services/invoiceApiService';

const columnHelper = createColumnHelper();
const DEFAULT_PAGE_SIZE = 20;
const USER_SEARCH_LIMIT = 20;
const ADMIN_TABS = {
  access: 'access',
  roles: 'roles',
};
const ROLE_TYPES = {
  pm: 'pm',
  pmo: 'pmo',
  salesPerson: 'sales_person',
  buHead: 'bu_head',
};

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

const normalizeSearchText = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

const formatDate = (value) => {
  if (!value) return '-';

  try {
    return new Date(value).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '-';
  }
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

const normalizeEntityOption = (item, config = {}) => {
  const value = String(item?.id ?? item?.value ?? '').trim();
  if (!value) return null;

  const label = String(item?.name ?? item?.label ?? item?.project_code ?? value).trim() || value;
  const keywords = [item?.project_code, item?.customer_code, item?.email]
    .filter(Boolean)
    .map((entry) => String(entry));

  return { value, label, keywords, raw: item, ...config };
};

const normalizeRoleAssignment = (assignment) => ({
  id: String(assignment?.id ?? assignment?.assignment_id ?? '').trim(),
  user_id: String(assignment?.user_id ?? assignment?.user?.id ?? '').trim(),
  user_email: assignment?.user_email ?? assignment?.email ?? assignment?.user?.email ?? '-',
  role_type: String(assignment?.role_type ?? '').trim(),
  entity_type: String(assignment?.entity_type ?? '').trim(),
  entity_id: assignment?.entity_id ? String(assignment.entity_id).trim() : '',
  team_category: assignment?.team_category ?? '',
  assigned_by: assignment?.assigned_by ?? '-',
  assigned_at: assignment?.assigned_at ?? '',
});

const pickPreferredGroup = (groups) =>
  groups.find((group) => group.name === 'ar_admin')?.name ?? groups[0]?.name ?? '';

const getUserId = (user) => String(user?.id ?? user?.user_id ?? user?.uuid ?? '').trim();

const getUserName = (user) => {
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim();
  return (
    user?.username || user?.name || fullName || user?.email || getUserId(user) || 'Unknown user'
  );
};

const getUserEmail = (user) => user?.email || user?.mail || user?.user_email || '-';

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

function EntityMultiSearchSelect({
  values = [],
  onValuesChange,
  options = [],
  placeholder = 'Select options',
  searchPlaceholder = 'Search...',
  emptyText = 'No options found',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selectedValues = Array.isArray(values) ? values : [];
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const selectedOptions = useMemo(
    () => options.filter((option) => selectedSet.has(option.value)),
    [options, selectedSet]
  );

  const selectedLabel = useMemo(() => {
    if (selectedOptions.length === 0) return placeholder;
    return selectedOptions.map((option) => option.label).join(', ');
  }, [placeholder, selectedOptions]);

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return options;

    return options.filter((option) => {
      const haystack = [
        option.label,
        option.value,
        ...(Array.isArray(option.keywords) ? option.keywords : []),
      ]
        .map(normalizeSearchText)
        .join(' ');

      return haystack.includes(normalizedQuery);
    });
  }, [options, query]);

  const handleOpenChange = (nextOpen) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  };

  const handleToggleValue = (nextValue) => {
    const nextSelected = new Set(selectedValues);
    if (nextSelected.has(nextValue)) {
      nextSelected.delete(nextValue);
    } else {
      nextSelected.add(nextValue);
    }
    onValuesChange?.(Array.from(nextSelected));
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            'disabled:cursor-not-allowed disabled:opacity-50'
          )}
        >
          <span
            className={cn(
              'truncate text-left',
              selectedOptions.length === 0 && 'text-muted-foreground'
            )}
          >
            {selectedLabel}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
        <div className="border-b p-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 pl-8"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-2" role="listbox" aria-multiselectable="true">
          {filteredOptions.length === 0 ? (
            <div className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyText}</div>
          ) : (
            <div className="space-y-1">
              {filteredOptions.map((option) => {
                const selected = selectedSet.has(option.value);

                return (
                  <label
                    key={`${option.value}-${option.label}`}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2 hover:bg-muted',
                      option.disabled && 'pointer-events-none opacity-50'
                    )}
                  >
                    <Checkbox
                      checked={selected}
                      disabled={option.disabled}
                      onCheckedChange={() => handleToggleValue(option.value)}
                    />
                    <span className="truncate text-sm">{option.label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function InvoiceUserManagement() {
  const { t } = useTranslation(['invoice-users', 'invoice-common']);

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
  const [userSearch, setUserSearch] = useState('');
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [userSearchError, setUserSearchError] = useState('');
  const [assigningUserId, setAssigningUserId] = useState('');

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
  const [roleUserSearch, setRoleUserSearch] = useState('');
  const [roleUserSearchResults, setRoleUserSearchResults] = useState([]);
  const [roleUserSearchLoading, setRoleUserSearchLoading] = useState(false);
  const [roleUserSearchError, setRoleUserSearchError] = useState('');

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
      setRoleCatalogError(getErrorMessage(error, t('errors.roleCatalog')));
      return { projects: [], customers: [] };
    } finally {
      setRoleCatalogLoading(false);
    }
  }, [t]);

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
      setRoleAssignmentsError(getErrorMessage(error, t('errors.roleAssignments')));
      return [];
    } finally {
      setRoleAssignmentsLoading(false);
    }
  }, [selectedRoleUser, t]);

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

  useEffect(() => {
    if (!roleUserDialogOpen) return undefined;

    const query = roleUserSearch.trim();
    setRoleUserSearchError('');

    if (query.length < 2) {
      setRoleUserSearchResults([]);
      setRoleUserSearchLoading(false);
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      setRoleUserSearchLoading(true);
      try {
        const response = await invoiceApi.searchInvoiceAdminUsers({
          q: query,
          limit: USER_SEARCH_LIMIT,
          offset: 0,
        });
        if (!active) return;
        setRoleUserSearchResults(toArray(response, 'users'));
      } catch (error) {
        if (!active) return;
        setRoleUserSearchResults([]);
        setRoleUserSearchError(getErrorMessage(error, t('errors.search')));
      } finally {
        if (active) {
          setRoleUserSearchLoading(false);
        }
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [roleUserDialogOpen, roleUserSearch, t]);

  const resetAddDialog = () => {
    setUserSearch('');
    setUserSearchResults([]);
    setUserSearchError('');
    setUserSearchLoading(false);
    setAssigningUserId('');
  };

  const resetRoleUserDialog = () => {
    setRoleUserSearch('');
    setRoleUserSearchResults([]);
    setRoleUserSearchError('');
    setRoleUserSearchLoading(false);
  };

  const handleAddDialogOpenChange = (open) => {
    setAddDialogOpen(open);
    if (!open) {
      resetAddDialog();
    }
  };

  const handleRoleUserDialogOpenChange = (open) => {
    setRoleUserDialogOpen(open);
    if (!open) {
      resetRoleUserDialog();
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

  const handleRemoveRoleAssignment = async (assignmentId) => {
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
  };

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
    ],
    [t]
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
    [getRoleLabel, getRoleScopeLabel, removeRoleAssignmentId, t]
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
                          <Skeleton
                            key={`group-loading-${index}`}
                            className="h-20 w-full rounded-lg"
                          />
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
                                    <p className="truncate font-medium text-foreground">
                                      {group.name}
                                    </p>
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
        </TabsContent>

        <TabsContent value={ADMIN_TABS.roles} className="space-y-6">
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

                <Button
                  onClick={() => setRoleUserDialogOpen(true)}
                  className="w-full shrink-0 sm:w-auto"
                >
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
                    <h3 className="font-semibold text-foreground">
                      {t('roles.cards.project.title')}
                    </h3>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {t('roles.cards.project.description')}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">{t('roles.dialog.roleLabel')}</label>
                  <Select
                    value={selectedProjectRoleType}
                    onValueChange={setSelectedProjectRoleType}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('roles.dialog.roleLabel')} />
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
                    onValuesChange={setSelectedProjectIds}
                    options={projectRoleOptions}
                    placeholder={t('roles.context.selectProject')}
                    searchPlaceholder={t('roles.context.selectProject')}
                    emptyText={t('add.noResultsDescription')}
                    disabled={roleCatalogLoading}
                  />
                </div>

                <Button
                  onClick={handleAssignProjectRole}
                  disabled={isProjectRoleDisabled || assigningRoleScope === 'project'}
                  className="mt-auto w-full"
                >
                  {assigningRoleScope === 'project' ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t('actions.assignRole')}
                    </>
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
                    <h3 className="font-semibold text-foreground">
                      {t('roles.cards.customer.title')}
                    </h3>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {t('roles.cards.customer.description')}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">{t('roles.context.customer')}</label>
                  <EntitySearchSelect
                    value={selectedCustomerId}
                    onValueChange={setSelectedCustomerId}
                    options={customerOptions}
                    placeholder={t('roles.context.selectCustomer')}
                    searchPlaceholder={t('roles.context.selectCustomer')}
                    emptyText={t('add.noResultsDescription')}
                    disabled={roleCatalogLoading}
                  />
                </div>

                <Button
                  onClick={handleAssignCustomerRole}
                  disabled={isCustomerRoleDisabled || assigningRoleScope === 'customer'}
                  className="mt-auto w-full"
                >
                  {assigningRoleScope === 'customer' ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t('actions.assignRole')}
                    </>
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
                  <Select value={selectedTeamCategory} onValueChange={setSelectedTeamCategory}>
                    <SelectTrigger>
                      <SelectValue placeholder={t('roles.context.selectTeamCategory')} />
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
                  onClick={handleAssignBuHead}
                  disabled={isBuHeadDisabled || assigningRoleScope === 'team_category'}
                  className="mt-auto w-full"
                >
                  {assigningRoleScope === 'team_category' ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t('actions.assignRole')}
                    </>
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
        </TabsContent>
      </Tabs>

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
              <div className="h-full min-h-0 overflow-y-auto">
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
                className="w-full rounded-full px-5 font-medium shadow-sm transition-shadow hover:shadow-md sm:w-auto"
              >
                {t('invoice-common:common.cancel')}
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={roleUserDialogOpen} onOpenChange={handleRoleUserDialogOpenChange}>
        <DialogContent className="max-w-4xl p-0" bodyClassName="flex min-h-0 flex-col">
          <div className="border-b bg-gradient-to-r from-primary/10 via-background to-background px-6 py-5 pr-14">
            <DialogHeader className="space-y-3">
              <DialogTitle>{t('roles.user.dialogTitle')}</DialogTitle>
              <DialogDescription className="mt-2 max-w-2xl">
                {t('roles.user.dialogDescription')}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 py-5">
            <div className="rounded-xl border bg-background p-4 shadow-sm">
              <label htmlFor="invoice-role-user-search" className="mb-2 block text-sm font-medium">
                {t('roles.user.searchLabel')}
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="invoice-role-user-search"
                  value={roleUserSearch}
                  onChange={(event) => setRoleUserSearch(event.target.value)}
                  placeholder={t('roles.user.searchPlaceholder')}
                  className="pl-9"
                  autoComplete="off"
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{t('roles.user.searchHelp')}</p>
            </div>

            {roleUserSearchError ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>{t('add.searchFailed')}</AlertTitle>
                <AlertDescription>{roleUserSearchError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border bg-muted/20">
              <div className="h-full min-h-0 overflow-y-auto">
                {roleUserSearch.trim().length < 2 ? (
                  <Empty className="h-full min-h-[18rem] border-0 bg-transparent">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Search className="h-7 w-7" />
                      </EmptyMedia>
                      <EmptyTitle className="text-lg">{t('add.startSearchTitle')}</EmptyTitle>
                      <EmptyDescription>{t('roles.user.searchHelp')}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : roleUserSearchLoading ? (
                  <div className="space-y-3 p-4">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <Skeleton key={`role-user-search-loading-${index}`} className="h-16 w-full" />
                    ))}
                  </div>
                ) : roleUserSearchResults.length === 0 ? (
                  <Empty className="h-full min-h-[18rem] border-0 bg-transparent">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Users className="h-7 w-7" />
                      </EmptyMedia>
                      <EmptyTitle className="text-lg">
                        {t('roles.user.emptySearchTitle')}
                      </EmptyTitle>
                      <EmptyDescription>{t('roles.user.emptySearchDescription')}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="divide-y">
                    {roleUserSearchResults.map((user) => {
                      const userId = getUserId(user);
                      const selected = getUserId(selectedRoleUser) === userId;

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
                          <Button
                            type="button"
                            onClick={() => handleSelectRoleUser(user)}
                            className="sm:w-36"
                            variant={selected ? 'outline' : 'default'}
                          >
                            {selected ? (
                              <>
                                <CheckCircle2 className="mr-2 h-4 w-4" />
                                {t('roles.user.selectedAction')}
                              </>
                            ) : (
                              <>
                                <Users className="mr-2 h-4 w-4" />
                                {t('roles.user.selectAction')}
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
                className="w-full rounded-full px-5 font-medium shadow-sm transition-shadow hover:shadow-md sm:w-auto"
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
