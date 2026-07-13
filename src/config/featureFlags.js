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

// Manual tool selection is hidden by default — required tools are auto-fetched server-side.
// Re-enable with VITE_ENABLE_DASHBOARD_TOOL_SELECTOR=true when manual selection is needed again.
export const isDashboardToolSelectorEnabled = parseBooleanEnv(
  import.meta.env.VITE_ENABLE_DASHBOARD_TOOL_SELECTOR,
  false
);
