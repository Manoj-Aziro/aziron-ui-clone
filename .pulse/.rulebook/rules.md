# Aziron UI Engineering Rules

> Repository-specific rules for contributors, reviewers, and AI assistants working on the
> Aziron Vite + React application.

## 1. Scope and rule priority

These rules apply to application code, tests, configuration, and assets in this repository.

- **MUST** means the rule is required unless an approved exception is documented.
- **SHOULD** means follow the rule unless the surrounding code gives a concrete reason not to.
- **MAY** means the choice is optional and should be based on the feature's needs.
- `eslint.config.js`, `prettier.config.js`, `vite.config.js`, `vitest.config.js`, and
  `playwright.config.js` are the source of truth for mechanically enforced behavior.
- When this document and an enforced configuration disagree, follow the configuration and update
  this document in the same change.
- Match the conventions of the feature being edited. Improve inconsistent legacy code gradually;
  do not rewrite unrelated files only to satisfy a preferred pattern.

## 2. Current project stack

This is a JavaScript project, not a TypeScript project.

| Concern                | Repository standard                                                   |
| ---------------------- | --------------------------------------------------------------------- |
| Build and development  | Vite with `@vitejs/plugin-react-swc`                                  |
| UI runtime             | React and React DOM                                                   |
| Language and modules   | JavaScript/JSX with ECMAScript modules                                |
| Routing                | React Router                                                          |
| Server state           | TanStack Query                                                        |
| Shared client state    | Redux Toolkit and React Redux                                         |
| HTTP                   | Shared Axios-based `src/lib/apiClient`                                |
| Styling                | Tailwind CSS, existing CSS, Radix primitives, and `src/components/ui` |
| Forms and validation   | Existing React Hook Form, Zod, or Valibot patterns where appropriate  |
| Unit/component tests   | Vitest, Testing Library, and `user-event`                             |
| End-to-end tests       | Playwright                                                            |
| Formatting and linting | Prettier and ESLint flat config                                       |

Do not add TypeScript files, a second state library, a second HTTP client, or a new styling system
without an explicit project-level decision.

## 3. Change discipline

- Read the nearest related component, hook, service, and test before changing code.
- Search for an existing primitive, helper, endpoint, query key, or validation schema before
  creating another one.
- Keep changes focused on the requested behavior. Do not mix feature work with unrelated cleanup.
- Preserve public behavior and existing API contracts unless the requirement explicitly changes
  them.
- Do not add a dependency when a small implementation or an existing dependency solves the need.
- Do not leave dead code, commented-out implementations, debug statements, unused imports, or
  unexplained TODOs.
- Comments must explain intent, constraints, or non-obvious tradeoffs. Do not narrate obvious code.
- Generated files, build output, coverage output, and secrets must not be committed.

## 4. Architecture and ownership

Use the following direction for new feature code:

```text
Route/Page/Layout
       ↓
Feature and UI Components
       ↓
Hooks or event handlers
       ↓
Services
       ↓
src/lib/apiClient
       ↓
Backend API
```

The layers are responsibilities, not a requirement to create a wrapper at every level.

- Components MUST NOT call `fetch`, Axios, or backend URLs directly.
- Backend requests MUST go through a service and the shared `apiClient`.
- Use a custom hook when logic is stateful, reused, or coordinates React lifecycle behavior. Do not
  create a hook that only renames one service call.
- Use TanStack Query hooks for cacheable server state. A simple user-triggered service call may be
  handled by a focused event handler when caching is unnecessary.
- Pages own route-level composition and orchestration. Reusable UI belongs in components.
- Services own transport calls and response normalization; they must not render UI, show toasts,
  or depend on React.
- Utilities should be deterministic and side-effect free unless their name and location clearly
  describe an integration concern.

### Directory responsibilities

