const parseBooleanEnv = (value, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }

  return String(value).toLowerCase() === 'true';
};

// Notifications are disabled by default and can be enabled with VITE_ENABLE_NOTIFICATION_SYSTEM=true
export const isNotificationSystemEnabled = parseBooleanEnv(
  import.meta.env.VITE_ENABLE_NOTIFICATION_SYSTEM,
  false
);
