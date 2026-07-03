---
name: "Docs Information Architecture Audit"
description: "Audits and restructures a documentation site's navigation, taxonomy, and content gaps, proposing a Diátaxis-aligned IA with safe redirects. Use when docs feel disorganized, before a docs migration, or when adding a large new section that strains the existing structure."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "docs"
tags: ["information-architecture", "navigation", "taxonomy", "diataxis"]
icon: "network"
---

# Docs Information Architecture Audit
Use this skill to map a documentation set's current structure, find navigation and coverage problems, and propose a coherent information architecture so readers can find the right page by the right path.

## Inputs
- The docs root directory and its nav config (e.g. `sidebars.js`, `mkdocs.yml`, `toc.yml`, `_toc.yaml`).
- The primary reader personas and their top tasks (what they come to accomplish).
- Optional: analytics on top/bottom pages, search-miss queries, and the doc tooling (Docusaurus, MkDocs, Sphinx).

## Safety
- Propose moves before executing; restructuring is approval-gated because it changes URLs.
- For every page that moves or is renamed, define a redirect (or alias) so existing links and SEO do not break — never silently orphan a URL.
- Do not delete content during a move; mark deprecated pages and route them rather than removing them.

## Workflow
1. Crawl the docs tree and nav config to build the current sitemap: page titles, paths, depth, and nav placement.
2. Classify each page by Diátaxis type (tutorial / how-to / reference / explanation) and flag pages that mix types or are misfiled.
3. Identify problems: orphan pages (no inbound nav/links), dead ends, duplicated/overlapping topics, deep burial (>3 clicks), and coverage gaps against the personas' top tasks.
4. Propose a target IA — a tree grouped by user task and Diátaxis type — with a clear top level and a place for every existing page.
5. Build the move/merge/split/create plan as a table (old path → new path, action, redirect rule) and generate the updated nav config.
6. On approval, apply file moves, write the redirect map, update nav config and internal links, and verify no internal link 404s remain.

## Summary
Reports the current vs. proposed IA, the classified content inventory, the prioritized gap and orphan list, and the move plan with redirect rules ready to apply.
