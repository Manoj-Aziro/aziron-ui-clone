/* global __dirname, URL, Response, process */

const { app, BrowserWindow, session, protocol, net } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");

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

app.whenReady().then(async () => {
  if (app.isPackaged) {
    registerAppProtocol();
    await session.defaultSession.clearStorageData({
      storages: ["serviceworkers", "cachestorage"],
    });
  }
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
