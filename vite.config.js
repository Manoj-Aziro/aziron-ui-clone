import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import fs from 'fs';
import process from 'node:process';
import istanbulPlugin from 'vite-plugin-istanbul';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Resolve the pdfjs-dist that react-pdf itself uses, regardless of the installer's
// node_modules layout (pnpm's virtual store nests it differently than npm). We
// alias bare `pdfjs-dist` imports to this exact directory so the worker URL built
// via `new URL('pdfjs-dist/...', import.meta.url)` matches react-pdf's pdfjs API
// version (a root-level pdfjs-dist at a different semver causes an API/Worker
// mismatch). Falls back to a plain resolve, then to the bare specifier.
const requireFromConfig = createRequire(import.meta.url);
const resolvePdfjsDist = () => {
  try {
    const reactPdfRequire = createRequire(requireFromConfig.resolve('react-pdf/package.json'));
    return path.dirname(reactPdfRequire.resolve('pdfjs-dist/package.json'));
  } catch {
    try {
      return path.dirname(requireFromConfig.resolve('pdfjs-dist/package.json'));
    } catch {
      return 'pdfjs-dist';
    }
  }
};
const pdfjsDistPath = resolvePdfjsDist();

const packageJsonPath = path.resolve(__dirname, './package.json');
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
const fallbackBuildNumber = new Date()
  .toISOString()
  .replace(/[-:TZ.]/g, '')
  .slice(0, 14);
const buildNumber =
  process.env.VITE_APP_BUILD_NUMBER || process.env.BUILD_NUMBER || fallbackBuildNumber;
const appVersion = process.env.VITE_APP_VERSION || packageJson.version;
const appRelease = `v${appVersion}+${buildNumber}`;
// Keep asset URLs unique per release so a CDN response cached for an obsolete
// chunk URL can never collide with a later deployment.
const assetNamespace =
  (process.env.VITE_ASSET_NAMESPACE || buildNumber)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 48) || fallbackBuildNumber;
const namespacedAssetOutput = {
  entryFileNames: `assets/[name]-${assetNamespace}-[hash].js`,
  chunkFileNames: `assets/[name]-${assetNamespace}-[hash].js`,
  assetFileNames: `assets/[name]-${assetNamespace}-[hash][extname]`,
};
const isElectron = process.env.BUILD_TARGET === 'electron';
const includesAny = (id, patterns) => patterns.some((pattern) => id.includes(pattern));

const getManualChunkName = (id) => {
  if (!id.includes('node_modules')) {
    return undefined;
  }

  if (
    includesAny(id, [
      '/@xyflow/',
      '/dagre/',
      '/cytoscape/',
      '/cose-base/',
      '/layout-base/',
      '/cytoscape-cose-bilkent/',
    ])
  ) {
    return 'flow-engine';
  }

  if (
    includesAny(id, [
      '/@react-pdf/',
      '/pdfjs-dist/',
      '/docx/',
      '/docx-preview/',
      '/jszip/',
      '/fontkit/',
      '/pdfkit/',
    ])
  ) {
    return 'document-export';
  }

  if (includesAny(id, ['/@opentelemetry/'])) {
    return 'telemetry';
  }

  return undefined;
};

