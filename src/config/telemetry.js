import { WebTracerProvider } from '@opentelemetry/sdk-trace-web';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { FetchInstrumentation } from '@opentelemetry/instrumentation-fetch';
// import { XMLHttpRequestInstrumentation } from '@opentelemetry/instrumentation-xml-http-request';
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
// import {
//   ConsoleLogRecordExporter,
//   LoggerProvider,
//   SimpleLogRecordProcessor,
// } from '@opentelemetry/sdk-logs';
// import { logs } from '@opentelemetry/api-logs';
// import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
// import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';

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
      //! Do not delete - this automatically instruments api/xmlhttprequest calls
      // new XMLHttpRequestInstrumentation({
      //   propagateTraceHeaderCorsUrls: [
      //     /.+/g, // Propagate to all URLs, for demo purposes
      //   ],
      // }),
    ],
  });

  // const meterProvider = new MeterProvider({
  //   resource,
  //   readers: [
  //     new PeriodicExportingMetricReader({
  //       exporter: new OTLPMetricExporter({
  //         url: 'http://localhost:8080/otlp-http/v1/metrics', // Update with your collector endpoint
  //       }),
  //       exportIntervalMillis: 6000, // Adjust the interval as needed
  //     }),
  //   ],
  // });

  // const meter = meterProvider.getMeter('client-mem');

  // if (performance.memory) {
  //   meter
  //     .createObservableGauge('browser.memory.heap.used', {
  //       description: 'Used JS heap size in bytes',
  //       unit: 'bytes',
  //     })
  //     .addCallback((observableResult) => {
  //       observableResult.observe(performance.memory.usedJSHeapSize);
  //     });

  //   meter
  //     .createObservableGauge('browser.memory.heap.total', {
  //       description: 'Total JS heap size in bytes',
  //       unit: 'bytes',
  //     })
  //     .addCallback((observableResult) => {
  //       observableResult.observe(performance.memory.totalJSHeapSize);
  //     });

  //   meter
  //     .createObservableGauge('browser.memory.heap.limit', {
  //       description: 'JS heap size limit in bytes',
  //       unit: 'bytes',
  //     })
  //     .addCallback((observableResult) => {
  //       observableResult.observe(performance.memory.jsHeapSizeLimit);
  //     });
  // }

  // // Track DOM node count (memory leak indicator)
  // meter
  //   .createObservableGauge('browser.dom.node_count', {
  //     description: 'Number of DOM nodes',
  //     unit: 'nodes',
  //   })
  //   .addCallback((observableResult) => {
  //     observableResult.observe(document.querySelectorAll('*').length);
  //   });
};

// const loggerProvider = new LoggerProvider({
//   processors: [new SimpleLogRecordProcessor(new ConsoleLogRecordExporter())],
// });

//  To create a log record, you first need to get a Logger instance
// const logger = loggerProvider.getLogger('default');

// You can also use global singleton
// logs.setGlobalLoggerProvider(loggerProvider);

// export const logger = logs.getLogger('default');
