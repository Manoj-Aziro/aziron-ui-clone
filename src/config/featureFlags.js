const parseBooleanEnv = (value, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }

  return String(value).toLowerCase() !== 'false';
};

// Notifications are enabled by default and can be disabled with VITE_ENABLE_NOTIFICATION_SYSTEM=false
export const isNotificationSystemEnabled = parseBooleanEnv(
  import.meta.env.VITE_ENABLE_NOTIFICATION_SYSTEM,
  false
);
