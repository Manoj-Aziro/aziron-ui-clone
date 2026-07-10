/**
 * Main-thread bridge for Service Worker chat session persistence.
 *
 * The Service Worker owns an IndexedDB (`aziron-chat-sessions`) where the
 * latest chat snapshot per agent/flow is stored. This module wraps the
 * `postMessage` calls with promise-based helpers so Redux middleware and
 * thunks can interact with it like a normal async API.
 */

const SAVE_TYPE = 'SAVE_CHAT_SESSION';
const LOAD_TYPE = 'LOAD_CHAT_SESSION';
const CLEAR_TYPE = 'CLEAR_CHAT_SESSIONS';

function getController() {
  return typeof navigator !== 'undefined' ? navigator.serviceWorker?.controller : null;
}

function isSupported() {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

/**
 * Wait (briefly) for the service worker to take control of the page.
 * Returns the controller or null if none appears within the timeout.
 */
function waitForController(timeoutMs = 3000) {
  return new Promise((resolve) => {
    const controller = getController();
    if (controller) {
      resolve(controller);
      return;
    }

    if (!isSupported()) {
      resolve(null);
      return;
    }

    const timeoutId = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);

    const onControllerChange = () => {
      cleanup();
      resolve(getController());
    };

    const cleanup = () => {
      clearTimeout(timeoutId);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
  });
}

const pendingMessages = [];
let isFlushing = false;

async function flushPendingMessages() {
  if (isFlushing || pendingMessages.length === 0) return;
  isFlushing = true;

  while (pendingMessages.length > 0) {
    const message = pendingMessages.shift();
    const controller = await waitForController();
    if (!controller) {
      // Put the message back if no controller became available and stop flushing;
      // a later action will retry.
      pendingMessages.unshift(message);
      break;
    }
    controller.postMessage(message);
  }

  isFlushing = false;
}

function postMessageToController(message) {
  const controller = getController();
  if (controller) {
    controller.postMessage(message);
    return;
  }

  pendingMessages.push(message);
  flushPendingMessages();
}

export async function saveChatSessionToSW(agentId, snapshot) {
  if (!agentId || !snapshot) return;

  if (!isSupported()) {
    return;
  }

  // eslint-disable-next-line no-console
  console.debug(
    '[chatSessionBridge] save',
    agentId,
    snapshot.messages.length,
    'controller?',
    !!getController()
  );

  postMessageToController({
    type: SAVE_TYPE,
    payload: { agentId, snapshot },
  });
}

export async function loadChatSessionFromSW(agentId) {
  if (!agentId || !isSupported()) return null;

  // eslint-disable-next-line no-console
  console.debug('[chatSessionBridge] load', agentId, 'controller?', !!getController());

  const controller = await waitForController();
  if (!controller) {
    // eslint-disable-next-line no-console
    console.debug('[chatSessionBridge] no controller, returning null');
    return null;
  }

  return new Promise((resolve) => {
    const channel = new window.MessageChannel();

    channel.port1.onmessage = (event) => {
      const { type, payload } = event.data ?? {};
      if (type === 'LOAD_CHAT_SESSION_RESULT') {
        resolve(payload?.snapshot ?? null);
      }
    };

    channel.port1.onmessageerror = () => {
      resolve(null);
    };

    controller.postMessage(
      {
        type: LOAD_TYPE,
        payload: { agentId },
      },
      [channel.port2]
    );
  });
}

export async function clearChatSessionsFromSW() {
  if (!isSupported()) return;

  postMessageToController({ type: CLEAR_TYPE });
}
