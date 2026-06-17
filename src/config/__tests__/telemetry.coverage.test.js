import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mock every OpenTelemetry dependency so setupTelemetry can run its full
// "production" code path without touching the network, zones, or real SDK
// internals. The mocks record constructor args so we can assert on the
// behaviour (URLs, propagators, instrumentations) that telemetry.js drives.
// ---------------------------------------------------------------------------
const otel = vi.hoisted(() => {
  const registerSpy = vi.fn();
  const mergeSpy = vi.fn();
  const mergedResource = { merged: true };
  const baseResource = {
    base: true,
    merge: vi.fn((other) => {
      mergeSpy(other);
      return mergedResource;
    }),
  };

  return {
    registerSpy,
    mergeSpy,
    baseResource,
    mergedResource,

    WebTracerProvider: vi.fn(function WebTracerProvider(opts) {
      this.opts = opts;
      this.register = registerSpy;
    }),
    registerInstrumentations: vi.fn(),
    FetchInstrumentation: vi.fn(function FetchInstrumentation(opts) {
      this.opts = opts;
      this.kind = 'fetch';
    }),
    DocumentLoadInstrumentation: vi.fn(function DocumentLoadInstrumentation() {
      this.kind = 'document-load';
    }),
    BatchSpanProcessor: vi.fn(function BatchSpanProcessor(exporter, cfg) {
      this.exporter = exporter;
      this.cfg = cfg;
    }),
    OTLPTraceExporter: vi.fn(function OTLPTraceExporter(opts) {
      this.opts = opts;
    }),
    detectResources: vi.fn(() => ({ detected: true })),
    resourceFromAttributes: vi.fn(() => otel.baseResource),
    browserDetector: { name: 'browser-detector' },
    CompositePropagator: vi.fn(function CompositePropagator(opts) {
      this.opts = opts;
    }),
    W3CBaggagePropagator: vi.fn(function W3CBaggagePropagator() {
      this.kind = 'baggage';
    }),
    W3CTraceContextPropagator: vi.fn(function W3CTraceContextPropagator() {
      this.kind = 'tracecontext';
    }),
    ZoneContextManager: vi.fn(function ZoneContextManager() {
      this.kind = 'zone';
    }),
  };
});

vi.mock('@opentelemetry/sdk-trace-web', () => ({
  WebTracerProvider: otel.WebTracerProvider,
}));
vi.mock('@opentelemetry/instrumentation', () => ({
  registerInstrumentations: otel.registerInstrumentations,
}));
vi.mock('@opentelemetry/instrumentation-fetch', () => ({
  FetchInstrumentation: otel.FetchInstrumentation,
}));
vi.mock('@opentelemetry/instrumentation-document-load', () => ({
  DocumentLoadInstrumentation: otel.DocumentLoadInstrumentation,
}));
vi.mock('@opentelemetry/sdk-trace-base', () => ({
  BatchSpanProcessor: otel.BatchSpanProcessor,
}));
vi.mock('@opentelemetry/exporter-trace-otlp-http', () => ({
  OTLPTraceExporter: otel.OTLPTraceExporter,
}));
vi.mock('@opentelemetry/resources', () => ({
  detectResources: otel.detectResources,
  resourceFromAttributes: otel.resourceFromAttributes,
}));
vi.mock('@opentelemetry/semantic-conventions', () => ({
  ATTR_SERVICE_NAME: 'service.name',
  ATTR_SERVICE_VERSION: 'service.version',
}));
vi.mock('@opentelemetry/opentelemetry-browser-detector', () => ({
  browserDetector: otel.browserDetector,
}));
vi.mock('@opentelemetry/core', () => ({
  CompositePropagator: otel.CompositePropagator,
  W3CBaggagePropagator: otel.W3CBaggagePropagator,
  W3CTraceContextPropagator: otel.W3CTraceContextPropagator,
}));
// Dynamic import inside setupTelemetry.
vi.mock('@opentelemetry/context-zone', () => ({
  ZoneContextManager: otel.ZoneContextManager,
}));

import { setupTelemetry } from '../telemetry';

