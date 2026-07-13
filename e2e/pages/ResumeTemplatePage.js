// @ts-check
/** @typedef {import('@playwright/test').Page} Page */

export class ResumeTemplatePage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;

    // Template root + header
    this.root       = page.getByTestId('resume-template-professional');
    this.headerName = page.getByTestId('resume-header-name');
  }

  // ── Section containers ──────────────────────────────────────────────────

  /** The outer section wrapper for the given section id */
  section(id) {
    return this.page.getByTestId(`resume-section-${id}`);
  }

  /** The <h2> heading inside a section */
  sectionHeading(id) {
    return this.page.getByTestId(`resume-section-heading-${id}`);
  }

  // ── keyValue ────────────────────────────────────────────────────────────

  kvContainer() {
    return this.page.getByTestId('resume-kv-container');
  }

  /** Single key-value row, e.g. kvRow('Name') */
  kvRow(key) {
    return this.page.getByTestId(`resume-kv-row-${key}`);
  }

  // ── paragraph ───────────────────────────────────────────────────────────

  /** Scoped to a section so multiple paragraph sections don't conflict */
  paragraph(sectionId) {
    return this.section(sectionId).getByTestId('resume-paragraph');
  }

  // ── timeline ────────────────────────────────────────────────────────────

  timeline(sectionId) {
    return this.section(sectionId).getByTestId('resume-timeline');
  }

  timelineEntry(sectionId, index) {
    return this.section(sectionId).getByTestId(`resume-timeline-entry-${index}`);
  }

  // ── tags ────────────────────────────────────────────────────────────────

  /** Simple comma-separated inline tags */
  tagsInline(sectionId) {
    return this.section(sectionId).getByTestId('resume-tags-inline');
  }

  /** Grouped tags container */
  tagsGrouped(sectionId) {
    return this.section(sectionId).getByTestId('resume-tags-grouped');
  }

  tagGroup(sectionId, index) {
    return this.section(sectionId).getByTestId(`resume-tag-group-${index}`);
  }

  // ── list ────────────────────────────────────────────────────────────────

  list(sectionId) {
    return this.section(sectionId).getByTestId('resume-list');
  }

  listItem(sectionId, index) {
    return this.section(sectionId).getByTestId(`resume-list-item-${index}`);
  }

  // ── cards ───────────────────────────────────────────────────────────────

  cards(sectionId) {
    return this.section(sectionId).getByTestId('resume-cards');
  }

  card(sectionId, index) {
    return this.section(sectionId).getByTestId(`resume-card-${index}`);
  }
}
