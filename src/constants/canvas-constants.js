// Aziron Canvas — single naming/identifier touchpoint.
// The micro-app name is provisional ("Aziron Canvas"); rename here to change it everywhere.
// The UI route is independent of Pulse, but the API rides the existing Pulse proxy
// (/api/v1/pulse/* -> aziron-pulse), so there is NO separate registered app.

export const CANVAS_APP_NAME = 'Aziron Canvas';
export const CANVAS_ROUTE_BASE = '/canvas';
export const CANVAS_API_BASE = '/api/v1/pulse/canvas';

export const GENERATION_STATUS = {
  IDLE: 'idle',
  GENERATING: 'generating',
  READY: 'ready',
  ERROR: 'error',
};

// Selectable generation models. The UI sends the `key`; the backend maps it to a concrete
// Anthropic model id (so the UI never hardcodes/injects raw model ids).
export const CANVAS_MODELS = [
  { key: 'sonnet', label: 'Sonnet', hint: 'Fast — great default' },
  { key: 'opus', label: 'Opus', hint: 'Highest quality' },
];
export const DEFAULT_MODEL = 'sonnet';

export const HOST_STATUS = {
  NONE: 'none',
  PROVISIONING: 'provisioning',
  BUILDING: 'building',
  LIVE: 'live',
  ERROR: 'host_error',
};

export const PREVIEW_MODE = {
  PREVIEW: 'preview',
  CODE: 'code',
};

// Canvas Studio layout modes (chat-only, chat+preview split, preview-only).
export const STUDIO_LAYOUT = {
  CHAT: 'chat',
  SPLIT: 'split',
  PREVIEW: 'preview',
};

// localStorage key for the per-project Studio layout choice.
export const studioLayoutStorageKey = (projectId) => `canvas-studio:layout:${projectId}`;

// sessionStorage key used to pass image payloads from the prompt-first landing page into Studio.
export const canvasImageAttachmentsStorageKey = (token) => `canvas:prompt-images:${token}`;

export const DEVICE_SIZE = {
  DESKTOP: 'desktop',
  TABLET: 'tablet',
  MOBILE: 'mobile',
};

export const DEVICE_DIMENSIONS = {
  desktop: { width: '100%', height: '100%', label: 'Desktop' },
  tablet: { width: 834, height: 1112, label: 'Tablet' },
  mobile: { width: 390, height: 844, label: 'Mobile' },
};
