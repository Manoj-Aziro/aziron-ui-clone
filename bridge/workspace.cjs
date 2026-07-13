// workspace.cjs — per-session workspace under the OS application folder (userData).
// Mirrors the pod's setupSeedWorkspace + provisionNodeModules (runner.js), rebased to userData:
// copy the Canvas starter app (minus node_modules/dist/.git) into userData/canvas/workspaces/<sid>,
// then symlink node_modules from the starter so `vite build` resolves deps with no per-session install.
const fs = require('fs');
const path = require('path');

const SKIP_TOP = new Set(['node_modules', 'dist', '.git', 'runtime']);

function workspaceDir(userData, sessionId) {
  return path.join(userData, 'canvas', 'workspaces', sessionId);
}

function seedWorkspace({ userData, starterDir, sessionId }) {
  const ws = workspaceDir(userData, sessionId);
  fs.rmSync(ws, { recursive: true, force: true });
  fs.mkdirSync(ws, { recursive: true });

  fs.cpSync(starterDir, ws, {
    recursive: true,
    dereference: false,
    filter: (src) => {
      const rel = path.relative(starterDir, src);
      if (!rel) return true;
      return !SKIP_TOP.has(rel.split(path.sep)[0]);
    },
  });

  // Symlink node_modules from the starter (read-only during build) — instant vs a per-session copy.
  const nm = path.join(ws, 'node_modules');
  if (!fs.existsSync(nm)) {
    try {
      fs.symlinkSync(path.join(starterDir, 'node_modules'), nm, 'dir');
    } catch {
      /* best-effort; build will fail loudly if deps are truly missing */
    }
  }
  return ws;
}

function cleanupWorkspace({ userData, sessionId }) {
  fs.rmSync(workspaceDir(userData, sessionId), { recursive: true, force: true });
}

module.exports = { seedWorkspace, cleanupWorkspace, workspaceDir };
