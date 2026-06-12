const { app, BrowserWindow, session, ipcMain } = require("electron");
const path = require("path");

let backendBaseUrl = "";

function createPromptWindow() {
  return new Promise((resolve) => {
    const promptWin = new BrowserWindow({
      width: 460,
      height: 230,
      resizable: false,
      minimizable: false,
      maximizable: false,
      title: "Backend Configuration",
      webPreferences: {
        contextIsolation: false,
        nodeIntegration: true,
      },
    });

    promptWin.setMenuBarVisibility(false);

    const html = encodeURIComponent(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; background: #f5f5f5; }
    h3 { margin-bottom: 16px; font-size: 14px; color: #333; }
    label { font-size: 12px; color: #555; display: block; margin-bottom: 4px; }
    input { width: 100%; padding: 8px 10px; border: 1px solid #ccc; border-radius: 4px; font-size: 13px; }
    input:focus { outline: none; border-color: #0078d4; }
    button { margin-top: 14px; width: 100%; padding: 9px; background: #0078d4; color: white; border: none; border-radius: 4px; font-size: 13px; cursor: pointer; }
    button:hover { background: #006abc; }
  </style>
</head>
<body>
  <h3>Enter Backend Server URL</h3>
  <label for="url">Backend Base URL</label>
  <input id="url" type="text" placeholder="http://192.168.x.x:8080" />
  <button onclick="submit()">Connect</button>
  <script>
    const { ipcRenderer } = require('electron');
    const input = document.getElementById('url');
    input.select();
    function submit() {
      const url = input.value.trim();
      if (url) ipcRenderer.send('backend-url-confirmed', url);
    }
    input.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
  </script>
</body>
</html>`);

    promptWin.loadURL(`data:text/html;charset=utf-8,${html}`);

    let confirmed = false;

    ipcMain.once("backend-url-confirmed", (event, url) => {
      confirmed = true;
      backendBaseUrl = url;
      promptWin.close();
      resolve(url);
    });

    // If user closes the prompt without confirming, quit the app
    promptWin.on("closed", () => {
      if (!confirmed) app.quit();
    });
  });
}

ipcMain.handle("get-backend-url", () => backendBaseUrl);

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    icon: path.join(__dirname, "Aziron-logo.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.cjs"),
      additionalArguments: [`--backend-url=${backendBaseUrl}`],
    },
  });

  if (!app.isPackaged) {
    win.loadURL("http://localhost:3000");
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  if (!app.isPackaged) {
    win.webContents.openDevTools();
  }
}

app.whenReady().then(async () => {
  if (app.isPackaged) {
    await session.defaultSession.clearStorageData({
      storages: ["serviceworkers", "cachestorage"],
    });
  }

  await createPromptWindow();
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", async () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    await createPromptWindow();
    createWindow();
  }
});
