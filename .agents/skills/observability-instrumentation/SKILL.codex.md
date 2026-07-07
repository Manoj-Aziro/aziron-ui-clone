---
name: observability-instrumentation
description: Use when a service lacks metrics, traces, or logs and needs instrumentation added before it can be monitored or debugged in production
category: sre
kit: sre
role: Site Reliability Engineer
provider: codex
---

# Observability Instrumentation (Codex CLI)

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

Node.js is only this skill's worked-example runtime — the same OTel SDK/collector/Grafana pattern applies to any language's OpenTelemetry SDK (Python, Go, Java, ...), so this check is advisory (`warn`), not a hard block. If the target service is in another language, use its OTel SDK instead; the collector/dashboard steps stay the same.

## Workflow

Run package installs and verification commands through Codex's sandboxed shell exec tool, and use `apply_patch` for the instrumentation entrypoint and dashboard-as-code files.

1. Detect the service's actual language/runtime and package manager from the repo before assuming Node — check `package.json`/`go.mod`/`requirements.txt` etc. rather than guessing.
2. Install the OTel SDK and OTLP exporter via shell exec, e.g. for Node: `npm install @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node @opentelemetry/exporter-trace-otlp-http` (network access may need to be enabled in the sandbox profile; ask the user if the install fails outright).
3. Ask the user for the actual collector endpoint (`http://otel-collector:4318/v1/traces` is a placeholder) rather than hardcoding one — pointing an exporter at the wrong endpoint silently drops all telemetry with no error. Write the instrumentation entrypoint with the confirmed endpoint:
   ```javascript
   // instrumentation.js
   const { NodeSDK } = require('@opentelemetry/sdk-node');
   const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
   const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');

   const sdk = new NodeSDK({
     serviceName: process.env.OTEL_SERVICE_NAME || 'checkout-service',
     traceExporter: new OTLPTraceExporter({ url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT }),
     instrumentations: [getNodeAutoInstrumentations()],
   });
   sdk.start();
   ```
4. Confirm a collector exists/is reachable (`curl -s <collector-health-endpoint>` via shell exec) before assuming metrics/traces will flow.
5. Add structured JSON logging with a `trace_id`/`span_id` field pulled from the active OTel context; patch the existing logger rather than introducing a second logging library.
6. Add a starter Grafana dashboard (as dashboard-as-code if the repo already manages dashboards that way, otherwise document the panels to add manually): request rate, error rate, p50/p95/p99 latency, and a trace list/exemplars panel.
7. Verify end-to-end via shell exec: issue a request against the instrumented service, then check (via `curl` against the backend's query API) that a trace, its metrics, and its correlated log line all appear.

## Common Mistakes

- Hardcoding a placeholder collector URL instead of confirming the real one with the user — telemetry silently vanishes with no error to catch it.
- Exporting directly from the app to the tracing backend's proprietary SDK instead of via OTLP + collector.
- Turning on auto-instrumentation and calling it done — high-value business logic often needs manual spans that auto-instrumentation can't infer.
- Adding a second logging library instead of extending the existing one, fragmenting how logs are structured across the codebase.
- Instrumenting once and never confirming via shell exec that data actually arrived end-to-end.
