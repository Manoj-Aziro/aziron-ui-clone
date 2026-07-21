# Skill Marketplace — Feature Enhancement Roadmap

Designed via a multi-agent ideation→curation workflow (41 enhancements across 5 lenses). Items marked **BUILT** are implemented + tested in this branch set; the rest are fully specified and ready to build (this is a roadmap spec, not code TODOs).

**BUILT now (implemented + tested):** role-bundles, search-relevance-ranking, rating-quality-guards, structural-lint, batch-resolve.

## Phasing

NOW (P0 + buildNow, self-contained against the existing schema/endpoints/UI): role-bundles is the keystone — it converts the already-category-bucketed 100+ catalog into one-click role bundles and rides existing multi-provider install + rollback + per-skill install-event plumbing. Ship it alongside the cheap, high-leverage wins that need no new infra: search-relevance-ranking and trending-velocity-precursor work (relevance first since it's pure SQL on existing columns/indexes), skill-templates (kills the blank-canvas problem feeding the catalog generation), structural-lint (makes the editor's green a true release predictor), batch-resolve (the primitive role-bundle/update-all both need), favorites and author-tag-landing-pages (one subquery + one query param each), rating-quality-guards (no migration), and release-preview (deterministic builder, no version row). These 9 buildNow items share one trait: additive routes/columns/subqueries over surfaces that already exist (ListSkills/skillColumns/skillSortClause, ResolveBySlug, BuildBundle, LintContent, UpsertRating), no new heavy infrastructure.

NEXT (P1, builds on NOW or adds one focused table/column): installed-state-readback + lockfile-verify together unlock the real ground truth for 'Installed' badges, drift detection, doctor, and update-all — sequence them before those CLI features. reviews and watch-notify extend the rating/Release chokepoints into social proof and notifications (watch-notify depends on the Pulse inbox). related-skills-cooccurrence, popular-in-org-rail, ready-to-install-filter, preflight-from-sheet, deprecation-lifecycle, fork-customize, lint-gate-governance, manifest-permissions, and release-safety-scan each add one table/column or one endpoint and deliver discovery/quality/trust value without the full provenance stack. trending-velocity lands here once the periodic recompute job exists.

LATER (P2, heavier infra, cross-cutting, or dependency chains): the trust/provenance stack — publisher-signing (Ed25519 keys + secret store), approval-workflow, audit-log, yank-versions, org-version-pinning — which together enable trust-score-badge (a pure synthesis layer that must come last). CLI lifecycle depth (install-scope, skill-doctor, update-all, rollback-history, shell-completions) layers on the lockfile/installed-state primitives. Ecosystem reach — import-from-git (server-side clone), marketplace-mcp (new MCP server), variant-editor and collaborators (team authoring), customized-for-ranking and stack-detection-recommend (personalization) — is valuable but each introduces a new surface or depends on user-preference/probe plumbing, so it follows once the core discovery + trust foundations are in place.

## Enhancements

### Role-based recommended bundles (one-click "install all PM skills")

- **id/area:** `role-bundles` · full-stack · P0/M · **BUILT**
- **What:** A curated-collection layer over the 100+ SDLC catalog so the marketplace surfaces an entire role bundle (PM/SRE/QA/security/...) as one installable unit instead of N disconnected cards. The catalog is already role-bucketed by skills.category, so this turns latent structure into the headline onboarding action: 'I'm a new PM, give me my bundle.'
- **Value:** Collapses a 17-card-per-role wall into a single decision; the single biggest onboarding lever, with near-zero new install plumbing since the CLI already does multi-provider install + atomic rollback + prereq preflight per skill.
- **Implementation:** New aziron.skill_collections (id, org_id nullable for curated/global, slug, name, description, icon) + aziron.skill_collection_items (collection_id, skill_id, position). Backend: GET /skills/collections and GET /skills/collections/{slug}, both reusing the ListSkills visibility predicate + SkillPolicy.Blocks so blocked/private members drop out per-viewer; members returned via the existing skillColumns SELECT. Install-all is purely client-side: resolve each member via the existing /skills/resolve/{slug}, loop the existing install path, each member still POSTs its own /skills/{id}/install-event so install_count stays honest. Register collection routes before /{id} (like /resolve, /governance). UI: a 'Collections' tab in skill-filter-bar.jsx + a collection detail Sheet mirroring skill-detail-sheet.jsx with an 'Install all (N)' button and a union-of-prerequisites roll-up.

### Structural SKILL.md lint beyond frontmatter (body + bundle shape)

- **id/area:** `structural-lint` · backend · P0/M · **BUILT**
- **What:** LintContent only validates YAML frontmatter and emits 3 advisory warnings; it never inspects the body or file set, yet BuildBundle can hard-fail at Release on things lint never warned about (e.g. an orphan SKILL.<provider>.md override whose base is missing).
- **Value:** Closes the gap where lint says OK but Release 422s; makes the SkillEditor pre-release lint a true release predictor across the whole bundle, not just the YAML head.
- **Implementation:** Extend the lint path to accept the full draft file list (new LintSkill request field) and add rules: (1) orphan provider-override files — ParseProviderTag (skill.go:41) matches but base sibling absent — as ERROR, mirroring the exact bundle.go check; (2) prerequisite kind binary/command referencing a tool the body never mentions, WARN; (3) body missing an H1 or '## When to use' section, WARN; (4) executable file with no shebang, WARN. Reuse the same parse path so the editor never shows green for content Release would reject. Surface via existing LintResult.Issues — no new UI plumbing.

### Field-weighted search relevance instead of flat ILIKE