| Path                             | Responsibility                                        |
| -------------------------------- | ----------------------------------------------------- |
| `src/pages`                      | Route-level screens and feature-local route modules   |
| `src/layouts`                    | Shared page shells and layout composition             |
| `src/components/ui`              | Reusable low-level design-system primitives           |
| `src/components/<feature>`       | Reusable feature components                           |
| `src/hooks`                      | Shared React hooks                                    |
| `src/pages/<feature>/hooks`      | Hooks used only by that feature                       |
| `src/services`                   | Backend/domain service functions                      |
| `src/lib`                        | Foundational clients and cross-cutting infrastructure |
| `src/redux`                      | Redux store, slices, middleware, and thunks           |
| `src/utils`                      | Reusable non-React helpers                            |
| `src/constants` and `src/config` | Stable constants and runtime configuration            |
| `src/i18n`                       | Translation configuration and resources               |
| `src/assets`                     | Imported application assets                           |
| `src/test`                       | Shared test setup and helpers                         |

Feature-local code SHOULD stay with its feature until it has a real second consumer.

## 5. File creation and organization

Before creating a file:

1. Confirm an equivalent file or export does not already exist.
2. Choose the narrowest directory that owns the behavior.
3. Follow the naming and export pattern used by neighboring files.
4. Add or update tests in the same change when behavior changes.

Rules for new files:

- Use `.jsx` for files that contain JSX and `.js` for files that do not.
- Use ECMAScript `import`/`export`; do not introduce CommonJS in browser source.
- Use `PascalCase.jsx` for new components, pages, and layouts.
- Use `useThing.js` for new hooks. A hook function MUST start with `use`.
- Use descriptive `camelCase.js` names for services, utilities, configuration, and data modules.
- Use `UPPER_SNAKE_CASE` for true module constants, not for ordinary variables.
- Co-locate feature-specific tests in the area's existing `__tests__` directory or beside the
  module when that area already uses adjacent tests.
- Name tests `*.test.js` or `*.test.jsx`. Add `*.coverage.test.*` only when the existing coverage
  workflow specifically requires a separate targeted suite; otherwise extend the behavioral test.
- Do not add an `index.js` barrel solely to shorten imports. Use one only when the directory already
  exposes a deliberate public API.
- Do not create one file per tiny helper. Keep private helpers beside their sole consumer.
- Do not put several unrelated components or domains in one file.

There is no arbitrary line-count limit. Split a file when it has multiple reasons to change, cannot
be tested in isolation, repeats a substantial JSX section, or mixes rendering with reusable domain
logic.

## 6. Imports and exports

Group imports in this order, with a blank line between groups:

1. React and third-party packages.
2. Repository imports using the `@/` alias.
3. Relative imports.
4. Styles or side-effect-only imports.

Additional rules:

- Use `@/` for imports that cross feature or top-level directory boundaries.
- Use relative imports for modules in the same small feature directory.
- Remove unused imports and avoid circular dependencies.
- Import only the React APIs used; the automatic JSX runtime does not require a default React
  import. Follow an existing `React.useX` style when editing a file that consistently uses it.
- Prefer named exports for reusable helpers and components.
- Route components loaded with `lazy(() => import(...))` MUST provide the default export expected
  by the current routing pattern.
- Do not duplicate an exported value under multiple names without a compatibility reason.

## 7. JavaScript and function rules

- Use `const` by default and `let` only when reassignment is required. Never use `var`.
- Use strict equality, object shorthand, template literals, optional chaining, and nullish
  coalescing where they make intent clearer.
- Use guard clauses to handle invalid, empty, loading, and error conditions early.
- Avoid nested ternaries and deeply nested conditionals.
- A function SHOULD perform one coherent task and have a name that describes its result or action.
- Name actions with verbs (`fetchUsers`, `buildPayload`, `handleSubmit`) and booleans with `is`,
  `has`, `can`, or `should`.
- Do not mutate props, state, hook arguments, cached query data, or shared module values. Return new
  arrays and objects when updating data.
- Prefer pure functions for transformations and move them out of components when they are reused or
  independently testable.
- Prefer an options object when a function would otherwise take several positional arguments or
  multiple booleans.
- Validate required identifiers and external payloads at boundaries. Do not spread unknown API data
  into state or JSX without checking its shape.
- Use JSDoc for non-obvious public contracts, complex payload shapes, and important invariants. Do
  not add JSDoc that merely repeats the function name.

### Async functions