export default defineConfig(({ mode }) => {
  const isProfilingBuild = mode === 'profiling' || process.env.VITE_REACT_PROFILING === 'true';
  const isE2ECoverage = process.env.VITE_E2E_COVERAGE === 'true';

  return {
    base: isElectron ? './' : '/',
    plugins: [
      react(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.js',
        includeManifestIcons: false,
        registerType: 'autoUpdate',
        injectRegister: false,
        pwaAssets: {
          image: 'public/aziron-icon-512.png',
          includeHtmlHeadLinks: false,
          injectThemeColor: false,
        },

        manifest: {
          name: 'Aziron',
          short_name: 'Aziron',
          description: 'pwa test',
          theme_color: '#ffffff',
          icons: [
            {
              src: 'aziron-icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/aziron-icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'aziron-icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },

        injectManifest: {
          // Keep the injection manifest empty. The worker uses the injection point
          // for build compatibility but deliberately does not precache release files.
          globPatterns: [],
        },

        devOptions: {
          enabled: false,
          navigateFallback: 'index.html',
          suppressWarnings: true,
          type: 'module',
        },
      }),

      // Only instrument when explicitly running for E2E coverage — keeps normal dev and
      // production builds fast and uninstrumented. Start dev with VITE_E2E_COVERAGE=true to enable.
      ...(isE2ECoverage
        ? [
            istanbulPlugin({
              include: 'src/**/*',
              exclude: ['node_modules', 'test', 'tests', '**/*.spec.*', '**/*.test.*'],
              extension: ['.js', '.jsx', '.ts', '.tsx'],
            }),
          ]
        : []),
    ],
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
      'import.meta.env.VITE_APP_BUILD_NUMBER': JSON.stringify(buildNumber),
      'import.meta.env.VITE_APP_RELEASE': JSON.stringify(appRelease),
    },
    server: {
      // E2E_PORT lets the coverage runner relocate the dev server when 3000 is busy
      // (scripts/e2e-coverage.js); defaults to 3000 for normal dev. strictPort so Vite
      // fails fast instead of silently drifting to another port that Playwright isn't
      // waiting on.
      port: Number(process.env.E2E_PORT) || 3000,
      strictPort: Boolean(process.env.E2E_PORT),
      host: true,
      proxy: {
        // Harness gateway admin plane. In development the standalone gateway
        // (cmd/harness-dev) runs on :8090; production mounts the same routes
        // inside the full Aziron server, so this proxy is dev-only by nature.
        '/api/v1/harness': {
          // Default to the Aziron SERVER, not the standalone gateway. The server
          // mounts these same routes in production and is the only side that can
          // authenticate the Aziron JWT the UI already sends, apply the admin
          // gate, and assert the per-org principal — so the console acts on YOUR
          // org. Proxying straight to :8090 reaches the harness's own admin
          // plane, which wants its bootstrap token and 401s the JWT.
          // Override with VITE_HARNESS_PROXY_TARGET to talk to a bare gateway.
          target: process.env.VITE_HARNESS_PROXY_TARGET || 'http://localhost:8080',
          changeOrigin: true,
        },
      },
      ...(isE2ECoverage
        ? {
            watch: {
              // VM/Linux environments can have low inotify limits. Coverage runs do
              // not need fast HMR, so polling avoids ENOSPC watcher crashes.
              usePolling: true,
              interval: 1000,
              ignored: [
                '**/node_modules/**',
                '**/.git/**',
                '**/coverage/**',
                '**/.nyc_output/**',
                '**/playwright-report/**',
                '**/test-results/**',
              ],
            },
          }
        : {}),
      // Allow access through a public tunnel (e.g. a Cloudflare quick tunnel) so Pulse comment links
      // resolve. Defaults to any *.trycloudflare.com subdomain; override with VITE_ALLOWED_HOSTS
      // (comma-separated) for a named tunnel/host. A leading dot matches the host and its subdomains.
      allowedHosts: process.env.VITE_ALLOWED_HOSTS
        ? process.env.VITE_ALLOWED_HOSTS.split(',')
            .map((h) => h.trim())
            .filter(Boolean)
        : ['.trycloudflare.com'],
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        // Force pdfjs-dist to resolve to react-pdf's own bundled version so the
        // worker URL produced by `new URL('pdfjs-dist/...', import.meta.url)` in
        // PdfPreview and OriginalDocumentViewer uses the same version as the
        // react-pdf pdfjs API (otherwise a root-level pdfjs-dist install at a
        // different semver causes an API/Worker version mismatch error).
        // Resolved dynamically (see resolvePdfjsDist) so it survives npm/pnpm
        // layout changes instead of a hardcoded nested path.
        'pdfjs-dist': pdfjsDistPath,
        ...(isProfilingBuild ? { 'react-dom/client': 'react-dom/profiling' } : {}),
      },
    },
    build: {
      target: 'es2020',
      reportCompressedSize: false,
      rollupOptions: {
        output: {
          manualChunks: getManualChunkName,
          ...namespacedAssetOutput,
        },
      },
    },
    optimizeDeps: {
      include: ['style-to-js', 'docx-preview'],
    },
  };
});