- **id/area:** `search-relevance-ranking` · backend · P0/S · **BUILT**
- **What:** ListSkills matches search via flat ILIKE across name/slug/description and orders ONLY by the chosen sort clause, so relevance is ignored when a term is present and exact-name matches get buried under higher-install-count description matches.
- **Value:** Highest-leverage discovery fix for a 100+ catalog where flat-ILIKE-then-popularity actively buries exact matches; rides entirely on columns and the GIN tag index that already exist.
- **Implementation:** When $search is non-empty, compute a weighted relevance score in SQL (CASE: name-exact > name-prefix > tag-exact via tags && ARRAY[$search] using the existing GIN index > slug > description-substring), blended with log(install_count) and avg rating as tiebreaker. Add a fixed 'relevance' branch to skillSortClause (internal/repository/postgres/skill.go:73) defaulted whenever search is present, falling back to 'recent' otherwise — keeps the no-user-text-in-ORDER-BY injection-safety property. No new surface; the existing search box returns better-ordered results.

### Skill scaffolding via server-side starter templates

- **id/area:** `skill-templates` · full-stack · P0/S · build-now (designed)
- **What:** CreateSkill only seeds slug/name/description plus posted Files, so SkillCreateOverlay drops the author into an empty tree with no SKILL.md — the blank-canvas problem that breeds invalid frontmatter.
- **Value:** Every new skill starts release-ready, raising catalog quality for the 100+ SDLC generation effort and eliminating the most common authoring friction.
- **Implementation:** A Go map of named templates ('bare', 'with-prereqs', 'multi-target', 'script-runner') rendered server-side into the CreateSkillRequest.Files shape: a valid v2 SKILL.md frontmatter stub (name/description/targets/tags/category + commented prerequisites) plus optional <slug>/scripts/run.sh marked is_executable. Each rendered SKILL.md MUST pass LintContent (service.go:567) before return, guaranteeing a green editor on first open. New POST /skills/templates/{kind} + a templates package; reuses validateBundleFilePath's path-under-slug-root rule. Wire a template picker into SkillCreateOverlay.

### Honest trending sort via time-windowed install velocity

- **id/area:** `trending-velocity` · backend · P1/M · roadmap
- **What:** skillSortClause already accepts 'trending' but silently aliases it to lifetime install_count DESC, so a skill that went viral last week is invisible behind one that accrued installs over a year. The sort option currently lies.
- **Value:** Surfaces freshly-useful skills (newly published, recently fixed) that lifetime-count ranking buries forever — the classic cold-start problem for a growing catalog.
- **Implementation:** Add denormalized installs_7d / installs_30d INT columns on aziron.skills, incremented in RecordInstallEvent (internal/repository/postgres/skill.go:386) and recomputed by a lightweight periodic job from skill_install_events using the existing (skill_id, created_at DESC) index (COUNT WHERE created_at > now()-interval). Change the 'trending' branch of skillSortClause to ORDER BY installs_7d DESC, install_count DESC (fixed clause, injection-safe). UI: a 'flame' velocity badge on cards exceeding an org-percentile threshold computed in the same ListSkills pass.

### Related skills via install co-occurrence ("frequently installed together")

- **id/area:** `related-skills-cooccurrence` · full-stack · P1/M · roadmap
- **What:** skill_install_events records (skill_id, version, tools[], org_id, user_id, created_at) but is write-only for the counter. Mine it for 'people who installed X also installed Y'.
- **Value:** Creates a discovery graph from data already collected but thrown away after incrementing a counter, turning the detail Sheet into a browsing surface with no new tracking.
- **Implementation:** Repository method GetRelatedSkills(skillID, limit) via a self-join over skill_install_events grouped by user_id within the same org, ordered by co-occurrence, then filtered through the per-viewer visibility predicate + SkillPolicy.Blocks so blocked/private skills never leak. Add a covering index on (user_id) for the join side. Expose GET /skills/{id}/related returning Skill rows (never who installed what — preserves the aggregate-only telemetry contract). UI: a 'Related skills' strip in skill-detail-sheet.jsx below the existing tabs, rendering standard cards.

### Prerequisite-aware 'Ready to install' filter and readiness badge

- **id/area:** `ready-to-install-filter` · full-stack · P1/M · roadmap
- **What:** Each skill carries denormalized prerequisites JSONB and the CLI serve helper exposes a preflight endpoint. Combine into a discovery filter that tags cards ready/needs-setup/blocked.
- **Value:** Lets users filter to 'things I can actually run right now,' eliminating the install-then-fail loop and elevating prerequisite metadata from a passive detail list into an active filter — no new prereq logic.
- **Implementation:** When the serve helper is connected (already detected for one-click install), batch-preflight the visible result page and tag each card 'ready' (all block-severity prereqs satisfied), 'needs setup' (only warn gaps), or 'blocked'. Add a 'Ready to install' toggle to skill-filter-bar.jsx hiding unmet block-severity cards. Reuses the existing severity model (block vs warn) and the preflight SSE channel; probe results stay on loopback per serve security.

### Release preview: semver bump preview + guard against silent metadata regressions