- Return a promise directly for a simple service pass-through.
- Use `async`/`await` when transforming a response, coordinating calls, or adding meaningful error
  context.
- Do not catch an error only to log and rethrow the same error.
- Never swallow failures. Either handle them fully or let them propagate to the responsible UI or
  query layer.
- Support cancellation with `AbortController` or the library-provided signal for requests,
  subscriptions, polling, and long-running work where lifecycle changes can make results stale.

## 8. React component rules

- Write function components. Do not add class components.
- Component names MUST use PascalCase and components MUST be rendered through JSX, not called as
  ordinary functions.
- Keep render logic pure and idempotent. Side effects belong in event handlers or effects.
- Destructure props and use explicit prop names. Avoid catch-all `data`, `config`, or `options` props
  unless they represent a documented domain object.
- Use parameter defaults for optional props when a stable default exists.
- Public reusable JavaScript components SHOULD declare `PropTypes` for meaningful runtime contracts.
  Small private subcomponents MAY rely on clear local usage; complex shapes still need PropTypes or
  focused JSDoc.
- Prefer composition and `children` over large collections of mode flags.
- Keep feature-specific state near the component that owns it.
- Use stable domain identifiers for list keys. Array indexes are acceptable only for static lists
  that cannot reorder, insert, or delete.
- Extract complex conditions and transformations before the JSX return.
- Every data-backed screen MUST define appropriate loading, error, empty, and success states.
- Use an error boundary around route or feature areas that can fail independently.

## 9. Hooks and effects

- Call hooks only at the top level of React components or custom hooks, before conditional returns.
- Never call hooks inside loops, conditions, callbacks, or ordinary utility functions.
- Custom hooks MUST start with `use` and SHOULD return a small, stable, documented API.
- Do not use an effect to derive render data from props or state. Calculate inexpensive derived data
  during render and use `useMemo` only for demonstrably expensive calculations.
- Use an effect only to synchronize with an external system such as a subscription, timer, browser
  API, imperative library, or manually managed request.
- Each effect SHOULD synchronize one concern and MUST declare all dependencies.
- Do not disable hook dependency lint rules to force an effect to run. Refactor the code or document
  a rare, precise exception.
- Clean up timers, observers, listeners, subscriptions, streams, and in-flight work.
- Avoid mirroring props into state. When local draft state is genuinely required, define when and
  why it resets.
- Use `useCallback`, `useMemo`, and `React.memo` only for a measured render problem or a required
  stable dependency, not by default.

## 10. State management

Choose state by ownership:

| State kind                               | Preferred owner                   |
| ---------------------------------------- | --------------------------------- |
| Temporary UI state                       | Local `useState`/`useReducer`     |
| Values derived from current inputs       | Calculate during render           |
| Cacheable backend data                   | TanStack Query                    |
| Shared application/client workflow state | Existing Redux Toolkit slice      |
| State shared by a small subtree          | Existing or focused React context |
| URL-addressable filters and selection    | Router/search parameters          |

- Keep one source of truth. Do not copy query, Redux, context, or prop data into local state without
  a defined editing or synchronization model.
- Do not add global state for a value used by one component tree.
- Update Redux state through slices/thunks and preserve serializable state and actions.
- Do not store DOM nodes, promises, controllers, or large server responses in Redux.

### TanStack Query

- Query keys MUST be stable, serializable, and include every input used by the query function.
- Keep feature query-key factories or constants together so invalidation is consistent.
- Use `enabled` for queries that require an identifier or prerequisite.
- Choose `staleTime`, polling, focus refetching, and retry behavior deliberately; do not copy values
  without understanding the feature's freshness needs.
- Mutations MUST invalidate or update all affected cached queries after success.
- Do not use effects to copy successful query data into another server-state store.

## 11. Services and API calls

- All standard HTTP requests MUST use `src/lib/apiClient`.
- Reuse endpoint definitions from `src/constants` instead of embedding backend URL strings.
- Keep authentication, common headers, base URL handling, and common response/error behavior in the
  shared client.
- A service function should represent a domain operation, accept validated inputs, and return a
  predictable result.
