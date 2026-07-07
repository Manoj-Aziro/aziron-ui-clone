---
name: observability-instrumentation
description: Use when a service lacks metrics, traces, or logs and needs instrumentation added before it can be monitored or debugged in production
category: sre
kit: sre
role: Site Reliability Engineer
---

# Observability Instrumentation

## Overview

Adds baseline metrics, traces, and structured logs to a service that currently has none, using OpenTelemetry to export to a collector, plus a starter Grafana dashboard to visualize the new signals.

## When to Use

- A service has no metrics/traces/logs and an incident or debugging session is blocked by lack of visibility.
- A new service is being onboarded and needs baseline instrumentation before it goes to production.
- Existing logs aren't correlated with traces/metrics, making it hard to follow a single request across service hops.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "node",
      "label": "Node.js installed (example runtime for the OpenTelemetry SDK below)",
      "check": {"kind": "binary", "value": "node"},
      "severity": "warn",
      "install": "https://nodejs.org/en/download",
      "docs": "https://opentelemetry.io/docs/languages/js/getting-started/nodejs/"
    }
  ]
}
```

Node.js is only this skill's worked-example runtime — the same OTel SDK/collector/Grafana pattern applies to any language's OpenTelemetry SDK (Python, Go, Java, ...), so this check is advisory (`warn`), not a hard block.

## Workflow

1. Install the OTel SDK and an OTLP exporter: `npm install @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node @opentelemetry/exporter-trace-otlp-http`.
2. Add a single instrumentation entrypoint loaded before the app (`node --require ./instrumentation.js server.js`):
   ```javascript
   // instrumentation.js
   const { NodeSDK } = require('@opentelemetry/sdk-node');
   const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
   const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');

   const sdk = new NodeSDK({
     serviceName: process.env.OTEL_SERVICE_NAME || 'checkout-service',
     traceExporter: new OTLPTraceExporter({ url: 'http://otel-collector:4318/v1/traces' }),
     instrumentations: [getNodeAutoInstrumentations()],
   });
   sdk.start();
   ```
   Auto-instrumentation covers HTTP, common frameworks, and DB clients out of the box — add manual spans only around business logic auto-instrumentation can't see.
3. Point the exporter at a collector, not directly at a backend: run the OpenTelemetry Collector with an OTLP receiver and Prometheus/Tempo/Loki exporters, so the app never needs backend-specific SDKs.
4. Emit metrics the same way — RED (Rate, Errors, Duration) for request-driven code, USE (Utilization, Saturation, Errors) for resources — via the collector's Prometheus exporter, which Prometheus scrapes.
5. Structure logs as JSON with a `trace_id`/`span_id` field pulled from the active OTel context, so a log line can be pivoted to its trace in Grafana (Loki's derived fields or Tempo's trace-to-logs).
6. Build a starter Grafana dashboard with, at minimum: request rate, error rate, p50/p95/p99 latency (from the metrics), and a trace list/exemplars panel (from the traces).
7. Verify end-to-end: generate a request, confirm a trace appears in the tracing backend, its metrics show up in Prometheus, and its log line is correlated by `trace_id`.

## Common Mistakes

- Exporting directly from the app to the tracing backend's proprietary SDK instead of via OTLP + collector — locks the app to one vendor and duplicates work when the backend changes.
- Turning on auto-instrumentation and calling it done — high-value business logic (e.g. "was this order actually charged") often needs manual spans that auto-instrumentation can't infer.
- Logging without a `trace_id`, so logs and traces can never be correlated even though both exist.
- Instrumenting once and never setting an alert/dashboard on the new signals — data nobody looks at doesn't improve MTTR.