- **id/area:** `release-preview` · full-stack · P1/M · build-now (designed)
- **What:** Release supports bump (major/minor/patch) and explicit pinning, but the author gets no preview of the resolved version and nothing flags a semantically wrong bump (e.g. patch-bumping a release that drops a target or adds a blocking prereq).
- **Value:** A 'what exactly am I shipping and is this the right bump?' confirmation step that prevents the most common release mistakes, reusing the deterministic bundle builder with no version row written.
- **Implementation:** Non-persisting POST /skills/{id}/release/preview returning: the resolved next version (running bumpVersion, service.go:35, against LatestVersion); a structured manifest diff vs the latest released manifest (files added/removed/changed via the per-file SHA256 in SkillManifestFile, plus targets/tags/category/prerequisites deltas); and bump-advisory warnings ('you chose patch but a prerequisite was added / a target was dropped'). Reuses BuildBundle (bundle.go:43) on current drafts. SkillReleaseDialog renders the preview before confirm.

### Dry-run prerequisite preflight from the marketplace detail Sheet

- **id/area:** `preflight-from-sheet` · full-stack · P1/M · roadmap
- **What:** Prerequisites are checked by the CLI at install time and the detail Sheet has a prerequisites tab that only lists them statically. There is no way to test whether a skill will install on this machine before committing.
- **Value:** Lets an installer verify 'will this run here?' against real binaries/env before install, instead of discovering a blocking prereq only after the CLI aborts mid-install.
- **Implementation:** Compose ResolveBySlug (service.go:490) + the manifest stored on SkillVersion + the existing serve preflight SSE channel. A 'Check my machine' button in the prerequisites tab of skill-detail-sheet.jsx calls the local helper preflight for this skill and renders each prereq as pass/fail/warn with the Install remediation hint. Probes stay machine-local (no server-side probe execution); the endpoint only resolves the prereq set per target with severity filtering.

### Fork & customize: server-side clone of a published skill into the forker's org

- **id/area:** `fork-customize` · full-stack · P1/M · roadmap
- **What:** The only way to base a new skill on an existing one is manual copy-paste; UserCanWriteSkill gates editing to the author and public skills are read-only to other orgs.
- **Value:** Turns the read-only cross-org catalog into a true starting point — teams adapt a proven SDLC skill to their stack in one click while preserving attribution and org isolation.
- **Implementation:** POST /skills/{id}/fork for any skill the viewer passes UserCanReadSkill: materialize the latest version's bundle via GetVersionArchive (service.go:463), unpack into SkillDraftFiles rewriting the path root from source slug to new slug (to satisfy validateBundleFilePath), create a new private skill (new UUID, slug suffixed -fork, author_id=forker, org_id=viewer org) with a forked_from UUID column (additive, nullable) and a provenance line in release notes/frontmatter. Refuse when SkillPolicy.Blocks hides the source (same as ResolveBySlug). UI: 'Fork & customize' button on the install rail.

### Skill deprecation lifecycle (status column + governance-aware surfacing)

- **id/area:** `deprecation-lifecycle` · full-stack · P1/M · roadmap
- **What:** There is no deprecation concept: skills are either present or hard-DeleteSkill'd (cascading versions). Authors retiring a skill have no soft path and installers get no warning.
- **Value:** A safe retirement path for the large generated catalog — sunset duplicates and point users at the canonical replacement without breaking anyone's pinned slug@version install.
- **Implementation:** Migration adds status TEXT DEFAULT 'active' in {active,deprecated,archived} + superseded_by UUID + deprecation_note on aziron.skills, set via the existing PUT /skills/{id} (extend SkillUpdate, skill.go:235). Deprecated skills still resolve/install (pinned installs keep working) but ResolveBySlug and the install-event path return a deprecation warning; archived behaves like policy-blocked in ListSkills/ResolveBySlug. UI: a deprecation banner + 'use <superseded_by> instead' in skill-detail-sheet.jsx and a status badge on marketplace-skill-card.jsx. The CLI update-notifications channel carries the warning at install.

### Lint-on-release as a hard gate with org-tunable strictness policy

- **id/area:** `lint-gate-governance` · full-stack · P1/M · roadmap
- **What:** Release validates frontmatter but treats LintContent's advisory warnings (missing targets/tags/category) as non-blocking, so low-quality skills can be published into the shared marketplace.
- **Value:** Lets an org enforce a publishing quality floor (every public skill tagged, categorized, target-scoped, documented) instead of relying on author discipline — what keeps a fast-growing catalog navigable.
- **Implementation:** Extend SkillPolicy (models/skill.go:136, stored in organizations.settings 'skill_governance') with require_tags, require_category, require_targets, max_lint_warnings, require_release_notes. Release runs the same lint and, when publishing a PUBLIC version into an org with the bar set, rejects with a structured 422 listing failing rules (private drafts unaffected). The existing GetGovernance/SetGovernance PUT UI gains toggles. Composes shipped lint + governance + Release paths; only JSON fields on the existing settings blob.

### Per-install server state: 'my installed skills' read-back

- **id/area:** `installed-state-readback` · full-stack · P1/M · roadmap
- **What:** skill_install_events is analytics-only (the migration explicitly never exposes raw rows, only the aggregate install_count), so the UI cannot show 'skills you have installed' or 'update available' badges.
- **Value:** Unlocks an 'Installed' filter + per-card 'update available' badge and feeds doctor/update-all with real ground truth, while leaving the public aggregate untouched.
- **Implementation:** A thin current-state table aziron.skill_installs (user_id, org_id, scope ENUM project|global, project_key TEXT, slug, last_installed_version, tools[], updated_at, UNIQUE(user,scope,project_key,slug)) upserted by the existing RecordInstall path (it already receives version + tools). GET /skills/installed?scope=&project_key=. Separate, per-user, RLS-friendly view; install_count stays exactly as-is. The scope/project_key columns enable per-project vs global distinction.

### aziron-skills.lock manifest + server-verifiable lock-resolve

