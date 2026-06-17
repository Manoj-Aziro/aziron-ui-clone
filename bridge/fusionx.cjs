// fusionx.cjs — run the FusionX agent locally (ported from aziron-pulse runner.js). Spawns
// code-server with the FusionX VSIX, boots its extension host via a hidden Electron window so
// FusionX creates its node-ipc control socket, connects to it, starts the task, and relays the
// agent's TaskEvents back to the bridge. The LLM runs at FUSIONX_BACKEND_URL/api/v1/search/fusionX
// (bearer = the user's token); file edits land in the local workspace and vite --watch rebuilds.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Wire constants — MUST match @fusionx/ipc (lowercase origins; capitalized silently drop messages).
const IPC = { Ack: 'Ack', TaskEvent: 'TaskEvent', TaskCommand: 'TaskCommand' };
const ORIGIN = { Server: 'server', Client: 'client' };
const CMD = { StartNewTask: 'StartNewTask', SendMessage: 'SendMessage', CancelTask: 'CancelTask' };
const SOCKET_WAIT_S = 90;

function loadIpc() {
  const m = require('node-ipc');
  const ipc = m && m.default ? m.default : m;
  if (ipc && typeof ipc.connectTo === 'function') return ipc;
  if (m && m.IPCModule) return new m.IPCModule();
  return ipc;
}

function connectIPC(socketPath, handlers) {
  const ipc = loadIpc();
  ipc.config.silent = true;
  const id = `aziron-bridge-${crypto.randomBytes(6).toString('hex')}`;
  let clientId;
  ipc.connectTo(id, socketPath, () => {
    const sock = ipc.of[id];
    sock.on('message', (data) => {
      if (!data || typeof data !== 'object' || data.origin !== ORIGIN.Server) return;
      if (data.type === IPC.Ack) {
        clientId = data.data && data.data.clientId;
        handlers.ready && handlers.ready();
      } else if (data.type === IPC.TaskEvent) {
        handlers.taskEvent && handlers.taskEvent(data.data);
      }
    });
    sock.on('disconnect', () => handlers.disconnect && handlers.disconnect());
  });
  return {
    send(command) {
      ipc.of[id] && ipc.of[id].emit('message', { type: IPC.TaskCommand, origin: ORIGIN.Client, clientId, data: command });
    },
    startTask(configuration, text) {
      this.send({ commandName: CMD.StartNewTask, data: { configuration, text } });
    },
    sendMessage(text) {
      this.send({ commandName: CMD.SendMessage, data: { text } });
    },
    cancel() {
      try {
        this.send({ commandName: CMD.CancelTask, data: {} });
      } catch {
        /* ignore */
      }
    },
    close() {
      try {
        ipc.disconnect(id);
      } catch {
        /* ignore */
      }
    },
  };
}

// Disable workspace-trust (else restricted mode silently blocks FusionX activation) + the
// proxy-agent fetch patch (it hangs the agent's first LLM request in a headless ext host).
function writeTrustSettings(userDataDir) {
  fs.mkdirSync(path.join(userDataDir, 'User'), { recursive: true });
  fs.writeFileSync(
    path.join(userDataDir, 'User', 'settings.json'),
    JSON.stringify({
      'security.workspace.trust.enabled': false,
      'telemetry.telemetryLevel': 'off',
      'workbench.startupEditor': 'none',
      'window.confirmBeforeClose': 'never',
      'window.openFoldersInNewWindow': 'off',
      'files.simpleDialog.enable': true,
      'http.proxySupport': 'off',
      'http.fetchAdditionalSupport': false,
      'http.systemCertificates': false,
    })
  );
}

