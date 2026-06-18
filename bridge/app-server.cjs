// app-server.cjs — build + serve a Canvas workspace locally (mirrors runner.js startAppServer).
//   buildApp:  `vite build` in the workspace → dist/  (run via the Electron-as-Node binary so no
//              system node/npm is required).
//   serveApp:  spawn the bundled canvas-runtime in SINGLE-APP mode on a local port, wait for /healthz.
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

function buildApp(ws) {
  return new Promise((resolve) => {
    const vite = path.join(ws, 'node_modules', 'vite', 'bin', 'vite.js');
    const p = spawn(process.execPath, [vite, 'build'], {
      cwd: ws,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    p.stdout.on('data', (d) => (log += d));
    p.stderr.on('data', (d) => (log += d));
    p.on('exit', (code) => resolve({ ok: code === 0, log: log.slice(-1500) }));
    p.on('error', (e) => resolve({ ok: false, log: String(e && e.message) }));
  });
}

// Spawn canvas-runtime (single-app mode) on appPort and resolve once /healthz answers. Returns the
// process so the caller can kill it on session teardown.
function serveApp({ ws, appPort, runtimeBin }) {
  return new Promise((resolve) => {
    const rt = spawn(runtimeBin, [], {
      cwd: ws,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '', // canvas-runtime is a native Go binary — must NOT inherit node mode
        CANVAS_SINGLE_APP_DIR: ws,
        CANVAS_RUNTIME_ADDR: `:${appPort}`,
        NODE_ENV: 'production',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    rt.stdout.on('data', (d) => (log += d));
    rt.stderr.on('data', (d) => (log += d));
    rt.on('error', () => resolve({ ok: false, proc: null, log }));

    let tries = 0;
    const probe = () => {
      const req = http.get({ host: '127.0.0.1', port: appPort, path: '/healthz', timeout: 1000 }, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve({ ok: true, proc: rt, log });
        retry();
      });
      req.on('error', retry);
      req.on('timeout', () => req.destroy());
    };
    const retry = () => {
      if (++tries > 60) return resolve({ ok: false, proc: rt, log });
      setTimeout(probe, 500);
    };
    setTimeout(probe, 400);
  });
}

// startWatch runs `vite build --watch` so dist/ rebuilds as the FusionX agent edits files (the
// canvas-runtime serves the fresh dist; the studio reloads the preview per turn).
function startWatch(ws) {
  const vite = path.join(ws, 'node_modules', 'vite', 'bin', 'vite.js');
  const p = spawn(process.execPath, [vite, 'build', '--watch'], {
    cwd: ws,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: 'production' },
    stdio: 'ignore',
    detached: true,
  });
  p.on('error', () => {});
  p.unref();
  return p;
}

module.exports = { buildApp, serveApp, startWatch };
