// server.cjs — Aziron desktop local-workspace bridge.
//
// Dependency-free Node server. getBackendBaseUrl() in the renderer is GLOBAL, so this bridge is a
// LOCAL PROXY: every request is forwarded to UPSTREAM (the real cloud backend — auth, models, …)
// EXCEPT the canvas/session endpoints, which it serves LOCALLY. A local session seeds a workspace
// from the Canvas starter under userData, builds it with vite, and serves it via canvas-runtime —
// the studio renders it identically to a pod session. (The FusionX agent lands in P3; until then
// the build is the starter app and the timeline shows the real seed/build/serve steps.)
//
//   electron-as-node bridge/server.cjs --port 9876 --upstream http://host \
//       --userdata <dir> --starter <dir> --runtime-bin <path>
const http = require('http');
const https = require('https');
const { URL } = require('url');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const net = require('net');
const { buildTimeline } = require('./fake-session.cjs');
const { seedWorkspace, cleanupWorkspace } = require('./workspace.cjs');
const { buildApp, serveApp, startWatch } = require('./app-server.cjs');
const { runAgent } = require('./fusionx.cjs');
const { mapTaskEvent } = require('./fusionx-events.cjs');

const arg = (k, d) => {
  const eq = process.argv.find((a) => a.startsWith(`--${k}=`));
  if (eq) return eq.slice(k.length + 3);
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const PORT = Number(arg('port', '0')) || 0;
const UPSTREAM = (arg('upstream', process.env.AZIRON_BRIDGE_UPSTREAM || '') || '').replace(/\/+$/, '');
const USERDATA = arg('userdata', process.env.AZIRON_DESKTOP_USERDATA || path.join(require('os').tmpdir(), 'aziron-desktop'));
const STARTER = arg('starter', process.env.CANVAS_STARTER_DIR || '');
const RUNTIME_BIN = arg('runtime-bin', path.join(__dirname, 'bin', 'canvas-runtime'));
const CODE_SERVER_BIN = arg('code-server-bin', process.env.CODE_SERVER_BIN || '');
const FUSIONX_EXT_DIR = arg('fusionx-ext-dir', process.env.FUSIONX_EXT_DIR || '');
const FUSIONX_ENABLED = Boolean(CODE_SERVER_BIN && FUSIONX_EXT_DIR && fs.existsSync(CODE_SERVER_BIN) && fs.existsSync(FUSIONX_EXT_DIR));
// The user's access token, captured from the renderer's Authorization header — FusionX sends it as
// the bearer to FUSIONX_BACKEND_URL/api/v1/search/fusionX for the agent's LLM calls.
let userToken = '';

const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const projects = new Map();
const sessions = new Map(); // id -> { id, projectId, status, events, task, appPort, proc, workspace }

const getFreePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

const pushEvent = (sess, event_type, extra = {}) =>
  sess.events.push({ id: uuid(), session_id: sess.id, event_type, occurred_at: now(), created_at: now(), ...extra });

const sessionDTO = (s) => ({
  id: s.id,
  session_type: 'canvas',
  status: s.status,
  title: s.task,
  created_at: now(),
  metadata: { app: { pod_name: 'local-bridge', port: s.appPort || 0 } },
});

// Seed → build → serve the real Canvas starter, emitting the real steps to the timeline.
async function prepareSession(sess) {
  pushEvent(sess, 'session.created', { title: 'Session created', status: 'success' });
  pushEvent(sess, 'runner.claimed', { title: 'Runner claimed the job', message: 'local-bridge' });
  pushEvent(sess, 'agent.taskStarted', { title: 'Preparing local workspace' });
  try {
    if (!STARTER || !fs.existsSync(STARTER)) {
      throw new Error(`Canvas starter not found (set --starter). Looked at: ${STARTER || '(unset)'}`);
    }
    pushEvent(sess, 'agent.reasoning', { message: 'Seeding the workspace from the Canvas starter…' });
    const ws = seedWorkspace({ userData: USERDATA, starterDir: STARTER, sessionId: sess.id });
    sess.workspace = ws;

    pushEvent(sess, 'agent.reasoning', { message: 'Building the app with vite…' });
    const b = await buildApp(ws);
    if (!b.ok) throw new Error(`vite build failed:\n${b.log}`);

    const appPort = await getFreePort();
    const s = await serveApp({ ws, appPort, runtimeBin: RUNTIME_BIN });
    if (!s.ok) throw new Error(`canvas-runtime failed to become healthy:\n${s.log || ''}`);

    sess.appPort = appPort;
    sess.proc = s.proc;
    sess.status = 'running';
    // Rebuild dist on the agent's file edits so the preview tracks live.
    sess.watchProc = startWatch(ws);

    if (FUSIONX_ENABLED) {
      startFusionx(sess); // real agent — streams TaskEvents into the timeline
    } else {
      pushEvent(sess, 'attempt_completion', {
        title: 'Local workspace ready',
        status: 'success',
        message: 'The Canvas starter is built and served from 127.0.0.1. (FusionX agent not configured — set --code-server-bin / --fusionx-ext-dir.)',
      });
    }
  } catch (err) {
    sess.status = 'failed';
    pushEvent(sess, 'attempt_completion', { title: 'Local workspace failed', status: 'error', message: String(err && err.message) });
  }
}

// Start the local FusionX agent against the session's workspace, streaming its TaskEvents into the
// timeline. The agent edits files; vite --watch rebuilds dist; the preview reloads on turn complete.
async function startFusionx(sess) {
  pushEvent(sess, 'agent.taskStarted', { title: 'Starting the FusionX agent', status: 'info' });
  try {
    const port = await getFreePort();
    const socketPath = path.join(USERDATA, 'canvas', 'ipc', `${sess.id}.sock`);
    fs.mkdirSync(path.dirname(socketPath), { recursive: true });
    const userDataDir = path.join(USERDATA, 'canvas', 'code-server', sess.id);
    sess.agent = runAgent(
      {
        worktree: sess.workspace,
        codeServerBin: CODE_SERVER_BIN,
        extensionsDir: FUSIONX_EXT_DIR,
        userDataDir,
        port,
        socketPath,
        bearerToken: userToken,
        backendUrl: UPSTREAM,
        task: sess.task,
      },
      {
        onReady: () => pushEvent(sess, 'agent.reasoning', { message: 'Agent connected — working on your request…' }),
        onEvent: (te) => {
          for (const e of mapTaskEvent(te)) {
            const { event_type, ...rest } = e;
            pushEvent(sess, event_type, rest);
          }
        },
        onError: (err) => {
          sess.status = 'failed';
          pushEvent(sess, 'attempt_completion', { title: 'Agent failed to start', status: 'error', message: String(err && err.message) });
        },
        onDisconnect: () => pushEvent(sess, 'agent.reasoning', { message: 'Agent extension host disconnected.' }),
      }
    );
  } catch (err) {
    sess.status = 'failed';
    pushEvent(sess, 'attempt_completion', { title: 'Agent error', status: 'error', message: String(err && err.message) });
  }
}

function teardownSession(sess) {
  if (sess.agent) {
    try {
      sess.agent.close();
    } catch {
      /* gone */
    }
    sess.agent = null;
  }
  if (sess.watchProc) {
    try {
      sess.watchProc.kill();
    } catch {
      /* gone */
    }
    sess.watchProc = null;
  }
  if (sess.proc) {
    try {
      sess.proc.kill();
    } catch {
      /* gone */
    }
    sess.proc = null;
  }
  try {
    cleanupWorkspace({ userData: USERDATA, sessionId: sess.id });
  } catch {
    /* best-effort */
  }
}

function cors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'authorization,content-type');
}
const json = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj));
};
async function readBody(req) {
  const c = [];
  for await (const ch of req) c.push(ch);
  return Buffer.concat(c).toString() || '';
}

