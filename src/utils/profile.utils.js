export function getDisplayName(authUser) {
  if (authUser?.first_name && authUser?.last_name) {
    return `${authUser.first_name} ${authUser.last_name}`;
  }

  return authUser?.name || 'Admin';
}

export function getInitials(displayName) {
  const safeName = typeof displayName === 'string' ? displayName : '';
  return safeName
    .split(' ')
    .filter(Boolean)
    .map((namePart) => namePart[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function getProfileMeta(authUser) {
  return {
    userTitle: authUser?.role || authUser?.title || '-',
    userLocation: authUser?.location || '-',
    userDepartment: authUser?.department || '-',
    avatarUrl:
      authUser?.avatar ||
      authUser?.avatar_url ||
      authUser?.profile_picture ||
      authUser?.photo_url ||
      '-',
  };
}
