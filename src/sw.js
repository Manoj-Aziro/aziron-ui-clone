/**
 * Aziron Service Worker
 *
 * Strategy: injectManifest — vite-plugin-pwa injects the precache manifest
 * at build time (self.__WB_MANIFEST). At runtime this file is processed by
 * workbox-precaching to provide shell caching, and by workbox-background-sync
 * to replay any agent file-upload requests that were interrupted when the user
 * navigated away or closed the tab.
 */

import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';
import { BackgroundSyncPlugin } from 'workbox-background-sync';

// Take control of all clients as soon as the SW activates (matches the
// previous generateSW `clientsClaim: true` option).
self.skipWaiting();
clientsClaim();

// Inject the Vite/Rollup-built precache manifest and set up shell caching.
precacheAndRoute(self.__WB_MANIFEST);

// Remove outdated precache entries left by previous SW versions.
cleanupOutdatedCaches();

// VMS SSO bridge URLs must come from the network. Serving an older cached
// app shell here can render the SPA 404 before the handoff route is available.
registerRoute(
  ({ url, request }) =>
    request.mode === 'navigate' &&
    (url.pathname === '/sso/handoff' || url.pathname === '/sso/logout'),
  new NetworkOnly()
);

// SPA navigation fallback — serve index.html for all document requests so
// that deep links work even when the asset hasn't been separately cached.
const navigationHandler = createHandlerBoundToURL('/index.html');
registerRoute(new NavigationRoute(navigationHandler));

// ── Background Sync for agent file uploads ────────────────────────────────
//
// When a POST to the agent upload endpoint fails because the network is down
// or the user switched away from the tab, the request is stored in the
// "agent-upload-queue" and automatically replayed once connectivity returns
// (or the next time the SW wakes up).
//
// The IDB-backed rehydration in useAgentUploadRehydration.js handles the
// Redux-state side; this queue is the network-level safety net.
const uploadSyncPlugin = new BackgroundSyncPlugin('agent-upload-queue', {
  maxRetentionTime: 24 * 60, // retry for up to 24 hours (in minutes)
});

registerRoute(
  ({ url, request }) =>
    request.method === 'POST' &&
    url.pathname.match(/\/api\/v1\/agents\/[^/]+\/files/),
  new NetworkOnly({ plugins: [uploadSyncPlugin] }),
  'POST'
);
