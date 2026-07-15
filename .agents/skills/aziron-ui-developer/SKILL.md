---
name: aziron-ui-developer
description: Use for Aziron UI repository changes, reviews, scaffolding, or documentation updates that must follow the embedded Aziron UI coding rules. Applies to JavaScript/JSX React, Vite, file creation, function creation, services/API usage, tests, styling, accessibility, and repo-specific frontend standards.
---

# Aziron UI Rules

## Overview

Use this skill to keep Aziron UI work aligned with the repository coding standards. This skill is self-contained; use the rules below as the source of truth unless the user explicitly asks to inspect or update another rules file.

## Workflow

1. Confirm the current workspace is the Aziron UI repository.
2. Inspect the local files that own the requested behavior before changing anything.
3. Apply the rules in this skill as the project standard.
4. Verify with the narrowest relevant formatter, lint, test, or build command.
5. In the final response, mention the files changed and the verification performed.

## Rule Priority

Use this order when instructions conflict:

1. Direct user instructions.
2. System, developer, and repository `AGENTS.md` instructions.
3. Actual repository configuration and existing source patterns.
4. The rules in this skill.
5. General React, Vite, and JavaScript best practices.

If these rules appear stale or contradict the current repo, flag the conflict and prefer live repository evidence unless the user explicitly asks to update the rules.

## Current Stack

- Treat Aziron UI as a JavaScript/JSX React + Vite codebase unless the repo has been migrated.
- Use ESM imports and exports because `package.json` declares `"type": "module"`.
- Use React 19 patterns, React Router, TanStack Query, Redux Toolkit, Axios, Tailwind/Radix UI, Vitest, Testing Library, and Playwright according to existing local usage.
- Do not add TypeScript-only rules, `.ts`, `.tsx`, or TypeScript interfaces unless the repo has an explicit migration plan.

## General Principles

- Prioritize readability over cleverness.
- Follow existing project patterns before introducing new ones.
- Keep changes minimal and focused.
- Do not refactor unrelated code.
- Prefer composition over inheritance.
- Avoid premature optimization.
- Every change should improve maintainability.
- Preserve user changes and unrelated dirty files.
- Prefer small, reviewable edits over broad rewrites.
- Add abstractions only when they remove real complexity, reduce meaningful duplication, or match an existing pattern.

## Architecture

Follow this direction of dependency:

```text
Pages
  -> UI Components
  -> Custom Hooks / Event Handlers
  -> Services
  -> src/lib/apiClient
  -> Backend APIs
```

Never bypass layers:

- Do not call backend APIs directly from UI components.
- Do not put business logic in route/page shells when it belongs in hooks, services, or pure utilities.
- Do not duplicate HTTP client setup outside the shared API client.
- Keep components responsible for rendering and user interaction.
- Keep hooks responsible for reusable stateful UI behavior.
- Keep services responsible for backend request orchestration and payload shaping.
- Keep pure helpers in utilities, with no React or browser side effects unless the file clearly owns that concern.

## Folder Structure

Use the existing repository structure as the source of truth. Common ownership rules:

- `src/components/`: reusable UI components and feature components.
- `src/pages/`: route-level screens that compose components.
- `src/hooks/`: reusable React hooks.
- `src/services/`: backend-facing service functions and domain API wrappers.
- `src/lib/`: shared infrastructure such as API clients, query clients, and framework adapters.
- `src/utils/`: pure or mostly pure helpers.
- `src/constants/`: shared constant values.
- `src/assets/`: static assets used by the app.
- `e2e/`: Playwright tests.
- `src/**/__tests__/` or adjacent tests: Vitest and Testing Library tests.

Do not invent folders that conflict with the current repo. If an old convention mentions `src/api` or `src/types`, verify the folder exists before using it.

## File Creation Rules

- Create a new file only when there is a clear owner, reusable concept, or meaningful size/complexity boundary.
- Prefer editing an existing owner file for small, local changes.
- Match nearby naming, casing, export style, and test placement.
- Keep one primary concept per file.
- Do not create barrel files unless the local folder already uses them.
- Do not create placeholder, unused, or speculative files.
- Do not move files as part of a feature unless the move is necessary.
- When adding a component, place it near its feature first; promote it to shared `components` only when there is actual reuse.
- When adding tests, keep them near the code they validate unless the repo has a stronger local convention.
- Name files clearly and avoid abbreviations.

## Function Creation Rules