- **id/area:** `lockfile-verify` · full-stack · P1/M · roadmap
- **What:** There is no record of what a workspace actually has installed — RecordInstall writes append-only events never read back per-user, so the CLI cannot answer 'is my tree in sync?'.
- **Value:** Reproducible installs (commit the lock) plus the only reliable basis for drift detection, since install telemetry can't tell you what's currently on disk; source of truth for update-all, doctor, and rollback.
- **Implementation:** CLI-written aziron-skills.lock (per slug -> {version, bundle_sha256, per-file sha256 subset, targets installed}) populated from the SkillVersion.SHA256 and SkillManifest.Files[].SHA256 the download already returns (both computed deterministically by bundle.go). POST /skills/verify-lock returns per skill {current_latest, locked_version_still_exists, sha_matches_published} so the CLI detects local drift (recompute file SHA vs lock) and upstream drift (yanked/changed). Verify is a thin read over GetSkillVersion + manifest; lock writing is CLI-only.

### Manifest-declared permissions block with disclosure UI

- **id/area:** `manifest-permissions` · full-stack · P1/M · roadmap
- **What:** SKILL.md frontmatter declares targets/tags/category/icon/prerequisites but nothing about what the skill DOES once installed, even though the CLI writes executable files and command-prereqs can run argv.
- **Value:** Gives installers an npm-/mobile-app-style 'this skill will read GITHUB_TOKEN and write to ~/.claude' disclosure before consent, turning a blind install into an informed one and giving lint a hook to flag under-declared skills.
- **Implementation:** Add a constrained, kind-typed permissions array to frontmatter + manifest (parsed in frontmatter.go alongside prerequisites): {kind: filesystem-write, path}, {kind: network, host}, {kind: exec, binary}, {kind: env-read, value} — never free-form. ValidateFrontmatter rejects unknown kinds; LintContent WARNs when a skill ships an is_executable file but declares no exec/filesystem permission. UI: a 'Permissions' tab in skill-detail-sheet.jsx and a permissions summary in the serve.go install consent prompt.

### Server-side static safety scan gate at Release (secret-leak + risky-command lint)

- **id/area:** `release-safety-scan` · backend · P1/M · roadmap
- **What:** LintContent only validates frontmatter and never inspects file payloads, yet Release bundles arbitrary content including executable scripts and command-prereqs that run argv.
- **Value:** Stops a poisoned or secret-leaking skill at publish time rather than after N orgs install it, reusing the exact lint-feeds-the-editor pattern so the SkillEditor turns red before a dangerous skill reaches the marketplace.
- **Implementation:** A content safety pass over ALL draft files inside Release() (replayed by the /{id}/lint editor endpoint): flag committed secrets (high-entropy strings, AWS/GitHub token regexes) as ERROR; flag executable files invoking curl|sh / rm -rf / base64-decode-pipe-exec / writes outside the skill root as WARN/ERROR; flag command-prereqs whose argv is a network fetch. Errors become a publish gate (new ErrUnsafeContent -> 422), surfaced as additional rows in the existing LintResult.Issues — no new UI plumbing.

### Skill reviews: threaded comments + review text on the existing rating

- **id/area:** `reviews` · full-stack · P1/M · roadmap
- **What:** skill_ratings stores only a 1-5 SMALLINT with UNIQUE(skill_id,user_id), and the detail Sheet renders a bare rating widget with no prose.
- **Value:** Turns the anonymous star aggregate into actual social proof — the single highest-leverage trust surface for a cross-org marketplace — reusing the existing upsert/recompute and the Pulse threaded-reply pattern.
- **Implementation:** Additive ADD COLUMN body TEXT, title TEXT, version TEXT (captured from skill.latest_version) on skill_ratings — the unique-per-user constraint already makes it edit-your-review via UpsertRating recompute. New aziron.skill_review_replies (id, rating_id FK, user_id, body, created_at) for author replies. Extend RateSkill body to {rating, title, body}; add GET /skills/{id}/reviews (paginated, author handle/name via the same correlated subquery in skillColumns) and POST /skills/{id}/reviews/{ratingId}/reply gated to author_id. UI: a Reviews tab in skill-detail-sheet.jsx, each review showing the version badge it was written against. Counter math untouched.

### Clickable author + tag landing pages that aggregate into mini-collections

- **id/area:** `author-tag-landing-pages` · full-stack · P1/S · build-now (designed)
- **What:** Cards render author attribution and clickable tag/category chips, but author clicks are dead and tag/category clicks only set a facet. Promote these into curated aggregate views.
- **Value:** Converts dead-end metadata on every card into lateral browse paths; author pages create a reputation surface that incentivizes quality authoring and compounds catalog growth.
- **Implementation:** Add an author filter branch to ListSkills' WHERE joining on the same author_id the skillColumns subquery already resolves: GET /skills?author={handle}. Give tag/category facets a canonical landing header (skill count + summed install_count, cheap since denormalized). Purely additive query params + routes on the existing ListSkills path, fully governed through the same visibility predicate + SkillPolicy. UI: author/tag/category chips become links.

### Author self-rating guard + 'verified install' weighting on ratings

- **id/area:** `rating-quality-guards` · backend · P1/S · **BUILT**
- **What:** RateSkill accepts any 1-5 from any reader including the skill's own author, and counts every rating equally regardless of whether the rater installed it — so the public AvgRating is trivially gameable.
- **Value:** Protects the marketplace's core quality signal from author self-inflation and drive-by ratings, keeping AvgRating trustworthy as the catalog scales to 100+ competing skills.
- **Implementation:** Two additive guards over the shipped skill_ratings + skill_install_events tables (no migration): (1) reject or flag a rating where userID == skill.AuthorID (ErrForbidden, or store but exclude from the public aggregate via UpsertRating recompute, skill.go:407); (2) gate or weight ratings by whether a skill_install_event exists for (skill_id, user_id), surfacing a 'verified install' marker and optionally a separate verified-only average.

