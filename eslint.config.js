import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import prettierPlugin from 'eslint-plugin-prettier';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import reactRefreshPlugin from 'eslint-plugin-react-refresh';
import tanstackQueryPlugin from '@tanstack/eslint-plugin-query';

const browserGlobals = {
  document: 'readonly',
  window: 'readonly',
  navigator: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
  requestAnimationFrame: 'readonly',
  cancelAnimationFrame: 'readonly',
  console: 'readonly',
  FormData: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  Blob: 'readonly',
  File: 'readonly',
  FileReader: 'readonly',
  DataTransfer: 'readonly',
  ClipboardEvent: 'readonly',
  DOMException: 'readonly',
  DOMRect: 'readonly',
  EventSource: 'readonly',
  Headers: 'readonly',
  InputEvent: 'readonly',
  KeyboardEvent: 'readonly',
  MediaStream: 'readonly',
  Node: 'readonly',
  NodeFilter: 'readonly',
  PointerEvent: 'readonly',
  PopStateEvent: 'readonly',
  Response: 'readonly',
  TextDecoder: 'readonly',
  TextEncoder: 'readonly',
  TouchEvent: 'readonly',
  performance: 'readonly',
  XMLHttpRequest: 'readonly',
  fetch: 'readonly',
  crypto: 'readonly',
  ResizeObserver: 'readonly',
  IntersectionObserver: 'readonly',
  MutationObserver: 'readonly',
  Element: 'readonly',
  Event: 'readonly',
  HTMLElement: 'readonly',
  HTMLCanvasElement: 'readonly',
  HTMLAnchorElement: 'readonly',
  HTMLImageElement: 'readonly',
  HTMLInputElement: 'readonly',
  HTMLMediaElement: 'readonly',
  HTMLSelectElement: 'readonly',
  HTMLTextAreaElement: 'readonly',
  HTMLVideoElement: 'readonly',
  MouseEvent: 'readonly',
  Storage: 'readonly',
  ReadableStream: 'readonly',
  AbortController: 'readonly',
  AudioContext: 'readonly',
  queueMicrotask: 'readonly',
  indexedDB: 'readonly',
  atob: 'readonly',
  btoa: 'readonly',
  alert: 'readonly',
  confirm: 'readonly',
  prompt: 'readonly',
  self: 'readonly',
  localStorage: 'readonly',
  sessionStorage: 'readonly',
  caches: 'readonly',
};

const nodeGlobals = {
  Buffer: 'readonly',
  global: 'readonly',
  globalThis: 'readonly',
  process: 'readonly',
  require: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly',
};

const testGlobals = {
  afterAll: 'readonly',
  afterEach: 'readonly',
  beforeAll: 'readonly',
  beforeEach: 'readonly',
  describe: 'readonly',
  expect: 'readonly',
  it: 'readonly',
  test: 'readonly',
  vi: 'readonly',
};

const appFiles = ['src/**/*.{js,jsx}'];
const configFiles = [
  'eslint.config.js',
  'prettier.config.js',
  'vite.config.js',
  'vitest.config.js',
  'playwright.config.js',
  'postcss.config.js',
  'tailwind.config.js',
];
const testFiles = ['src/**/__tests__/**/*.{js,jsx}', 'src/**/*.{test,spec}.{js,jsx}'];
const e2eFiles = ['e2e/**/*.{js,jsx}'];

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-watch/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/.agents/**',
      '**/.agent/**',
      '**/.codex/**',
      '**/graphify-out/**',
    ],
  },
  js.configs.recommended,
  ...tanstackQueryPlugin.configs['flat/recommended'],
  {
    files: [...appFiles, ...configFiles],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        ...browserGlobals,
        ...nodeGlobals,
      },
    },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
      'react-refresh': reactRefreshPlugin,
      prettier: prettierPlugin,
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
    rules: {
      ...reactPlugin.configs.flat.recommended.rules,
      ...reactPlugin.configs.flat['jsx-runtime'].rules,
      ...reactHooksPlugin.configs.recommended.rules,
      'react/prop-types': 'off',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@tanstack/query/exhaustive-deps': 'warn',
      'prettier/prettier': ['error', { usePrettierrc: true }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-debugger': 'error',
      'no-alert': 'warn',
      'no-var': 'error',
      'prefer-const': ['warn', { destructuring: 'all' }],
      'object-shorthand': ['error', 'always'],
      eqeqeq: ['error', 'smart'],
      curly: ['error', 'multi-line'],
      'react/no-unescaped-entities': 'warn',
      'react-hooks/globals': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/rules-of-hooks': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'no-control-regex': 'warn',
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: configFiles,
    rules: {
      'react-refresh/only-export-components': 'off',
      'react-hooks/rules-of-hooks': 'off',
      'react-hooks/exhaustive-deps': 'off',
    },
  },
  {
    files: testFiles,
    languageOptions: {
      globals: {
        ...browserGlobals,
        ...nodeGlobals,
        ...testGlobals,
      },
    },
    rules: {
      'no-console': 'off',
      'react/display-name': 'off',
      'react-hooks/static-components': 'off',
      'react-refresh/only-export-components': 'off',
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: e2eFiles,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        ...browserGlobals,
        ...nodeGlobals,
        ...testGlobals,
      },
    },
    rules: {
      'no-console': 'off',
      'no-redeclare': 'off',
      'react-refresh/only-export-components': 'off',
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  eslintConfigPrettier,
];