// Reverse-proxy the preview iframe to the session's local canvas-runtime (strip the .../app prefix).
function appProxy(req, res, sess, subpath, search) {
  if (!sess.appPort) {
    res.writeHead(503, { 'content-type': 'text/plain' });
    return res.end('app not ready');
  }
  const preq = http.request(
    { host: '127.0.0.1', port: sess.appPort, method: req.method, path: (subpath || '/') + (search || ''), headers: { ...req.headers, host: `127.0.0.1:${sess.appPort}` } },
    (pres) => {
      res.writeHead(pres.statusCode || 502, pres.headers);
      pres.pipe(res);
    }
  );
  preq.on('error', () => {
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('app proxy error');
  });
  req.pipe(preq);
}

function upstreamProxy(req, res, u) {
  if (!UPSTREAM) return json(res, 502, { error: 'local bridge: no --upstream configured' });
  const target = new URL(UPSTREAM + u.pathname + u.search);
  const lib = target.protocol === 'https:' ? https : http;
  const preq = lib.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (pres) => {
    const h = { ...pres.headers };
    delete h['access-control-allow-origin'];
    delete h['access-control-allow-credentials'];
    res.writeHead(pres.statusCode || 502, h);
    pres.pipe(res);
  });
  preq.on('error', () => json(res, 502, { error: 'upstream proxy error' }));
  req.pipe(preq);
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  // Capture the user's token (the renderer sends it on every authed call) for FusionX's LLM bearer.
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) userToken = auth.slice(7);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  const u = new URL(req.url, 'http://127.0.0.1');
  const p = u.pathname;
  const m = req.method;
  let g;

  if (m === 'POST' && p === '/api/v1/pulse/canvas/projects') {
    const b = JSON.parse((await readBody(req)) || '{}');
    const id = uuid();
    projects.set(id, { id, name: (b.prompt || 'Local app').slice(0, 40) || 'Local app', status: 'draft', prompt: b.prompt || '' });
    return json(res, 201, projects.get(id));
  }
  if (m === 'GET' && (g = p.match(/^\/api\/v1\/pulse\/canvas\/projects\/([^/]+)$/))) {
    return json(res, 200, projects.get(g[1]) || { id: g[1], name: 'Local app', status: 'draft' });
  }
  if (m === 'POST' && (g = p.match(/^\/api\/v1\/pulse\/canvas\/projects\/([^/]+)\/sessions$/))) {
    const b = JSON.parse((await readBody(req)) || '{}');
    const id = uuid();
    const sess = { id, projectId: g[1], status: 'running', events: [], task: b.task || 'Build the app', appPort: 0, proc: null, workspace: null };
    sessions.set(id, sess);
    prepareSession(sess); // async; the studio polls events + app/status while it runs
    return json(res, 201, sessionDTO(sess));
  }
  if (m === 'GET' && (g = p.match(/^\/api\/v1\/pulse\/sessions\/([^/]+)$/))) {
    const s = sessions.get(g[1]);
    return s ? json(res, 200, sessionDTO(s)) : upstreamProxy(req, res, u);
  }
  if (m === 'GET' && (g = p.match(/^\/api\/v1\/pulse\/sessions\/([^/]+)\/events$/))) {
    const s = sessions.get(g[1]);
    return s ? json(res, 200, { events: s.events, count: s.events.length }) : upstreamProxy(req, res, u);
  }
  if (m === 'GET' && (g = p.match(/^\/api\/v1\/pulse\/sessions\/([^/]+)\/events\/stream$/))) {
    const s = sessions.get(g[1]);
    if (!s) return upstreamProxy(req, res, u);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    const send = () => res.write(`event: timeline\ndata: ${JSON.stringify({ events: s.events, count: s.events.length })}\n\n`);
    send();
    const iv = setInterval(send, 1200);
    req.on('close', () => clearInterval(iv));
    return;
  }
  if (m === 'GET' && (g = p.match(/^\/api\/v1\/pulse\/sessions\/([^/]+)\/app\/status$/))) {
    const s = sessions.get(g[1]);
    if (!s) return upstreamProxy(req, res, u);
    const state = s.appPort ? 'ready' : s.status === 'failed' ? 'paused' : 'preparing';
    return json(res, 200, { ready: Boolean(s.appPort), state, pod_name: 'local-bridge', port: s.appPort || 0 });
  }
  // preview iframe + its assets → reverse-proxy to the session's canvas-runtime
  if ((g = p.match(/^\/api\/v1\/pulse\/sessions\/([^/]+)\/app(\/.*)?$/))) {
    const s = sessions.get(g[1]);
    if (s) return appProxy(req, res, s, g[2] || '/', u.search);
    return upstreamProxy(req, res, u);
  }
  if (m === 'POST' && (g = p.match(/^\/api\/v1\/pulse\/sessions\/([^/]+)\/steer$/))) {
    const s = sessions.get(g[1]);
    const b = JSON.parse((await readBody(req)) || '{}');
    if (s && b.message === '__pulse_stop__') {
      if (s.agent) s.agent.stop();
      else teardownSession(s);
      s.status = 'completed';
    } else if (s && b.message) {
      if (s.agent) {
        pushEvent(s, 'agent.taskStarted', { title: 'New turn', status: 'info' });
        s.agent.steer(b.message); // FusionX runs the next turn against the same workspace
      } else {
        buildTimeline(s.id, b.message).slice(-2).forEach((e) => s.events.push(e));
      }
    }
    res.writeHead(204);
    return res.end();
  }

  return upstreamProxy(req, res, u);
});

// Clean up child runtimes + workspaces on exit.
const shutdown = () => {
  for (const s of sessions.values()) teardownSession(s);
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, '127.0.0.1', () => {
  process.stdout.write(
    `[bridge] listening http://127.0.0.1:${server.address().port} upstream=${UPSTREAM || '(none)'} starter=${STARTER || '(unset)'} userdata=${USERDATA}\n`
  );
});