### Batch resolve endpoint to power bulk install / update-all

- **id/area:** `batch-resolve` · backend · P1/S · **BUILT**
- **What:** Every install is one round-trip (GET /skills/resolve/{slug} per skill). There is no way to install or update a set in one shot, so multi-skill install or update-all would be N sequential calls with N governance checks and no atomic view.
- **Value:** Turns multi-skill install/update from O(N) chatty calls into one call; the single primitive both 'install <many>' and 'update-all' need, and the foundation for role-bundle install.
- **Implementation:** POST /skills/resolve-batch taking [{slug, version?}] and returning a parallel array of {slug, resolved_version, sha256, archive_size_bytes, blocked?, not_found?, prereq_summary}, reusing ResolveBySlug logic (governance Blocks() + UserCanReadSkill + latest/semver resolution) per entry with partial success reported per-row. Register before /{id} like /resolve and /governance. Leaves single-skill resolve untouched.

### Favorites / saved skills with a 'Saved' filter facet

- **id/area:** `favorites` · full-stack · P1/S · build-now (designed)
- **What:** There is no per-user bookmarking — the only per-user rows are skill_ratings and skill_install_events. A 100+ catalog is hard to use without a personal shortlist.
- **Value:** The lowest-risk additive table in the set; slots into the existing faceted filter bar and card surfaces with one subquery and one query param.
- **Implementation:** New aziron.skill_favorites (user_id, skill_id, created_at, PK(user_id, skill_id)) — a pure join table scoped by user_id in the WHERE like skill_ratings (no RLS needed). PUT/DELETE /skills/{id}/favorite (idempotent) + a saved=true param on the existing GET /skills threaded through ListSkills as an EXISTS predicate (no new list endpoint). Expose is_favorited via a correlated subquery in skillColumns, same mechanism as author_handle. UI: a bookmark toggle on marketplace-skill-card.jsx + a 'Saved' chip in skill-filter-bar.jsx, optimistic react-query mutation with rollback.

### "Skills for your stack" from CLI serve preflight probes

- **id/area:** `stack-detection-recommend` · full-stack · P2/L · roadmap
- **What:** The CLI already runs declarative PrereqCheck probes (binary|env|file|command) during install preflight. Reuse them as a stack-detector that recommends skills the user can run today.
- **Value:** Personalized discovery with zero profile setup or PII — answers 'what's relevant to me' from ground-truth local environment rather than a self-declared role, reusing probes that already run at install time.
- **Implementation:** Add a read-only 'aziron skill serve' endpoint that runs a small library of stack-signal probes (binary:docker, binary:kubectl, binary:terraform, file:go.mod, file:package.json, binary:psql) and POSTs only satisfied signal IDs (never raw paths/values) to GET /skills/recommended?signals=docker,kubectl,go. The endpoint ranks public skills whose prerequisites/targets/tags overlap detected signals via the existing GIN indexes (tags && ARRAY[...]). Stays on loopback per serve's origin-allowlist + token + consent. UI: a 'For your stack' rail gated behind one-time consent, each card showing 'matches: kubectl, docker'.

### Ed25519 publisher signing keys + signature on skill_versions

- **id/area:** `publisher-signing` · backend · P2/L · roadmap
- **What:** The CLI install 'verifying' step only checks the downloaded bytes match skill_versions.sha256 — proving integrity-in-transit but NOT provenance (a tampered server could serve a tampered bundle with a matching hash).
- **Value:** Closes the gap between 'the bytes are intact' and 'this came from who it claims to' — the single biggest trust hole in a cross-org public marketplace.
- **Implementation:** New aziron.skill_signing_keys (org_id, public_key, fingerprint, created_at, revoked_at) + signature + signed_by_key_fingerprint columns on skill_versions. At Release(), after BuildBundle computes the digest, sign it with the org's active private key (held in the same secret store as GIT_TOKEN_ENCRYPTION_KEY). ResolveBySlug's response gains signature + key_fingerprint; the CLI verify additionally checks the Ed25519 signature against the pinned org public key before writing files, upgrading the 'could not verify' warning into a hard 'untrusted publisher' block. Legacy unsigned versions verify SHA-only as today (additive).

### Org approval workflow with a skill_version review queue

- **id/area:** `approval-workflow` · full-stack · P2/L · roadmap
- **What:** SkillPolicy.Blocks() is purely reactive deny-listing; there is no way for an org to require pre-approval before a cross-org public skill becomes installable by its members.
- **Value:** Lets regulated/enterprise orgs run an allowlist posture ('nothing installs until security reviews it') instead of chase-the-bad-ones — the table-stakes governance ask for selling into any org with a security function.
- **Implementation:** Add require_approval bool to SkillPolicy + a new aziron.skill_approvals (org_id, skill_id, version, status pending/approved/rejected, reviewed_by, reviewed_at, reason). When on, ResolveBySlug returns a distinct 'pending org approval' 403 for any cross-org public skill+version lacking an approved row, while own-org skills stay unaffected (mirroring the ownedByViewer carve-out). Admins get a review queue via new /skills/approvals routes (GET/PUT pattern of the governance handler) listing pending versions with manifest, permissions, and changelog diff. Keyed on (skill_id, version) so re-release re-enters the queue.

