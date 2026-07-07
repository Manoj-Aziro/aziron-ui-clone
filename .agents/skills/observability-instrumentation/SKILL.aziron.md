---
name: observability-instrumentation
description: Use when a service lacks metrics, traces, or logs and needs instrumentation added before it can be monitored or debugged in production
category: sre
kit: sre
role: Site Reliability Engineer
provider: aziron
---

# Observability Instrumentation (Aziron)

## Overview

Adds baseline metrics, traces, and structured logs to a service that currently has none, using OpenTelemetry to export to a collector, plus a starter Grafana dashboard to visualize the new signals. `aziron skill install observability-instrumentation` already checked for `node` (this skill's worked-example runtime) before this skill was deployed — this document is what to do next.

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

1. If the `node` warning fired during install and the target service is in a different language, translate the steps below using that language's OTel SDK (`opentelemetry-python`, `go.opentelemetry.io/otel`, etc.) — the collector/dashboard steps are language-agnostic.
2. Install the OTel SDK and an OTLP exporter: `npm install @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node @opentelemetry/exporter-trace-otlp-http`.
3. Add a single instrumentation entrypoint loaded before the app (`node --require ./instrumentation.js server.js`):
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
4. Point the exporter at a collector, not directly at a backend: run the OpenTelemetry Collector with an OTLP receiver and Prometheus/Tempo/Loki exporters.
5. Emit metrics the same way — RED for request-driven code, USE for resources — via the collector's Prometheus exporter.
6. Structure logs as JSON with a `trace_id`/`span_id` field pulled from the active OTel context so logs and traces correlate.
7. Build a starter Grafana dashboard with request rate, error rate, p50/p95/p99 latency, and a trace list/exemplars panel.
8. Verify end-to-end: generate a request, confirm a trace appears in the tracing backend, its metrics show up in Prometheus, and its log line is correlated by `trace_id`.

## Common Mistakes

- Exporting directly from the app to the tracing backend's proprietary SDK instead of via OTLP + collector — locks the app to one vendor and duplicates work when the backend changes.
- Turning on auto-instrumentation and calling it done — high-value business logic often needs manual spans that auto-instrumentation can't infer.
- Logging without a `trace_id`, so logs and traces can never be correlated even though both exist.
- Instrumenting once and never setting an alert/dashboard on the new signals — data nobody looks at doesn't improve MTTR.
