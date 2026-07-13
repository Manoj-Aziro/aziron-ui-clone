import { Workbox } from 'workbox-window';

export const serviceWorkerUrlForBuild = (buildNumber) =>
  `/sw.js?v=${encodeURIComponent(buildNumber)}`;

export const registerReleaseServiceWorker = async ({
  buildNumber,
  browserWindow = globalThis.window,
} = {}) => {
  const serviceWorker = new Workbox(serviceWorkerUrlForBuild(buildNumber), { scope: '/' });

  serviceWorker.addEventListener('activated', (event) => {
    if (event.isUpdate || event.isExternal) {
      browserWindow?.location.reload();
    }
  });

  try {
    return await serviceWorker.register({ immediate: true });
  } catch (error) {
    console.error('Failed to register the service worker:', error);
    return undefined;
  }
};
