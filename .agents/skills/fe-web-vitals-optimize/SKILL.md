---
name: "Web Vitals Optimize"
description: "Profile and improve Core Web Vitals and bundle size (LCP, CLS, INP, JS payload) with measured, scoped changes, and use when a page is slow, scores poorly on Lighthouse, or ships a bloated bundle."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "frontend"
tags: ["performance", "web-vitals", "lighthouse", "bundle", "optimization"]
icon: "gauge"
prerequisites:
  - id: "node-runtime"
    label: "Node.js 18+ installed"
    check:
      kind: "binary"
      value: "node"
      version: ">=18.0"
    severity: "block"
    install: "Install via nvm: nvm install 18 && nvm use 18"
    docs: "https://nodejs.org/en/download"
  - id: "package-manifest"
    label: "Project package.json present"
    check:
      kind: "file"
      value: "package.json"
    severity: "block"
    install: "Run from the frontend project root that contains package.json"
---

# Web Vitals Optimize

Use this skill to measure and improve Core Web Vitals and JavaScript payload for a slow page.

## Inputs

The affected route, the symptom (slow load, layout shift, sluggish interaction), and the build tooling. Measure before changing anything.

## Safety

- Measure before and after every change; do not ship optimizations without evidence they helped.
- Avoid broad refactors and dependency churn; prefer code-splitting, lazy loading, and asset fixes targeted at observed cost.
- Preserve UI behavior, SEO-critical markup, and accessibility.
- Keep changes scoped to the slow surface.

## Workflow

1. Capture a baseline with Lighthouse and note LCP, CLS, INP, and total blocking time.
   ```bash
   npx lighthouse http://localhost:3000/<route> --output=json --output-path=./lh-baseline.json --quiet
   ```
2. Build and analyze the bundle to find the heaviest modules.
   ```bash
   npm run build && npx source-map-explorer 'dist/**/*.js'
   ```
3. Diagnose the dominant cost: oversized JS, render-blocking assets, unsized images/fonts (CLS), or heavy main-thread work (INP).
4. Apply targeted fixes — route/component code-splitting, dynamic import of heavy deps, image dimensions and `loading`/`fetchpriority`, font-display, memoization for hot renders.
5. Re-measure and compare against the baseline.
   ```bash
   npx lighthouse http://localhost:3000/<route> --output=json --output-path=./lh-after.json --quiet
   ```
6. Validate the build and behavior.
   ```bash
   npm run build && npm run lint
   ```

## Summary

Reports before/after metrics for each vital and bundle size, the specific changes made, the cost they addressed, and any remaining bottlenecks needing backend or infra work.
