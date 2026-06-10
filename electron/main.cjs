const { app, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');

const DEV_SERVER_URL = process.env.ELECTRON_RENDERER_URL || 'http://127.0.0.1:3000';
const DIST_DIR = path.join(__dirname, '..', 'dist');
const hasDevServerUrl = Boolean(process.env.ELECTRON_RENDERER_URL);
const isSmokeTest = process.env.ELECTRON_SMOKE_TEST === 'true';

let mainWindow;
let staticServer;

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
};

function resolveAssetPath(requestPath) {
  const rawPath = requestPath.split('?')[0];
  const decodedPath = decodeURIComponent(rawPath);
  const relativePath = decodedPath === '/' ? '/index.html' : decodedPath;
  const normalizedPath = path.normalize(relativePath).replace(/^(\.\.[/\\])+/, '');
  return path.join(DIST_DIR, normalizedPath);
}

function sendFileResponse(filePath, response) {
  const extension = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[extension] || 'application/octet-stream';

  response.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(response);
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      const assetPath = resolveAssetPath(request.url || '/');

      fs.stat(assetPath, (assetError, assetStats) => {
        if (!assetError && assetStats.isFile()) {
          sendFileResponse(assetPath, response);
          return;
        }

        const indexPath = path.join(DIST_DIR, 'index.html');
        fs.stat(indexPath, (indexError, indexStats) => {
          if (indexError || !indexStats.isFile()) {
            response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            response.end('Desktop bundle is missing index.html.');
            return;
          }

          sendFileResponse(indexPath, response);
        });
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${port}`,
      });
    });
  });
}

async function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    autoHideMenuBar: true,
    show: false,
    title: 'Aziron',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isSmokeTest) {
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        app.quit();
      }, 1000);
    });
  }

  if (app.isPackaged || !hasDevServerUrl) {
    staticServer = await startStaticServer();
    await mainWindow.loadURL(staticServer.url);
    return;
  }

  await mainWindow.loadURL(DEV_SERVER_URL);
  mainWindow.webContents.openDevTools({ mode: 'detach' });
}

app.whenReady().then(createMainWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});

app.on('before-quit', () => {
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
});
