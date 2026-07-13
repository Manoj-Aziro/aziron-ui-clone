/* global __dirname, URL, Response, process */

const { app, BrowserWindow, session, protocol, net } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const { spawn } = require("child_process");
const netSocket = require("net");

// ── Local-workspace bridge ──────────────────────────────────────────────────
// A Node sidecar that serves the Canvas Studio session contract on 127.0.0.1 and proxies
// everything else to the real backend (AZIRON_DESKTOP_UPSTREAM). The renderer's
// getBackendBaseUrl() reads this via window.electronAPI.backendUrl (preload reads --backend-url).
let bridgeProc = null;
let bridgeBackendUrl = "";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = netSocket.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function startBridge() {
  const port = await getFreePort();
  const upstream = process.env.AZIRON_DESKTOP_UPSTREAM || "";
  // Canvas starter: bundled at bridge/starter in a packaged app; AZIRON_CANVAS_STARTER overrides
  // for dev (point it at the aziron-canvas repo). canvas-runtime is bundled at bridge/bin.
  const starter = process.env.AZIRON_CANVAS_STARTER || path.join(__dirname, "..", "bridge", "starter");
  const runtimeBin = path.join(__dirname, "..", "bridge", "bin", "canvas-runtime");
  // FusionX agent (P3): code-server binary + the extensions dir with the FusionX VSIX. Bundled in a
  // packaged app; AZIRON_CODE_SERVER_BIN / AZIRON_FUSIONX_EXT_DIR override for dev. If either is
  // missing, the bridge falls back to P2 (seed/build/serve only, no agent).
  const codeServerBin = process.env.CODE_SERVER_BIN || path.join(__dirname, "..", "bridge", "bin", "code-server");
  const fusionxExtDir = process.env.FUSIONX_EXT_DIR || path.join(__dirname, "..", "bridge", "fusionx-ext");
  // ELECTRON_RUN_AS_NODE makes the bundled Electron binary run the .cjs as plain Node — no
  // separate Node install required, in dev or packaged.
  bridgeProc = spawn(
    process.execPath,
    [
      path.join(__dirname, "..", "bridge", "server.cjs"),
      "--port", String(port),
      "--upstream", upstream,
      "--userdata", app.getPath("userData"),
      "--starter", starter,
      "--runtime-bin", runtimeBin,
      "--code-server-bin", codeServerBin,
      "--fusionx-ext-dir", fusionxExtDir,
    ],
    { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, stdio: ["ignore", "pipe", "pipe"] }
  );
  bridgeProc.stdout.on("data", (d) => process.stdout.write(`[bridge] ${d}`));
  bridgeProc.stderr.on("data", (d) => process.stderr.write(`[bridge:err] ${d}`));
  bridgeProc.on("exit", (code) => {
    if (code) process.stderr.write(`[bridge] exited code=${code}\n`);
    bridgeProc = null;
  });
  bridgeBackendUrl = `http://127.0.0.1:${port}`;
  return bridgeBackendUrl;
}

function stopBridge() {
  if (bridgeProc) {
    try {
      bridgeProc.kill();
    } catch {
      /* already gone */
    }
    bridgeProc = null;
  }
}

// Register a custom scheme that behaves like a real (secure) origin. Loading the
// renderer from file:// gives an opaque/null origin, which Chromium denies module
// workers, WASM and service workers — that's why the PDF.js worker fails to start
// in the packaged app ("Failed to load PDF."). Serving dist/ over app:// gives a
// proper origin where all of those work, matching the hosted web build.
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

const APP_ORIGIN = "app://bundle";

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    icon: path.join(__dirname, "Aziron-logo.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      // preload.cjs reads --backend-url and exposes it as window.electronAPI.backendUrl so the
      // renderer routes its API calls through the local bridge (and canvas sessions run locally).
      preload: path.join(__dirname, "preload.cjs"),
      additionalArguments: bridgeBackendUrl ? [`--backend-url=${bridgeBackendUrl}`] : [],
    },
  });

  if (!app.isPackaged) {
    win.loadURL("http://localhost:3000");
  } else {
    win.loadURL(`${APP_ORIGIN}/index.html`);
  }

  // DevTools stays closed on launch. Toggle it only with Ctrl+F12
  // (Cmd+F12 on macOS).
  win.webContents.on("before-input-event", (event, input) => {
    const isToggle = (input.control || input.meta) && input.key === "F12";
    if (isToggle) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  // Diagnostics: surface what the renderer is doing in the main log (a stuck loader / uncaught
  // bootstrap error is otherwise invisible). Gated on AZIRON_DESKTOP_DEBUG so it's dev-only noise.
  if (process.env.AZIRON_DESKTOP_DEBUG) {
    const LEVEL = ["log", "warn", "ERROR", "info"];
    win.webContents.on("console-message", (_e, level, message, line, source) => {
      process.stdout.write(`[renderer:${LEVEL[level] || level}] ${message}  (${source}:${line})\n`);
    });
    win.webContents.on("did-fail-load", (_e, code, desc, url) =>
      process.stderr.write(`[renderer] did-fail-load ${code} ${desc} ${url}\n`)
    );
    win.webContents.on("render-process-gone", (_e, details) =>
      process.stderr.write(`[renderer] process-gone reason=${details.reason} exit=${details.exitCode}\n`)
    );
    win.on("unresponsive", () => process.stderr.write("[renderer] window UNRESPONSIVE\n"));
    win.on("responsive", () => process.stdout.write("[renderer] window responsive again\n"));
  }
}

function registerAppProtocol() {
  const distRoot = path.join(__dirname, "..", "dist");

  protocol.handle("app", async (request) => {
    const { pathname } = new URL(request.url);
    const decoded = decodeURIComponent(pathname);
    let filePath = path.normalize(path.join(distRoot, decoded));

    // Block path traversal outside dist/.
    if (filePath !== distRoot && !filePath.startsWith(distRoot + path.sep)) {
      return new Response("Forbidden", { status: 403 });
    }

    // SPA fallback: unknown routes (and directories) serve index.html so client
    // routing keeps working on deep links / reloads.
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distRoot, "index.html");
    }

    return net.fetch(pathToFileURL(filePath).toString());
  });
}

// Single-instance lock: a second launch would share this app's userData and collide on the
// IndexedDB/LevelDB lock (Chromium crash). Refuse the second instance and focus the existing window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    if (app.isPackaged) {
      registerAppProtocol();
      await session.defaultSession.clearStorageData({
        storages: ["serviceworkers", "cachestorage"],
      });
    }
    try {
      await startBridge();
    } catch (err) {
      process.stderr.write(`[bridge] failed to start: ${err && err.message}\n`);
    }
    createWindow();
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("will-quit", stopBridge);
app.on("quit", stopBridge);

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
