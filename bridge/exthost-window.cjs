// exthost-window.cjs — a hidden Electron window that loads the code-server workbench to BOOT the
// extension host (FusionX activates onStartupFinished and creates the ROO_CODE_IPC socket). The
// window MUST stay alive for the whole task — closing it tears the ext host down. Spawned as a
// child Electron process by the bridge (bridge/fusionx.cjs).
//
//   ELECTRON_RUN_AS_NODE must be UNSET (so this runs as Electron, not Node).
//   env: CSPORT (code-server port), CSWS (workspace folder).
const { app, BrowserWindow } = require('electron');
const os = require('os');
const nodePath = require('path');

// CRITICAL: this is a SEPARATE Electron app (spawned by the bridge). Give it its own userData so it
// never shares the main desktop app's IndexedDB/LevelDB — two Electron apps on the same userData
// crash on the storage LOCK. Keyed by the code-server port so concurrent sessions don't collide.
app.setPath('userData', nodePath.join(os.tmpdir(), `aziron-exthost-${process.env.CSPORT || 'x'}`));
app.commandLine.appendSwitch('no-sandbox');
app.disableHardwareAcceleration();

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false, // hidden — but a real (rendered) Chromium client, which the workbench needs
    webPreferences: { nodeIntegration: false, contextIsolation: true, backgroundThrottling: false },
  });
  const port = process.env.CSPORT;
  const ws = process.env.CSWS || '';
  win.loadURL(`http://127.0.0.1:${port}/?folder=${encodeURIComponent(ws)}`);
  win.webContents.on('did-finish-load', () => process.stdout.write('[exthost-window] workbench loaded\n'));
  win.webContents.on('did-fail-load', (_e, code, desc) =>
    process.stderr.write(`[exthost-window] load failed ${code} ${desc}\n`)
  );
});

// Never quit on window close — the bridge kills this process when the task ends.
app.on('window-all-closed', () => {});
