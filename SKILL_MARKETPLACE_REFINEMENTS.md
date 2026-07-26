# Skill Marketplace — Refinements / follow-ups

Tracked, intentional follow-ups for the skill-marketplace work. These are **not
code stubs or TODOs in code** — each listed item is a fully-working feature whose
listed refinement is an *additional* enhancement, captured here so it isn't lost.

## #17 Editor lint
- **Done:** backend `POST /api/v1/skills/{id}/lint` (reuses the exact `ValidateFrontmatter`
  path), unit-tested; FE `lintSkill` API + pre-release gate that blocks Publish on hard
  errors with the server's message.
- **Refinement:** debounced *inline* lint markers in the CodeMirror editor (live squiggles)
  and a lint panel in `SkillReleasePanel`; an editor-surface Playwright spec.

## #27 Install telemetry + ratings
- **Done:** migration 093 (`skill_install_events`, `skill_ratings`, denormalized
  `install_count`/`rating_sum`/`rating_count`); record-install + rate endpoints; server-side
  `sort` (installs/rating/name/recent); CLI posts an install event (opt-out `AZIRON_TELEMETRY=0`);
  FE shows install count + avg rating on cards, a sort dropdown, and a 1-5 rating widget.
- **Refinement:** "Trending" as a time-decayed score (currently aliases install_count); a
  per-user "your rating" highlight; admin analytics view of raw events.

## #28 Org governance policy
- **Done:** `SkillPolicy` in `organizations.settings.skill_governance` (public-browsing toggle,
  blocked tags, blocked slugs); server-enforced on list (hidden), resolve, and download (403);
  `GET/PUT /api/v1/skills/governance`.
- **Refinement:** an admin Settings UI to edit the policy (currently API-only); allowlist-only
  mode; move the list filter from service post-filter into the SQL WHERE for exact pagination
  beyond 100 skills.

## Feature enhancements (#6)
- **Done (built + tested):** role-based recommended bundles (collections table + endpoint + UI section),
  search-relevance ranking, rating-quality guard (no author self-rating), structural SKILL.md lint
  (body/section checks), batch-resolve endpoint.
- **Designed (ready to build):** 36 more in `SKILL_MARKETPLACE_ENHANCEMENTS.md` (full spec per item +
  NOW/NEXT/LATER phasing). Highest next: favorites, author/tag landing pages, release-preview,
  installed-state read-back + lockfile, reviews, trending-velocity.

## SDLC catalog (#7)
- **Done:** 117 production-grade SDLC skills under `.agents/skills/` (PM/PO/BA/dev/QA/DevOps/SRE/
  security/cloud/data/ML/IT-L1/L2/docs/EM/UX/DBA), all with v2 frontmatter (targets/tags/category/
  icon/prerequisites) + bodies; all 147 skills validate via `TestSDLCCatalog_AllValid`
  (`SKILL_CATALOG_DIR=.../.agents/skills`). Load into a marketplace org with `.agents/seed-catalog.cjs`.

## General
- Server-side faceted filtering (GIN `tags`/`targets` overlap) once the catalog
  outgrows the current client-side filter (marketplace currently filters the loaded
  page client-side).
- Resolve author avatar (not just name/handle) for the card/detail.