function spawnCodeServer({ codeServerBin, worktree, socketPath, port, userDataDir, extensionsDir, bearerToken, backendUrl }) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE; // code-server is its own Node; must not inherit our node mode
  Object.assign(env, {
    ROO_CODE_IPC_SOCKET_PATH: socketPath,
    TOKEN_BEARER: bearerToken || '',
    FUSIONX_BACKEND_URL: backendUrl || '',
    AZIRON_API_BASE_URL: backendUrl || '',
    PULSE_LOCK_WORKSPACE: '1',
    PULSE_WORKSPACE_ROOT: worktree,
    // Core-side headless auto-approval — without it every tool/command ask parks in taskInteractive
    // (no webview to click) and the agent freezes.
    PULSE_HEADLESS: '1',
  });
  const child = spawn(
    codeServerBin,
    ['--bind-addr', `127.0.0.1:${port}`, '--auth', 'none', '--user-data-dir', userDataDir, '--extensions-dir', extensionsDir, '--disable-telemetry', worktree],
    { env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  child.unref();
  return child;
}

// Boot the ext host via a child Electron process opening a HIDDEN window at the workbench (the
// rendered Chromium client is what triggers FusionX activation). Uses our own Electron binary
// (process.execPath) so no separate browser is bundled.
function bootExtHost({ port, worktree }) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE; // run as Electron (with a window), not Node
  env.CSPORT = String(port);
  env.CSWS = worktree;
  const child = spawn(process.execPath, [path.join(__dirname, 'exthost-window.cjs')], {
    env,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.unref();
  return child;
}

// FusionX agent configuration. apiProvider='anthropic' is the WIRE FORMAT to the Aziron backend
// (which normalizes any upstream LLM to anthropic-marker SSE); the real model is chosen backend-side.
// Full auto-approval + writeDelayMs:0 are REQUIRED for headless convergence.
function buildConfiguration({ llmProvider, llmModel } = {}) {
  return {
    apiProvider: (llmProvider || 'anthropic').trim() || 'anthropic',
    apiModelId: llmModel || '',
    mode: 'dev',
    autoApprovalEnabled: true,
    alwaysAllowReadOnly: true,
    alwaysAllowWrite: true,
    alwaysAllowExecute: true,
    alwaysAllowMcp: true,
    alwaysAllowModeSwitch: true,
    writeDelayMs: 0,
    alwaysAllowWriteProtected: true,
    alwaysAllowSubtasks: true,
    alwaysAllowUpdateTodoList: true,
    alwaysAllowFollowupQuestions: false,
    allowedMaxRequests: 2000,
    allowedMaxCost: 50,
    consecutiveMistakeLimit: 12,
  };
}

// The app-build contract prepended to the first task (+ steers) so the agent builds a REAL app
// against the declarative Go data layer, keeping working memory in ./fusionx/.
function canvasBuildContract(worktree) {
  return (
    `You are building the user's app in the Aziron Canvas workspace at ${worktree} — a real, complete ` +
    `React app, NOT just a dashboard spec.\n\n` +
    `ARCHITECTURE (no per-app server code):\n` +
    `- FRONTEND: write real React under src/ — pages, components, routing, state as needed. Mobile-first ` +
    `responsive; support light + dark (the starter ships Aziron theme tokens).\n` +
    `- BACKEND: declare every data endpoint in canvas.routes.json — { sources: { id: { kind: ` +
    `sample|sql|rest|kb|derived, ... } }, routes: [ { path, source, transform: [...] } ] }. The Go canvas ` +
    `runtime serves each route and runs the transform pipeline (filter/groupby+agg/sort/limit/select/derive). ` +
    `There is NO Node server to write.\n` +
    `- DATA IN REACT: fetch routes with useCanvasRoute(path) from src/lib/useCanvasRoute.js ({ rows, loading, error }). ` +
    `Add a route to canvas.routes.json, then call it.\n` +
    `- CONFIGURED DATA SOURCES: any source listed in .fusionx/sources.json is already connected — copy its ` +
    `connRef verbatim into canvas.routes.json (the runtime resolves credentials server-side).\n\n` +
    `WORKING MEMORY — ./fusionx/: keep PLAN.md / TODO.md / AUDIT.md current as you go.\n` +
    `The app is rebuilt and served automatically on every save — do NOT run dev servers or builds. ` +
    `When the request is done, summarize via attempt_completion.\n\n` +
    `USER REQUEST:\n`
  );
}

// runAgent orchestrates one local FusionX session. Returns a handle: { steer(text), stop(), close() }.
// handlers.onEvent(taskEvent) receives every FusionX TaskEvent; handlers.onReady()/onError(err) fire
// on socket connect / fatal setup failure.
function runAgent(opts, handlers) {
  const {
    worktree,
    codeServerBin,
    extensionsDir,
    userDataDir,
    port,
    socketPath,
    bearerToken,
    backendUrl,
    task,
    llmProvider,
    llmModel,
  } = opts;
  const state = { host: null, browser: null, ipc: null, started: false, cancelled: false };

  (async () => {
    try {
      fs.mkdirSync(userDataDir, { recursive: true });
      try {
        fs.rmSync(socketPath, { force: true });
      } catch {
        /* ignore */
      }
      writeTrustSettings(userDataDir);
      state.host = spawnCodeServer({ codeServerBin, worktree, socketPath, port, userDataDir, extensionsDir, bearerToken, backendUrl });
      // Wait for code-server HTTP, then boot the ext host.
      await waitForHttp(port, 30);
      state.browser = bootExtHost({ port, worktree });
      // Wait for FusionX to create the IPC socket.
      for (let i = 0; i < SOCKET_WAIT_S && !fs.existsSync(socketPath) && !state.cancelled; i += 1) {
        await sleep(1000);
      }
      if (!fs.existsSync(socketPath)) throw new Error('FusionX IPC socket never appeared');

      state.ipc = connectIPC(socketPath, {
        ready: () => {
          if (state.started) return;
          state.started = true;
          handlers.onReady && handlers.onReady();
          const text = canvasBuildContract(worktree) + (task || 'Build the app.');
          state.ipc.startTask(buildConfiguration({ llmProvider, llmModel }), text);
        },
        taskEvent: (ev) => handlers.onEvent && handlers.onEvent(ev),
        disconnect: () => handlers.onDisconnect && handlers.onDisconnect(),
      });
    } catch (err) {
      handlers.onError && handlers.onError(err);
    }
  })();

  return {
    steer(text) {
      if (state.ipc) state.ipc.sendMessage(text);
    },
    stop() {
      state.cancelled = true;
      try {
        state.ipc && state.ipc.cancel();
      } catch {
        /* ignore */
      }
    },
    close() {
      state.cancelled = true;
      try {
        state.ipc && state.ipc.close();
      } catch {
        /* ignore */
      }
      killProc(state.browser);
      killProc(state.host);
    },
  };
}

function killProc(child) {
  if (!child || child.killed) return;
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    try {
      child.kill('SIGKILL');
    } catch {
      /* ignore */
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function waitForHttp(port, tries) {
  const http = require('http');
  return new Promise((resolve, reject) => {
    let n = 0;
    const probe = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/', timeout: 1500 }, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (++n >= tries) return reject(new Error('code-server never came up'));
        setTimeout(probe, 1000);
      });
      req.on('timeout', () => req.destroy());
    };
    probe();
  });
}

module.exports = { runAgent };
