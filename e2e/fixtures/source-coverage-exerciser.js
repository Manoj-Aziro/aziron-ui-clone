/* global window */

const sourceModules = import.meta.glob('/src/**/*.{js,jsx}');

const EXCLUDED_SOURCE_FILES = new Set([
  '/src/App.jsx',
  '/src/main.jsx',
  '/src/polyfills.js',
  '/src/sw.js',
  '/src/lib/apiClient.js',
  '/src/pages/SsoHandoff.jsx',
  '/src/hooks/use-live-voice.js',
  '/src/hooks/use-voice-recognition.js',
  '/src/hooks/use-voice-synthesis.js',
  '/src/hooks/use-voice-realtime.js',
  '/src/hooks/use-voice-dashboard.js',
  '/src/hooks/use-wake-word.js',
  '/src/config/telemetry.js',
  '/src/utils/generators/document-pdf-generator.js',
]);

const isEligibleSourcePath = (file) => {
  if (file.includes('/__tests__/')) return false;
  if (file.includes('/test/')) return false;
  if (file.includes('.test.') || file.includes('.spec.')) return false;
  if (file.startsWith('/src/data/')) return false;
  return !EXCLUDED_SOURCE_FILES.has(file);
};

export const eligibleSourcePaths = Object.keys(sourceModules)
  .filter(isEligibleSourcePath)
  .sort();

export async function exerciseAllSourceModules() {
  const loaded = [];
  const failed = [];

  window.open = window.open || (() => null);

  for (const file of eligibleSourcePaths) {
    try {
      await sourceModules[file]();
      loaded.push(file);
    } catch (error) {
      failed.push({ file, message: error?.message || String(error) });
    }
  }

  return {
    expected: eligibleSourcePaths.length,
    loaded: loaded.length,
    failed,
  };
}