### Import skill from Git: paste a repo URL, server pulls SKILL.md + bundle into drafts

- **id/area:** `import-from-git` · full-stack · P2/L · roadmap
- **What:** Skills are authored only by hand-editing draft files or bulk upload; there's no way to ingest an existing skill that already lives in a Git repo — the common case for teams with skills checked into their codebase.
- **Value:** Teams keep skills in Git; one-click import funnels through the existing frontmatter parser + lint + draft-file path + bundle path-validation so they onboard without retyping, stopping short of auto-publish so the Release gate stays intact.
- **Implementation:** POST /skills/import {repo_url, ref?, subdir?} that clones shallowly server-side (platform already handles Git tokens via GIT_TOKEN_ENCRYPTION_KEY / App Connect linkage), reads SKILL.md + siblings under subdir, runs the SAME frontmatter.go parser + Service.LintSkillMD the editor uses, and lands the result as draft files via UpdateFiles (does NOT auto-publish). Provider-override files are detected by the ParseProviderTag base-sibling rule. Reuse the bundle file-path validation (commit 49227389) to reject path traversal in the cloned tree. UI: an 'Import from Git' action in SkillListToolbar opening a dialog mirroring SkillBulkUploadDialog, showing lint before commit.

### Expose the marketplace as an MCP server (agent search/preview/install in-session)

- **id/area:** `marketplace-mcp` · backend · P2/L · roadmap
- **What:** Installs happen via the web one-click helper or manual CLI; an agent working in a session can't discover or pull a skill it needs.
- **Value:** Turns the marketplace into something agents can act on while keeping every existing security control — the MCP install tool is a thin proxy to the consent-gated serve helper, so no new trust surface is created.
- **Implementation:** A thin MCP server in the existing aziron-mcp suite exposing read + guarded-write tools mapping 1:1 to the REST API: skill_search (GET /skills with q/sort/target/category/tags), skill_get, skill_versions, and skill_preflight/skill_install that DELEGATE to the running 'aziron skill serve' loopback helper (POST 127.0.0.1 /v1/skills/preflight and /install) — inheriting its origin-allowlist + per-session token + terminal-consent + serialized-install guarantees verbatim, so the human still approves in their terminal. Read calls reuse the M2M service-token path (AZIRON_LLM_API_TOKEN / synthetic run-only principal).

### "Tuned for your tool" ranking using the customized_for signal

- **id/area:** `customized-for-ranking` · full-stack · P2/M · roadmap
- **What:** Skills declare targets[] and customized_for[] (providers with a tuned SKILL.<provider>.md), both denormalized and GIN-indexed, but customized_for is used only for a static badge today.
- **Value:** Promotes an already-parsed/indexed signal to a ranking lever, rewarding authors who invest in per-provider tuning and giving multi-tool users confidence the skill behaves well in their specific agent.
- **Implementation:** Store a viewer 'primary tool' enum in existing user preferences (UserRepository GetPreferences/SetPreferences JSON blob — no schema change). Add a fixed 'my-tool' skillSortClause branch ranking customized_for && ARRAY[$tool] above targets && ARRAY[$tool] above empty-targets default, using existing GIN indexes (injection-safe). UI: a one-tap 'I use [Claude|Codex|Copilot|Aziron]' toggle in skill-filter-bar.jsx that sets the pref and re-sorts, plus a 'tuned for Claude' badge.

### Org-internal 'Popular with your team' rail from the org_id dimension

- **id/area:** `popular-in-org-rail` · full-stack · P2/M · roadmap
- **What:** skill_install_events records org_id on every install, but the public install_count is deliberately org-agnostic. Add a complementary org-scoped view that never leaks across orgs.
- **Value:** Social proof from your own org is far more persuasive than a global counter and nudges teams toward a shared skill set — the curation outcome orgs want — without exposing any individual's activity.
- **Implementation:** GET /skills/popular-in-org returning skills ranked by COUNT(\*) of events WHERE org_id = $viewerOrg (from the auth context), joined to visibility-filtered rows; no RLS needed since it's the org's own activity. Add a composite index on (org_id, skill_id). UI: a 'Popular with your team' rail above the grid plus an optional 'installed by N teammates' count line on cards (count only, never identities).

### Per-target variant editor: base vs SKILL.<provider>.md diff + override scaffolding

- **id/area:** `variant-editor` · ui · P2/M · roadmap
- **What:** The provider-override convention is fully supported in the bundle layer, but SkillEditor treats override files as ordinary tree entries, so authors get no help creating or reconciling them.
- **Value:** Makes the differentiating multi-target capability actually authorable — guided override creation and a live divergence view instead of hand-maintaining parallel files and hoping the base-sibling rule holds.
- **Implementation:** A variant mode in SkillFileExplorer/SkillFileEditor: a target selector (claude/codex/copilot/aziron from models.SkillProviderTags) with 'Create override' that scaffolds SKILL.<provider>.md pre-filled from the base (so the base-sibling rule always holds and BuildBundle tags it), and a two-pane diff (reuse the shipped changelog file-diff component) showing base vs override. Highlight orphan overrides where the base drifted. Frontend-led, backed only by the existing UpdateFiles endpoint.

### Per-project vs global install scope, end to end

