export const toArray = (payload, key) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.[key])) return payload[key];
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.[key])) return payload.data[key];
  return [];
};

export const toNumber = (value, fallback = 0) => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};

export const normalizeSearchText = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

export const formatDate = (value) => {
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

export const normalizeGroup = (group) => {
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

export const normalizeEntityOption = (item, config = {}) => {
  const value = String(item?.id ?? item?.value ?? '').trim();
  if (!value) return null;

  const label = String(item?.name ?? item?.label ?? item?.project_code ?? value).trim() || value;
  const keywords = [item?.project_code, item?.customer_code, item?.email]
    .filter(Boolean)
    .map((entry) => String(entry));

  return { value, label, keywords, raw: item, ...config };
};

export const normalizeRecipientAssignment = (assignment) => ({
  id: String(assignment?.id ?? assignment?.recipient_id ?? assignment?.assignment_id ?? '').trim(),
  user_id: String(assignment?.user_id ?? assignment?.user?.id ?? '').trim(),
  user_email: assignment?.user_email ?? assignment?.email ?? assignment?.user?.email ?? '-',
  recipient_type: String(assignment?.recipient_type ?? assignment?.role_type ?? '').trim(),
  entity_type: String(assignment?.entity_type ?? '').trim(),
  entity_id: assignment?.entity_id ? String(assignment.entity_id).trim() : '',
  entity_name: assignment?.entity_name ? String(assignment.entity_name).trim() : '',
  team_category: assignment?.team_category ?? '',
  assigned_by: assignment?.assigned_by ?? '-',
  assigned_at: assignment?.assigned_at ?? '',
});

export const pickPreferredGroup = (groups) =>
  groups.find((group) => group.name === 'ar_admin')?.name ?? groups[0]?.name ?? '';

export const getUserId = (user) => String(user?.id ?? user?.user_id ?? user?.uuid ?? '').trim();

export const getUserName = (user) => {
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim();
  return (
    user?.username || user?.name || fullName || user?.email || getUserId(user) || 'Unknown user'
  );
};

export const getUserEmail = (user) => user?.email || user?.mail || user?.user_email || '-';

export const getUserStatus = (user) => user?.status || user?.state || '-';

const normalizeGroupAccessKey = (group) => {
  if (typeof group === 'string') return group.trim();
  return String(group?.name ?? group?.code ?? group?.slug ?? '').trim();
};

export const getUserGroups = (user) => {
  const groups = Array.isArray(user?.invoice_groups)
    ? user.invoice_groups
    : Array.isArray(user?.groups)
      ? user.groups
      : [];

  return groups.map(normalizeGroupAccessKey).filter(Boolean);
};

export const getInitials = (user) => {
  const name = getUserName(user);
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2);
  return (parts.map((part) => part[0]).join('') || 'U').toUpperCase();
};

export const isUserInGroup = (user, groupName, memberIds) => {
  const userId = getUserId(user);
  if (userId && memberIds.has(userId)) return true;
  const selectedAccessKey = String(groupName || '')
    .trim()
    .toLowerCase();
  return getUserGroups(user).some((group) => group.toLowerCase() === selectedAccessKey);
};
