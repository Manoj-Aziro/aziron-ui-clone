# aziron-ui stg02 Jenkins pipelines

The jobs are intentionally split so build/deploy orchestration and test
execution can evolve independently:

- `stg02/aziron-ui/aziron-ui-main` builds an immutable Docker image, deploys it to the
  stg02 UI host, verifies container health, and triggers the UT job with the
  exact checked-out commit.
- `stg02/aziron-ui/aziron-ui-ut` runs all Vitest tests or a safe subset supplied through
  `TEST_FILES` and/or `TEST_NAME_PATTERN`. These parameters are the integration
  point for a future Pulse-selected test set. Jenkins publishes the JUnit
  result on each completed build and archives a JSON result plus the concise
  Vitest log. Console output from passing test fixtures is suppressed; logs
  from failed tests remain visible.
- `stg02/aziron-ui/aziron-ui-e2e` is a separate Playwright job against an already
  deployed URL. It is not triggered by the main pipeline yet.

All three jobs load their pipeline definition from the `develop` branch of
`MsysTechnologiesllc/aziron-ui`. The code revision under test is controlled by
each pipeline's `GIT_REF` parameter; the main job passes its resolved commit SHA
to the downstream UT job to prevent branch drift.