- Create functions with one clear responsibility.
- Use explicit, descriptive names such as `fetchUsers`, `buildInvoicePayload`, or `formatDateRange`.
- Prefer early returns over deeply nested conditionals.
- Keep function inputs explicit; avoid reaching into broad outer scope when arguments are clearer.
- Return predictable shapes; avoid returning mixed types unless the caller already expects them.
- Keep pure functions pure.
- Keep async functions small enough that loading, success, empty, and error paths are obvious.
- Use `async`/`await` for async code unless an existing promise chain is clearer.
- Handle expected failures at the correct boundary and preserve useful error context.
- Do not swallow errors silently.
- Do not use `any`, `as any`, or TypeScript annotations in this JavaScript repo.
- Use JSDoc only when it clarifies a non-obvious contract.

## Naming

Use descriptive names and avoid abbreviations.

```text
Components: UserCard
Hooks: useUsers
Functions: fetchUsers
Booleans: isLoading, hasPermission, canEdit
Constants: MAX_UPLOAD_SIZE
```

Additional rules:

- Component files should use the existing local casing convention.
- Hook names must start with `use`.
- Event handlers should make the event clear, such as `handleSubmit` or `handleProjectSelect`.
- Avoid vague names such as `data`, `item`, `value`, or `helper` when a domain name is known.

## Imports and Exports

Order imports by local convention. If no stronger local pattern exists, use:

```text
React
Third-party libraries
Shared or absolute imports
Relative imports
Styles
```

Rules:

- Remove unused imports.
- Prefer named exports when the folder already uses named exports.
- Prefer default exports only when local files already use them for similar modules.
- Do not introduce circular dependencies.
- Do not import from deep internal package paths unless the package documents that path.
- Keep import paths stable and readable.

## React Components

Components should:

- Have a single responsibility.
- Be reusable when they are placed in shared folders.
- Be easy to understand at a glance.
- Stay under 200 lines where practical.
- Destructure props.
- Use explicit prop names.
- Render loading, empty, error, and success states where relevant.
- Keep JSX shallow enough to scan.

Avoid:

- Large JSX trees with multiple unrelated responsibilities.
- Complex inline logic.
- Deep nesting.
- Hidden API calls from components.
- Components that both fetch data and implement large presentation trees when a hook/service split would be clearer.

For prop contracts in JavaScript:

- Prefer PropTypes when a component has a reusable public interface and nearby code uses PropTypes.
- Prefer clear JSDoc for complex object props when PropTypes would be too noisy.
- Do not add TypeScript interfaces in `.jsx` files.

## Hooks

Rules:

- Hooks must start with `use`.
- Hooks should do one thing.
- Hooks should be reusable.
- Never call hooks conditionally.
- Keep hooks under about 300 lines.
- Extract reusable stateful behavior into hooks.
- Keep hook return values stable and named clearly.
- Do not hide unrelated side effects inside a hook.

## useEffect

Every `useEffect` should have:

- A correct dependency array.
- A single responsibility.
- Cleanup when necessary.

Avoid:

- Disabling exhaustive dependency rules without a clear reason.
- Multiple unrelated effects in one block.
- Infinite render loops.
- Derived state that can be computed during render or with `useMemo`.
- Effects for work that belongs in an event handler.

Before adding an effect, ask whether the value can be derived from props/state or handled where the user action occurs.

## State Management

Prefer this order:

1. Local state.
2. Derived values with `useMemo` when computation is meaningfully expensive.
3. URL/search params when the state is navigation-visible.
4. Context for scoped cross-tree state.
5. TanStack Query for server state.
6. Redux/global store only when the state is truly app-wide or already belongs there.

Avoid duplicated state:

```jsx
const [users, setUsers] = useState([]);
const [filteredUsers, setFilteredUsers] = useState([]);
```

Prefer derived values:

```jsx
const filteredUsers = useMemo(() => filterUsers(users), [users]);
```

## TanStack Query

- Use TanStack Query for server state, caching, invalidation, and request lifecycle when the existing feature uses it.
- Keep query keys stable, explicit, and domain-specific.
- Keep query functions in services or small query helpers rather than large components.
- Handle loading, error, empty, and success states in the UI.
- Invalidate or update relevant queries after mutations.
- Do not duplicate query data into local state unless the user is editing a draft.

## Redux

- Use Redux only for state that is already global in this repo or clearly needs app-wide coordination.
- Keep reducers pure.
- Keep async backend access in thunks, services, or established local patterns.
- Do not mirror server state in Redux when TanStack Query owns it.

## API Calls and Services

Never perform backend API calls directly inside components.

Bad:

```jsx
useEffect(() => {
  fetch("/api/users");
}, []);
```

Good:

```text
Component
  -> useUsers()
  -> userService
  -> src/lib/apiClient
```

Rules:

- Use the shared Axios/API client infrastructure.
- Keep endpoint paths, payload shaping, and response normalization out of presentation components.
- Handle loading, failure, empty states, and meaningful user feedback.
- Log unexpected errors only where logging is useful and safe.
- Do not leak tokens, secrets, or sensitive payloads into logs.
- Validate and sanitize external data at trust boundaries.