- **id/area:** `install-scope` · cli · P2/M · roadmap
- **What:** Nothing in the model carries install scope — RecordInstall has no notion of global ~/.aziron/skills vs project-local ./.aziron/skills.
- **Value:** Lets a repo pin its own skill set without polluting the user's global tools, and makes the lockfile project-scoped where it belongs.
- **Implementation:** Thread an optional scope (global|project) + project_key through RecordInstall and the install-event body (additive JSON fields, default global so old CLIs are unaffected), persist on skill_installs. CLI install/uninstall honor --global/--project plus 'aziron skill where <slug>' reporting which scope a slug resolves from (project shadows global, node_modules-style). The marketplace 'Installed' indicator reflects the active scope. Layers cleanly onto the existing serve-helper install SSE flow.

### skill doctor: declarative health check over the installed set

- **id/area:** `skill-doctor` · cli · P2/M · roadmap
- **What:** Prerequisites are only checked at install time; once installed there is no way to re-validate. PrereqCheck is a declarative probe with severity and the manifest carries per-file SHA256 — the pieces already exist.
- **Value:** One command answers 'is everything I installed still working and intact?', turning the install-time preflight into an ongoing guarantee with no new probe semantics.
- **Implementation:** 'aziron skill doctor' that per lockfile skill (a) re-runs the SAME declarative prereq probes the install preflight runs, (b) recomputes on-disk file SHA-256 vs lock/manifest to catch tampering/partial installs, (c) calls verify-lock to flag yanked/superseded upstream versions, emitting per-skill status (healthy | prereq-broken | drifted | orphaned | update-available). Reuses the constrained non-shell PrereqCheck contract so no arbitrary code runs during a health scan. Depends on lockfile-verify.

### Atomic update-all with per-skill pin respect and dry-run

- **id/area:** `update-all` · cli · P2/M · roadmap
- **What:** The CLI has atomic single-skill install+rollback but no 'bring everything to latest'.
- **Value:** Safe one-shot upgrade of an entire workspace, with pinned skills protected and a preview before anything touches disk.
- **Implementation:** 'aziron skill update [--all] [--dry-run]' on top of batch-resolve + the lockfile: for each installed skill whose lock version != latest AND not pinned (slug@version in the lock marks it frozen, npm-exact style), resolve, run prereq preflight, then apply atomically via the existing install+rollback machinery, updating the lock on success and leaving it untouched on failure. --dry-run prints the old->new version table with release-notes/changelog deltas from ListVersions. Depends on batch-resolve + lockfile.

### Org-governed pinning / allowed-version policy

- **id/area:** `org-version-pinning` · backend · P2/M · roadmap
- **What:** SkillPolicy blocks by tags/slugs and toggles public browsing but cannot freeze a skill at a known-good version org-wide.
- **Value:** Lets platform/security teams freeze risky skills at a known version org-wide while members still self-serve everything else.
- **Implementation:** Extend SkillPolicy with a pins map (slug -> required/max version constraint) and allow_prerelease/allow_major_jump flags, enforced in the same ResolveBySlug/resolve-batch path: a pinned skill resolves to the highest allowed version instead of latest, and a disallowed major bump is refused with a clear governance reason (mirroring the existing ErrForbidden refusal). Reuses the SkillPolicy struct, its Blocks() call-site, and organizations.settings JSON storage — no new table.

### Append-only skill audit log + audit timeline tab

- **id/area:** `audit-log` · full-stack · P2/M · roadmap
- **What:** Mutating actions (CreateSkill, visibility flips, DeleteSkill, Release, SetSkillPolicy, governance blocks) leave only best-effort zap logs — no durable answer to 'who made this public / approved 2.1.0 / added that blocked_slug'.
- **Value:** Provenance and accountability for every state change — the artifact a security/compliance reviewer asks for first, and what makes visibility flips and policy edits defensible after the fact.
- **Implementation:** New aziron.skill_audit_log (id, org_id, actor_id, skill_id nullable, version nullable, action ENUM, before JSONB, after JSONB, created_at) written from the service layer inside each mutation path (after repo.UpdateSkill capturing visibility before/after; after SetSkillPolicy capturing the policy diff; after Release). Append-only and per-org, so it can carry org RLS (unlike the cross-org skills table). UI: an 'Activity' tab on skill-detail-sheet.jsx for authors/admins + a governance-wide audit view in Settings.

### Yanking lifecycle for published versions (immutable releases, revocable trust)

- **id/area:** `yank-versions` · full-stack · P2/M · roadmap
- **What:** skill_versions are immutable with no way to withdraw a release once a security problem is found — the only instrument is DeleteSkill, which cascades and nukes everything, breaking everyone.
- **Value:** The missing middle ground between 'leave a known-bad version installable' and 'delete the whole skill', and the operational counterpart to signing-key revocation.
- **Implementation:** Non-destructive lifecycle columns on skill_versions: yanked_at, yanked_by, yank_reason, deprecated bool. A yanked version stays downloadable for forensics but ResolveBySlug refuses to resolve it as latest and the CLI install/update warns-and-blocks pointing at the newest safe version; deprecated just shows a banner in the version selector + changelog tab. Composes with key revocation (revoking a key yanks every version it signed). New POST /skills/{id}/versions/{version}/yank (author or org admin) + a skill_audit_log entry.

### Watch + notify-on-new-version (in-app inbox off the Release path)

- **id/area:** `watch-notify` · full-stack · P2/M · roadmap
- **What:** Releases flow through one chokepoint (Service.Release writes a skill_versions row + bumps latest_version) but nothing tells installers a new version exists; the CLI only learns via 'aziron skill update'.
- **Value:** Closes the loop between an author shipping a version and the people running the old one — fan-out wiring on existing primitives (Release chokepoint + install-event table + proven Pulse inbox/dedupe), not new infrastructure.
- **Implementation:** New aziron.skill_watches (user_id, skill_id, created_at, PK) seeded automatically from skill_install_events (installers are implicit watchers unless they opt out). In Service.Release, after the version row commits, fan out a notification per watcher into the existing Pulse inbox table (dedupe_key = skill_id+':'+newVersion for idempotency), carrying the release_notes already on SkillVersion. PUT/DELETE /skills/{id}/watch + watch state on the skill response. UI: a bell/'Watch' toggle in the install rail; notices land in the existing inbox; the changelog tab is the click-through.

