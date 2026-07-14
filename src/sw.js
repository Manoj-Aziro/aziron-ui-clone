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
import {
  cleanupOutdatedCaches,
  precacheAndRoute,
  createHandlerBoundToURL,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';
import { BackgroundSyncPlugin } from 'workbox-background-sync';

// Take control of all clients as soon as the SW activates (matches the
// previous generateSW `clientsClaim: true` option).
self.skipWaiting();
clientsClaim();

// ── Chat session persistence ─────────────────────────────────────────────
const CHAT_SESSIONS_DB_NAME = 'aziron-chat-sessions';
const CHAT_SESSIONS_STORE = 'chatSessions';
const CHAT_SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

let chatSessionsDbPromise = null;

function openChatSessionsDB() {
  if (chatSessionsDbPromise) return chatSessionsDbPromise;

  chatSessionsDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(CHAT_SESSIONS_DB_NAME, 1);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(CHAT_SESSIONS_STORE)) {
        db.createObjectStore(CHAT_SESSIONS_STORE, { keyPath: 'agentId' });
      }
    };

    req.onsuccess = (event) => resolve(event.target.result);
    req.onerror = () => {
      chatSessionsDbPromise = null;
      reject(req.error);
    };
  });

  return chatSessionsDbPromise;
}

async function saveChatSessionRecord(agentId, snapshot) {
  const db = await openChatSessionsDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(CHAT_SESSIONS_STORE, 'readwrite');
    tx.objectStore(CHAT_SESSIONS_STORE).put({
      agentId,
      snapshot,
      lastUpdatedAt: Date.now(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadChatSessionRecord(agentId) {
  const db = await openChatSessionsDB();
  const record = await new Promise((resolve, reject) => {
    const tx = db.transaction(CHAT_SESSIONS_STORE, 'readonly');
    const req = tx.objectStore(CHAT_SESSIONS_STORE).get(agentId);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  if (!record) return null;

  if (Date.now() - record.lastUpdatedAt > CHAT_SESSION_TTL_MS) {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CHAT_SESSIONS_STORE, 'readwrite');
      tx.objectStore(CHAT_SESSIONS_STORE).delete(agentId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return null;
  }

  return record.snapshot;
}

async function clearChatSessionRecords() {
  const db = await openChatSessionsDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(CHAT_SESSIONS_STORE, 'readwrite');
    tx.objectStore(CHAT_SESSIONS_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

self.addEventListener('message', (event) => {
  const { type, payload } = event.data ?? {};

  if (type === 'SAVE_CHAT_SESSION') {
    const { agentId, snapshot } = payload ?? {};
    if (!agentId || !snapshot) return;
    // eslint-disable-next-line no-console
    console.debug('[sw] save request', agentId, snapshot.messages.length);
    event.waitUntil(saveChatSessionRecord(agentId, snapshot));
    return;
  }

  if (type === 'LOAD_CHAT_SESSION') {
    const { agentId } = payload ?? {};
    if (!agentId || !event.ports?.[0]) return;
    // eslint-disable-next-line no-console
    console.debug('[sw] load request', agentId);
    event.waitUntil(
      loadChatSessionRecord(agentId).then((snapshot) => {
        // eslint-disable-next-line no-console
        console.debug('[sw] load result', agentId, snapshot ? 'found' : 'null');
        event.ports[0].postMessage({
          type: 'LOAD_CHAT_SESSION_RESULT',
          payload: { snapshot },
        });
      })
    );
    return;
  }

  if (type === 'CLEAR_CHAT_SESSIONS') {
    // eslint-disable-next-line no-console
    console.debug('[sw] clear request');
    event.waitUntil(clearChatSessionRecords());
  }
});

// Inject the Vite/Rollup-built precache manifest and set up shell caching.
precacheAndRoute(self.__WB_MANIFEST);

// Remove outdated precache entries left by previous SW versions.
cleanupOutdatedCaches();

// Always prefer the network for application documents so a previous service
// worker cannot pin clients to an obsolete HTML shell after a deployment. Keep
// the precached shell only as an offline fallback; nginx handles online deep links.
const offlineNavigationHandler = createHandlerBoundToURL('/index.html');
const navigationHandler = async (options) => {
  try {
    return await fetch(options.event.request, { cache: 'no-store' });
  } catch {
    return offlineNavigationHandler(options);
  }
};
registerRoute(
  new NavigationRoute(navigationHandler, {
    denylist: [/^\/api(?:\/|\?|$)/],
  })
);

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
    request.method === 'POST' && /\/api\/v1\/agents\/[^/]+\/files/.exec(url.pathname),
  new NetworkOnly({ plugins: [uploadSyncPlugin] }),
  'POST'
);