## Async Code

Always:

- Use `async`/`await` for readable flow.
- Handle loading.
- Handle errors.
- Handle empty states.
- Abort, ignore, or guard stale requests when a component can unmount or inputs can change quickly.

Avoid:

- Long promise chains.
- Fire-and-forget async work unless the caller intentionally does not need the result.
- Unhandled promise rejections.

## Error Handling

Every API request must:

- Handle loading.
- Handle failure.
- Show meaningful user feedback when the user can act.
- Preserve enough context for debugging.

Never swallow errors silently. Do not show raw backend stack traces or sensitive details to users.

## Styling

Follow the existing styling approach.

Rules:

- Use Tailwind and existing design-system helpers where nearby code does.
- Reuse existing Radix UI, shared components, utility classes, and tokens.
- Do not mix CSS Modules, Tailwind, Styled Components, Emotion, and inline style systems in the same feature unless the feature already does.
- Avoid inline styles except for dynamic values that cannot be expressed cleanly with classes.
- Keep page sections and component layouts consistent with the product's operational UI style.
- Do not create decorative UI that makes dense workflows harder to scan.

## Accessibility

Always verify:

- Semantic HTML.
- Labels for controls.
- Keyboard navigation.
- Alt text for meaningful images.
- `aria-*` attributes only when semantic HTML is insufficient.
- Focus management for dialogs, popovers, menus, and route changes.
- Sufficient color contrast.
- Visible focus states.

Accessibility regressions should block approval.

## Forms

Forms should:

- Be controlled or use the existing form library pattern.
- Validate input.
- Reuse shared validation where available.
- Show clear validation errors.
- Preserve user input when validation fails.
- Disable duplicate submits when needed.

Avoid duplicated validation logic.

## Vite and Browser Rules

- Use `import.meta.env` for environment access.
- Only variables prefixed with `VITE_` are exposed to browser code.
- Never put secrets in `VITE_` variables.
- Use Vite asset handling for static imports and public assets according to existing repo patterns.
- Prefer route-level or feature-level lazy loading for large screens or heavy dependencies.
- Keep code compatible with browser runtime; do not import Node-only modules into client code.
- Use `npm run build` for changes that affect Vite config, build output, routing, environment behavior, or shared app bootstrapping.
- Preserve Fast Refresh compatibility by keeping component modules straightforward and avoiding surprising module side effects.

## Performance

Review for:

- Unnecessary renders.
- Unnecessary state.
- Expensive calculations.
- Unstable callbacks.
- Large bundle additions.
- Repeated data transformations in render.

Use `React.memo`, `useMemo`, and `useCallback` only when they provide measurable or obvious benefit. Do not memoize everything by default.

## Security

Never:

- Expose secrets.
- Commit API keys.
- Trust user input.
- Render unsanitized HTML.
- Log credentials, tokens, direct personal contact details, payment identifiers, or sensitive payloads.

Rules:

- Use DOMPurify or an existing sanitizer before `dangerouslySetInnerHTML`.
- Validate all external input.
- Keep auth/token handling in established auth/API layers.
- Do not bypass existing permission checks.
- Keep dependency additions conservative and justified.

## Testing

New logic should include tests where appropriate.

Review:

- Happy path.
- Edge cases.
- Failure cases.
- Loading and empty states.
- Accessibility-sensitive interactions.

Rules:

- Prefer Testing Library queries that resemble user behavior.
- Avoid brittle snapshot tests.
- Keep mocks narrow and realistic.
- Update or add Playwright tests for user-facing flows when risk warrants it.
- Do not skip or weaken tests to make a change pass.

## Code Style

Prefer early returns:

```jsx
if (!user) return null;
```

Instead of:

```jsx
if (user) {
  // deeply nested work
}
```

Rules:

- Avoid nested ternary operators.
- Avoid deeply nested conditionals.
- Keep functions focused.
- Keep comments rare and useful.
- Let Prettier own formatting.
- Use ESLint feedback as a correctness signal, not just a style signal.

## Verification

Choose checks based on the files touched:

- Documentation-only changes: run `npx prettier --check <changed-md-files>` when practical.
- JavaScript or JSX changes: run focused ESLint and Vitest/Playwright coverage relevant to the touched area.
- Shared behavior, routing, build, or Vite configuration changes: include `npm run build` unless a narrower command gives equivalent confidence.
- Report any skipped verification and why.

## Prohibited Shortcuts

- Do not bypass service layers from components.
- Do not add unrelated refactors.
- Do not create unused files, dead exports, or speculative abstractions.
- Do not introduce a new state-management approach for one feature.
- Do not hide errors with empty `catch` blocks.
- Do not disable lint rules without a local, documented reason.
- Do not depend on external rules files; the rules live here.
