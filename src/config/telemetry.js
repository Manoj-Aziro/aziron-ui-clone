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
import {
  // ConsoleLogRecordExporter,
  LoggerProvider,
  // SimpleLogRecordProcessor,
  BatchLogRecordProcessor,
} from '@opentelemetry/sdk-logs';
import { logs } from '@opentelemetry/api-logs';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';

import store from '@/redux/store';

// TODO: Initialize LoggerProvider inside setupTelemetry only after validating VITE_OTEL_URL, to avoid configuring logging when telemetry is disabled.

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const setupTelemetry = async () => {
  const otelBaseUrl = (import.meta.env.VITE_OTEL_URL || '').trim();

  if (!otelBaseUrl) {
    return;
  }

  const traceExportUrl = new URL(otelBaseUrl + '/v1/traces').toString();

  const backendBaseUrl = (import.meta.env.VITE_BACKEND_BASE_URL || '').trim();
  const propagateUrls = [];

  if (backendBaseUrl) {
    propagateUrls.push(new RegExp(`^${escapeRegExp(backendBaseUrl)}`));
  }

  propagateUrls.push(new RegExp(`^${escapeRegExp(otelBaseUrl)}`));

  const { ZoneContextManager } = await import('@opentelemetry/context-zone');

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
        ignoreUrls: [/localhost:8090\/sockjs-node/, new RegExp(`^${escapeRegExp(otelBaseUrl)}`)],
        // Add custom headers to your outgoing requests
        propagateTraceHeaderCorsUrls: [
          ...propagateUrls, // Propagate only to backend and OTEL collector
        ],
        applyCustomAttributesOnSpan: (span, req, res) => {
          // add user ID as span attribute for tracing
          let pathname = '';
          try {
            pathname = new URL(res.url).pathname;
            // Extract the part after '/api' if it exists
            const apiIndex = pathname.indexOf('/api');
            if (apiIndex !== -1) {
              pathname = pathname.substring(apiIndex + 4);
            }
          } catch {
            // If URL parsing fails, use empty string
            pathname = '';
          }
          span.updateName(`${req.method} ${pathname}`);

          const userId = store?.getState()?.auth?.user?.email || 'failed-to-get-from-store';
          // const userId = localStorage.getItem('userId');
          if (userId) {
            span.setAttribute('enduser.id', userId);
          }
        },
      }),
      //! Do not delete - this automatically instruments api/xmlhttprequest calls
      // new XMLHttpRequestInstrumentation({
      //   propagateTraceHeaderCorsUrls: [
      //     /.+/g, // Propagate to all URLs, for demo purposes
      //   ],
      // }),
    ],
  });

  const meterProvider = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: new URL(otelBaseUrl + '/v1/metrics').toString(),
          // url: 'http://localhost:8080/otlp-http/v1/metrics',
        }),
        exportIntervalMillis: 60 * 1_000 * 3, // Adjust the interval as needed
      }),
    ],
  });

  const meter = meterProvider.getMeter('client-mem');

  if (window.performance.memory) {
    meter
      .createObservableGauge('browser.memory.heap.used', {
        description: 'Used JS heap size in bytes',
        unit: 'bytes',
      })
      .addCallback((observableResult) => {
        observableResult.observe(window.performance.memory.usedJSHeapSize);
      });

    meter
      .createObservableGauge('browser.memory.heap.total', {
        description: 'Total JS heap size in bytes',
        unit: 'bytes',
      })
      .addCallback((observableResult) => {
        observableResult.observe(window.performance.memory.totalJSHeapSize);
      });

    meter
      .createObservableGauge('browser.memory.heap.limit', {
        description: 'JS heap size limit in bytes',
        unit: 'bytes',
      })
      .addCallback((observableResult) => {
        observableResult.observe(window.performance.memory.jsHeapSizeLimit);
      });
  }

  // Track DOM node count (memory leak indicator)
  meter
    .createObservableGauge('browser.dom.node_count', {
      description: 'Number of DOM nodes',
      unit: 'nodes',
    })
    .addCallback((observableResult) => {
      observableResult.observe(document.querySelectorAll('*').length);
    });
};

const loggerProvider = new LoggerProvider({
  // processors: [new SimpleLogRecordProcessor(new ConsoleLogRecordExporter())],
  processors: [
    new BatchLogRecordProcessor(
      new OTLPLogExporter({
        url: `${import.meta.env.VITE_OTEL_URL}/v1/logs`,
      })
    ),
  ],
});

// //  To create a log record, you first need to get a Logger instance
// export const logger = loggerProvider.getLogger('default');

// You can also use global singleton
logs.setGlobalLoggerProvider(loggerProvider);

export const logger = logs.getLogger('default');
