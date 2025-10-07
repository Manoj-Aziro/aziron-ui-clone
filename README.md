# Aziron UI Starter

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
