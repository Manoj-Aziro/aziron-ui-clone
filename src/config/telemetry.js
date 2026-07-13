import { WebTracerProvider } from '@opentelemetry/sdk-trace-web';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { FetchInstrumentation } from '@opentelemetry/instrumentation-fetch';
import { DocumentLoadInstrumentation } from '@opentelemetry/instrumentation-document-load';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { detectResources, resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { browserDetector } from '@opentelemetry/opentelemetry-browser-detector';
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from '@opentelemetry/core';

const getNormalizedUrl = (url) =>
  String(url || '')
    .trim()
    .replace(/\/+$/, '');
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
const getTraceExportUrl = (otelUrl) => {
  const normalizedUrl = getNormalizedUrl(otelUrl);
  if (!normalizedUrl) {
    return '';
  }

  // Accept both base collector URL and full traces endpoint URL.
  if (/\/v1\/traces$/i.test(normalizedUrl)) {
    return normalizedUrl;
  }

  return `${normalizedUrl}/v1/traces`;
};

export const setupTelemetry = async () => {
  if (!import.meta.env.PROD) {
    return;
  }

  const otelBaseUrl = getNormalizedUrl(import.meta.env.VITE_OTEL_URL);
  const traceExportUrl = getTraceExportUrl(otelBaseUrl);

  if (!traceExportUrl) {
    if (import.meta.env.DEV) {
      console.info('[Aziron] telemetry disabled: VITE_OTEL_URL is not set');
    }
    return;
  }

  const { ZoneContextManager } = await import('@opentelemetry/context-zone');
  const backendBaseUrl = getNormalizedUrl(import.meta.env.VITE_BACKEND_BASE_URL);
  const traceHeaderCorsUrls = [new RegExp(`^${escapeRegExp(otelBaseUrl)}`)];
  const sameOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  if (sameOrigin) {
    traceHeaderCorsUrls.push(new RegExp(`^${escapeRegExp(sameOrigin)}`));
  }

  if (backendBaseUrl) {
    traceHeaderCorsUrls.push(new RegExp(`^${escapeRegExp(backendBaseUrl)}`));
  }

  let resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: 'react-app',
    [ATTR_SERVICE_VERSION]: '1.0.0',
  });

  const detectedResources = detectResources({ detectors: [browserDetector] });
  resource = resource.merge(detectedResources);

  const provider = new WebTracerProvider({
    resource,
    spanProcessors: [
      new BatchSpanProcessor(
        new OTLPTraceExporter({
          url: traceExportUrl,
        }),
        {
          scheduledDelayMillis: 500, // Adjust the delay as needed
        }
      ),
    ],
  });

  // Register the provider
  provider.register({
    contextManager: new ZoneContextManager(),
    propagator: new CompositePropagator({
      propagators: [new W3CBaggagePropagator(), new W3CTraceContextPropagator()],
    }),
  });

  // Register instrumentations
  registerInstrumentations({
    tracerProvider: provider,
    instrumentations: [
      new DocumentLoadInstrumentation(),
      new FetchInstrumentation({
        // Ignore certain URLs from being instrumented
        ignoreUrls: [/localhost:8090\/sockjs-node/, new RegExp(`^${escapeRegExp(traceExportUrl)}`)],
        // Add custom headers to your outgoing requests
        propagateTraceHeaderCorsUrls: traceHeaderCorsUrls,
      }),
    ],
  });
};
