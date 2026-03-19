const trimToString = (value) => (typeof value === 'string' ? value.trim() : '');

export const formatValue = (value) => (value ? value : '--');

export const getInitials = ({ firstName, lastName, username, email }) => {
  const initials = [firstName, lastName]
    .map((name) => trimToString(name))
    .filter((name) => name.length > 0)
    .map((name) => name[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (initials) {
    return initials;
  }

  const trimmedUsername = trimToString(username);
  if (trimmedUsername.length > 0) {
    return trimmedUsername.slice(0, 2).toUpperCase();
  }

  const trimmedEmail = trimToString(email);
  if (trimmedEmail.length > 0) {
    return trimmedEmail[0].toUpperCase();
  }

  return 'U';
};