### Teams / collaborators on a skill (co-authorship beyond single author_id)

- **id/area:** `collaborators` · full-stack · P2/M · roadmap
- **What:** Every write path (UpdateSkill, UpdateFiles, Release, LintSkill, badge, reply) is gated against a single skills.author_id — only the original author can edit or release, which blocks team-owned skills (the norm for a 100+ catalog maintained by a platform group).
- **Value:** Single-author ownership is a hard ceiling for team-maintained catalogs; a collaborators table plus one centralized canWrite() lets teams co-own and split edit-vs-publish rights while every existing surface keeps working unchanged for solo skills.
- **Implementation:** New aziron.skill_collaborators (skill_id, user_id, role CHECK IN ('maintainer','editor'), added_by, created_at, PK(skill_id,user_id)). Introduce one helper canWrite(ctx, skillID, userID) = author_id OR sufficient-role row, then route the existing ownership checks in UpdateSkill/UpdateFiles/Release through it (Release maintainer-only; editor edits drafts but can't publish). Byline still shows author_id's handle, optionally '+N collaborators'. GET/POST/DELETE /skills/{id}/collaborators gated to author/maintainer. UI: a Collaborators section in SkillEditorHeader with an add-by-handle picker. Backward compatible: no collaborator rows = today's behavior.

### Structured changelog authoring with manifest-derived auto-draft

- **id/area:** `changelog-autodraft` · full-stack · P2/S · roadmap
- **What:** ReleaseNotes is a single free-text string authored blind in SkillReleaseDialog, even though the changelog tab already renders a file-level diff between versions.
- **Value:** Authors ship empty/terse notes because writing them is friction; auto-drafting from the real bundle diff makes accurate changelogs the path of least resistance and enriches the existing changelog viewer.
- **Implementation:** At release-preview time, auto-generate a categorized markdown draft from the same manifest diff used by the changelog viewer — 'Added/Changed/Removed files', 'Targets', 'Prerequisites', 'Tags' sections — and pre-fill the release-notes textarea for the author to edit. Keep ReleaseNotes a plain string (no migration) but standardize headings so the changelog tab renders them as sections. Optionally WARN on release when notes are empty.

### Rollback history per (skill, scope) and one-command revert

- **id/area:** `rollback-history` · cli · P2/S · roadmap
- **What:** Versions are immutable and fully retained (skill_versions keeps every archive), but the CLI's rollback is only the within-a-single-install transactional undo — there is no 'go back to the version I had last week'.
- **Value:** Confident upgrades: if update-all breaks a workflow, one command restores the exact previous bytes, leveraging the immutable version store already in place.
- **Implementation:** Append-only local history (skill-history.jsonl: timestamp, slug, scope, from_version, to_version, bundle_sha256) written on every successful install/update. 'aziron skill rollback <slug> [--to <version>]' picks the previous history entry (or explicit version), re-downloads that exact immutable SkillVersion by its retained SHA256, and reinstalls atomically. No new backend storage — only a local history log and a CLI verb.

### Per-skill trust badge synthesizing provenance signals

- **id/area:** `trust-score-badge` · ui · P2/S · roadmap
- **What:** The card and detail Sheet render author/installs/rating/version/setup but nothing tells an installer at a glance whether a public skill from an unfamiliar org is trustworthy.
- **Value:** Collapses scattered trust signals into one scannable decision aid at the moment of choice (the card), letting installers prefer signed, scanned, permission-declaring skills without reading the manifest — the consumer payoff of all the provenance plumbing.
- **Implementation:** A computed, non-gameable indicator (badge on marketplace-skill-card.jsx, expanded in a detail-Sheet section) from objective signals the other enhancements introduce: signed-by-verified-key (Ed25519 sig present + key not revoked), passed-safety-scan (no ERROR findings), permissions-declared (manifest permissions match executable files), org-verified vs anonymous author, not-yanked. Discrete states (Verified / Signed / Unverified / Caution) rather than a fuzzy number, so it can't be juiced by install/rating farming. Links to a 'why this rating' breakdown. Depends on publisher-signing + safety-scan + permissions.

### Dynamic shell completions for the CLI skill commands

- **id/area:** `shell-completions` · cli · P2/S · roadmap
- **What:** The CLI has install (slug@version), uninstall, update, serve, but tab-completion is generic Cobra at best — users must know the exact slug and which versions exist.
- **Value:** slug@version pinning is powerful but unusable without knowing valid values; dynamic completion turns the existing list/resolve/versions endpoints and the provider-tag constant into an ergonomic CLI.
- **Implementation:** (1) 'aziron completion bash|zsh|fish|powershell' via Cobra GenXxxCompletion; (2) ValidArgsFunction on 'skill install'/'uninstall' calling internal/client/skills.go to complete slugs from GET /skills, and on slug@<TAB> calling GET /skills/{id}/versions to complete published versions; (3) complete --target from models.SkillProviderTags (claude|codex|copilot|aziron), and uninstall from LOCALLY-installed slugs read from the install ledger. Cache the slug list briefly and fall back to no-completion on timeout/offline so completions never block the shell.
