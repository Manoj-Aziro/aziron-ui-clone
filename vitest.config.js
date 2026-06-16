import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov', 'json-summary'],
      reportOnFailure: true,
      exclude: [
        'node_modules/',
        'src/test/',
        'src/main.jsx',
        'src/polyfills.js',
        '**/*.test.{js,jsx,ts,tsx}',
        '**/__tests__/**',
        '**/dist/**',
        '**/build/**',
        '**/.{idea,git,cache,output,temp}/**',
        '**/{karma,rollup,webpack,vite,vitest,tsup,build}.config.*',
        'src/data/*',
        // Low-ROI: real-time voice/media/SSE hooks depend on WebRTC, AudioContext,
        // SpeechRecognition and streaming APIs that cannot be meaningfully exercised
        // under jsdom. Excluded from the coverage denominator rather than faked.
        'src/hooks/use-live-voice.js',
        'src/hooks/use-voice-recognition.js',
        'src/hooks/use-voice-synthesis.js',
        'src/hooks/use-voice-realtime.js',
        'src/hooks/use-voice-dashboard.js',
        'src/hooks/use-wake-word.js',
        'src/hooks/useNotificationStream.js',
        // OpenTelemetry browser SDK wiring — pure side-effectful instrumentation setup.
        'src/config/telemetry.js',
      ],
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      all: true,
      lines: 80,
      functions: 80,
      branches: 80,
      statements: 80,
    },
    include: ['**/*.test.{js,jsx,ts,tsx}', '**/*.spec.{js,jsx,ts,tsx}'],
    // Keep the unit run scoped to src/. Exclude the packaged Electron build under
    // release/** (which bundles its own node_modules specs) and the Playwright e2e/**
    // specs, both of which would otherwise be swept up by the broad include globs.
    exclude: [
      'node_modules',
      'dist',
      'build',
      '.git',
      'release/**',
      'e2e/**',
      '**/release/**',
      '**/e2e/**',
    ],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
