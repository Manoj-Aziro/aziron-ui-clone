# Aziron Starter

Kickstart React projects with a batteries-included Vite setup featuring Hot Module Replacement, Tailwind CSS, ESLint + Prettier, and Redux Toolkit.

## Getting Started

```bash
npm install
npm run dev
```

- `npm run dev` – start the Vite dev server with HMR
- `npm run build` – create an optimized production build
- `npm run preview` – locally preview the production build
- `npm run lint` – run ESLint with Prettier integration
- `npm run format` – format source files using Prettier

## Manual Staging Build With Invoice MFE

Staging does not require Jenkins. From this repo, keep `aziron-invoice-ui` checked
out next to `aziron-ui`, then run:

```bash
GITLAB_NPM_TOKEN=<token> npm run stage:invoice-remote
npm run docker:build:staging
```

`stage:invoice-remote` builds the invoice remote with `VITE_INVOICE_BASE=/invoice-mf/`
and stages it into `invoice-mf-dist/`, which the host Dockerfile copies into nginx.
`docker:build:staging` builds `aziron-ui:staging` with
`VITE_INVOICE_MFE_ENABLED=true`.

Useful overrides:

```bash
INVOICE_UI_DIR=/path/to/aziron-invoice-ui npm run stage:invoice-remote
IMAGE_TAG=stg-20260717 npm run docker:build:staging
```

## Version and Build Tracking

The app logs release metadata to the browser console on startup:

```text
[Aziron] release=v<version>+<build> version=<version> build=<build>
```

Use this log line for QA issue reporting and release validation.

- `version`: from `package.json` (`version`) unless `VITE_APP_VERSION` is provided.
- `build`: from `VITE_APP_BUILD_NUMBER` or `BUILD_NUMBER` (CI), else a timestamp fallback.
- `release`: combined format `v<version>+<build>`.

## Project Structure

```
src/
  assets/
  components/
  hooks/
  lib/
  pages/
  redux/
    actions/
    slices/
    reducer.js
    store.js
  utils/
  App.jsx
  App.css
  constants.js
  index.css
  main.jsx
```

## Tooling

- **Vite + React** with React SWC plugin for fast HMR.
- **ESLint** (flat config) using the recommended React, React Hooks, and React Refresh rules plus Prettier compatibility.
- **Prettier** for consistent code formatting.
- **Tailwind CSS** for utility-first styling.
- **Redux Toolkit** for predictable state management with async thunks and slice-based reducers.