- Normalize response data in one clear layer. Do not make consumers guess whether otherwise similar
  functions return an Axios response or `response.data`.
- Build query parameters with `params` or `URLSearchParams`; encode user-provided values.
- Never place UI state, navigation, JSX, or toast calls in a service.
- Present actionable user feedback in the component/hook layer while preserving useful error context
  for diagnostics.

## 12. Styling and design-system rules

- Reuse `src/components/ui` and existing feature primitives before creating a new control.
- Use Tailwind utilities as the default component styling approach and `cn` for conditional class
  composition.
- Use existing theme tokens and semantic colors. Avoid hard-coded colors when a token exists.
- Use CSS for global rules, reusable complex selectors, keyframes, or behavior that is clearer than a
  long utility string.
- Do not introduce CSS Modules, CSS-in-JS, Styled Components, Emotion, or another design system
  without approval.
- Inline styles are acceptable only for truly dynamic calculated values that cannot be represented
  cleanly with existing classes or CSS variables.
- New UI MUST work with the repository's supported themes and at relevant responsive breakpoints.
- Avoid copying large class strings across files; promote a real repeated primitive or variant.

## 13. Accessibility

Accessibility regressions block completion.

- Prefer semantic HTML before adding ARIA.
- Every form control MUST have an accessible name and its errors must be associated with the field.
- Interactive behavior MUST be reachable and operable by keyboard.
- Use a real `button` or link for actions and navigation; do not make a plain `div` clickable.
- Dialogs, menus, popovers, and tooltips SHOULD use the existing accessible Radix/UI primitives.
- Preserve visible focus and return focus appropriately when overlays close.
- Images need meaningful `alt` text or empty `alt` when decorative.
- Icon-only controls need an accessible label.
- Announce important asynchronous status changes where needed without creating noisy live regions.
- Do not rely on color alone to communicate status, and respect reduced-motion preferences.

## 14. Forms and validation

- Use native form semantics and submit behavior.
- Keep simple forms simple; use the existing React Hook Form pattern for complex or reusable forms.
- Use an existing Zod/Valibot schema or shared validator when the same contract appears in multiple
  places.
- Client validation improves usability but never replaces backend validation.
- Show specific, actionable errors near the relevant field and preserve entered data after failure.
- Prevent accidental duplicate submission and show progress for asynchronous submission.
- Normalize values at a clear boundary; do not scatter trimming, date conversion, and numeric parsing
  throughout JSX.

## 15. Vite and browser best practices

- Browser source MUST read environment values from `import.meta.env`, not `process.env`.
- Client-exposed variables MUST use the `VITE_` prefix. Treat every `VITE_*` value as public because
  it is bundled into client code; never store a secret in it.
- Environment values are strings. Parse and validate booleans, numbers, URLs, and required values
  before use.
- Prefer Vite's built-ins such as `import.meta.env.DEV`, `PROD`, `MODE`, and `BASE_URL` when they
  express the requirement.
- Import processed source assets from `src/assets`. Use `public` only for files that require a stable
  root URL or must retain their exact filename.
- Route-level and genuinely heavy feature code SHOULD be loaded with top-level `lazy` imports and a
  useful `Suspense` fallback. Never declare a lazy component inside another component.
- Keep React Fast Refresh boundaries clean: component modules should primarily export components;
  move unrelated helpers/constants when the ESLint rule reports a boundary problem.
- Do not import Node-only modules into browser code. Node APIs belong in Vite config, scripts, or the
  Electron process.
- Evaluate bundle size and browser compatibility before adding a large package or polyfill.
- Changes to routes, asset URLs, caching, or service-worker behavior MUST consider both web and the
  Electron-relative build configured by this repository.

## 16. Security and privacy

- Never commit credentials, tokens, private keys, real customer data, or secret-bearing `.env`
  files.
- Never log authentication data, personal data, full request bodies, or sensitive file contents.
- Treat route parameters, search parameters, local storage, uploaded files, API responses, and
  cross-window messages as untrusted input.
- Validate data before use and encode values placed in URLs.
- Avoid `dangerouslySetInnerHTML`. When trusted product behavior requires HTML, sanitize it with the
  existing DOMPurify dependency and test unsafe input.