describe('config/telemetry setupTelemetry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns early (no SDK setup) when not running in PROD', async () => {
    vi.stubEnv('PROD', false);

    const result = await setupTelemetry();

    expect(result).toBeUndefined();
    expect(otel.WebTracerProvider).not.toHaveBeenCalled();
    expect(otel.registerInstrumentations).not.toHaveBeenCalled();
    expect(otel.resourceFromAttributes).not.toHaveBeenCalled();
  });

  it('logs a disabled notice and bails out when VITE_OTEL_URL is missing (PROD + DEV)', async () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_OTEL_URL', '');

    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const result = await setupTelemetry();

    expect(result).toBeUndefined();
    expect(infoSpy).toHaveBeenCalledWith(
      '[Aziron] telemetry disabled: VITE_OTEL_URL is not set'
    );
    expect(otel.WebTracerProvider).not.toHaveBeenCalled();

    infoSpy.mockRestore();
  });

  it('bails out silently when VITE_OTEL_URL is missing in PROD and not DEV', async () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_OTEL_URL', '   '); // whitespace normalizes to empty

    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const result = await setupTelemetry();

    expect(result).toBeUndefined();
    expect(infoSpy).not.toHaveBeenCalled();
    expect(otel.WebTracerProvider).not.toHaveBeenCalled();

    infoSpy.mockRestore();
  });

  it('configures the full tracing pipeline and appends /v1/traces to a base URL', async () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_OTEL_URL', 'https://collector.example.com/');
    vi.stubEnv('VITE_BACKEND_BASE_URL', 'https://api.example.com');

    await setupTelemetry();

    // Resource is built from service attributes and merged with detected ones.
    expect(otel.resourceFromAttributes).toHaveBeenCalledWith({
      'service.name': 'react-app',
      'service.version': '1.0.0',
    });
    expect(otel.detectResources).toHaveBeenCalledWith({
      detectors: [otel.browserDetector],
    });
    expect(otel.mergeSpy).toHaveBeenCalledWith({ detected: true });

    // Exporter URL: trailing slash stripped, /v1/traces appended.
    expect(otel.OTLPTraceExporter).toHaveBeenCalledWith({
      url: 'https://collector.example.com/v1/traces',
    });

    // BatchSpanProcessor receives the exporter and the scheduled delay.
    expect(otel.BatchSpanProcessor).toHaveBeenCalledTimes(1);
    const bspCfg = otel.BatchSpanProcessor.mock.calls[0][1];
    expect(bspCfg).toEqual({ scheduledDelayMillis: 500 });

    // Provider constructed with the merged resource + span processors.
    expect(otel.WebTracerProvider).toHaveBeenCalledTimes(1);
    const providerOpts = otel.WebTracerProvider.mock.calls[0][0];
    expect(providerOpts.resource).toBe(otel.mergedResource);
    expect(providerOpts.spanProcessors).toHaveLength(1);

    // Provider registered with a zone context manager + composite propagator.
    expect(otel.registerSpy).toHaveBeenCalledTimes(1);
    const registerArgs = otel.registerSpy.mock.calls[0][0];
    expect(registerArgs.contextManager).toBeInstanceOf(otel.ZoneContextManager);
    expect(registerArgs.propagator).toBeInstanceOf(otel.CompositePropagator);
    expect(otel.CompositePropagator).toHaveBeenCalledWith({
      propagators: [
        expect.any(otel.W3CBaggagePropagator),
        expect.any(otel.W3CTraceContextPropagator),
      ],
    });

    // Instrumentations registered against the provider.
    expect(otel.registerInstrumentations).toHaveBeenCalledTimes(1);
    const instArgs = otel.registerInstrumentations.mock.calls[0][0];
    expect(instArgs.tracerProvider).toBe(otel.WebTracerProvider.mock.instances[0]);
    expect(instArgs.instrumentations).toHaveLength(2);

    // Fetch instrumentation: ignoreUrls + propagateTraceHeaderCorsUrls.
    const fetchOpts = otel.FetchInstrumentation.mock.calls[0][0];
    expect(Array.isArray(fetchOpts.ignoreUrls)).toBe(true);
    expect(fetchOpts.ignoreUrls).toHaveLength(2);
    expect(fetchOpts.ignoreUrls[1]).toBeInstanceOf(RegExp);
    // The traces endpoint should be matched (escaped) by the second ignoreUrl.
    expect(fetchOpts.ignoreUrls[1].test('https://collector.example.com/v1/traces')).toBe(true);

    // CORS propagation list: otel base, same-origin (jsdom), backend base.
    const corsUrls = fetchOpts.propagateTraceHeaderCorsUrls;
    expect(Array.isArray(corsUrls)).toBe(true);
    expect(corsUrls.length).toBe(3);
    expect(corsUrls[0].test('https://collector.example.com/anything')).toBe(true);
    expect(corsUrls[2].test('https://api.example.com/v1/foo')).toBe(true);
  });

  it('does not double-append when VITE_OTEL_URL already ends with /v1/traces', async () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_OTEL_URL', 'https://collector.example.com/v1/traces');
    vi.stubEnv('VITE_BACKEND_BASE_URL', '');

    await setupTelemetry();

    expect(otel.OTLPTraceExporter).toHaveBeenCalledWith({
      url: 'https://collector.example.com/v1/traces',
    });

    // With no backend base URL and same-origin present in jsdom, the CORS list
    // has just the otel base and the same-origin entries.
    const fetchOpts = otel.FetchInstrumentation.mock.calls[0][0];
    expect(fetchOpts.propagateTraceHeaderCorsUrls.length).toBe(2);
  });
});
