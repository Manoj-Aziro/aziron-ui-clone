import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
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

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      includes: [
        'pwa-192x192.png',
        'pwa-512x512.png',
        'index.html',
        'favicon.ico',
        'manifest.webmanifest',
        'logo-fav-icon.png',
      ],
      registerType: 'autoUpdate',
      injectRegister: false,

      pwaAssets: {
        disabled: false,
        config: true,
      },

      manifest: {
        name: 'Aziron',
        short_name: 'Aziron',
        description: 'pwa test',
        theme_color: '#ffffff',
        icons: [
          {
            src: 'logo-192x192.png',
            // src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/logo-512x512.png',
            // src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'logo-512x512.png',
            // src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },

      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024, // 10 MB
      },

      devOptions: {
        enabled: true,
        navigateFallback: 'index.html',
        suppressWarnings: true,
        type: 'module',
      },
    }),
  ],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
    'import.meta.env.VITE_APP_BUILD_NUMBER': JSON.stringify(buildNumber),
    'import.meta.env.VITE_APP_RELEASE': JSON.stringify(appRelease),
  },
  server: {
    port: 3000,
    host: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    target: 'es2020',
    reportCompressedSize: false,
    rollupOptions: {
      output: {
        manualChunks: getManualChunkName,
      },
    },
  },
});