- Do not bypass the shared authentication/client behavior with a one-off request.
- Preserve authorization checks in routing and UI, but never treat client-side checks as backend
  authorization.
- Restrict accepted file types and sizes in the UI while expecting the backend to validate again.

## 17. Errors, logging, and user feedback

- Do not use `console.log` in application code. ESLint permits `console.warn` and `console.error` for
  unexpected diagnostic conditions.
- Logs must contain useful context without sensitive data.
- User-facing messages should explain what failed and what the user can do next; do not expose raw
  stack traces or internal server details.
- Do not convert distinct failures into a misleading success or empty state.
- Use error boundaries for render failures and local error handling for expected operational
  failures.
- Retry only operations that are safe to retry, and avoid unbounded retry loops.

## 18. Performance

- Measure before optimizing. Prefer simpler code until profiling identifies a problem.
- Avoid duplicated state, repeated parsing, and expensive work during render.
- Lazy-load route-level or unusually heavy features; do not split every small component.
- Virtualize genuinely large lists using the repository's existing virtualization tools.
- Keep props stable when required by an optimized child, but do not blanket-wrap functions and
  values in memoization hooks.
- Clean up subscriptions and abort stale work to prevent memory leaks and race conditions.
- When changing a dependency, lazy route, document renderer, flow editor, or telemetry package,
  consider bundle/chunk impact and run a production build.

## 19. Testing rules

Behavior changes require tests proportional to their risk.

- Test observable behavior, not component internals or implementation details.
- Prefer accessible Testing Library queries such as role, label, and visible text. Use test IDs only
  when no semantic query fits.
- Prefer `userEvent` for real user interactions. Use `fireEvent` for lower-level events that cannot
  be expressed appropriately with `userEvent`.
- Cover the happy path, relevant boundary cases, loading/empty/error states, and regression scenario.
- Keep tests deterministic: control time, randomness, network responses, observers, and browser APIs.
- Mock at a clear boundary. Component tests normally mock services or network behavior; service tests
  mock `apiClient`.
- Reset mocks, fake timers, and global stubs so tests can run in any order and in parallel.
- Avoid brittle snapshots of large JSX trees and assertions on Tailwind implementation details unless
  styling is the behavior under test.
- Use Vitest for units, hooks, components, services, and reducers. Use Playwright for critical
  browser workflows and integration across routes.
- Do not make unit tests call live services or require developer-specific credentials.
- Fix flaky tests at the cause; do not add arbitrary sleeps or retries to hide them.

## 20. Required verification

Run the narrowest relevant checks while developing, then expand according to risk.

```bash
# Changed JavaScript/JSX files
npx eslint path/to/file.js path/to/component.jsx
npx prettier --check path/to/file.js path/to/component.jsx

# Focused unit/component test
npm run test:unit:run -- path/to/module.test.jsx

# Repository-wide static checks
npm run lint
npm run format:check

# Production integration check
npm run build

# End-to-end tests when a critical browser workflow changes
npm run test:e2e
```

A change is complete when:

- the requested behavior and important failure states work;
- relevant tests are added or updated and pass;
- changed code passes ESLint and Prettier;
- a production build passes when routes, Vite configuration, dependencies, environment behavior,
  assets, PWA/Electron behavior, or code splitting changed;
- accessibility, security, and responsive behavior were checked where relevant;
- no unrelated files or generated artifacts are included.

## 21. Prohibited shortcuts

Do not:

- add TypeScript-only examples or rules to this JavaScript repository;
- call backend APIs directly from components;
- suppress ESLint, hook dependency, or query dependency rules without a documented reason;
- use unstable list keys for dynamic lists;
- mutate props, state, query cache values, or Redux state outside Redux Toolkit reducers;
- use effects for ordinary derived values or event-driven work;
- add secrets to `VITE_*` variables;
- render unsanitized HTML;
- add a new library or abstraction without checking existing capabilities;
- create duplicate `utils`, constants, components, or service methods;
- weaken tests or remove coverage merely to make a change pass;
- refactor unrelated code as part of a focused fix.
