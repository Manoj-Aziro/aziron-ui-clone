export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '0.0.0';
export const APP_BUILD_NUMBER = import.meta.env.VITE_APP_BUILD_NUMBER || 'local';
export const APP_RELEASE =
  import.meta.env.VITE_APP_RELEASE || `v${APP_VERSION}+${APP_BUILD_NUMBER}`;

export const getAppReleaseInfo = () => ({
  version: APP_VERSION,
  buildNumber: APP_BUILD_NUMBER,
  release: APP_RELEASE,
});
