/**
 * documentTypeSchemas.js
 *
 * Schema-driven field definitions for each project document type.
 * Each field: { key, label, type, section, readOnly? }
 *
 * Types: text | textarea | date | number | select | tags | email
 */

export const DOCUMENT_TYPES = [
  {
    value: "PO",
    id: "PO",
    label: "Purchase Order",
    displayLabel: "PO (Purchase Order)",
    shortLabel: "PO",
    description: "Official authorization from the client to initiate work and payments",
  },
  {
    value: "MSA",
    id: "MSA",
    label: "Master Service Agreement",
    displayLabel: "MSA (Master Service Agreement)",
    shortLabel: "MSA",
    description: "Governs the overall legal and commercial relationship",
  },
  {
    value: "SOW",
    id: "SOW",
    label: "Statement of Work",
    displayLabel: "SOW (Statement of Work)",
    shortLabel: "SOW",
    description: "Defines scope, deliverables, timelines, and ownership",
  },
  {
    value: "Proposal",
    id: "Proposal",
    label: "Proposal",
    displayLabel: "Proposal / Project Proposal",
    shortLabel: "Proposal",
    description: "Initial solution approach, estimation, and pricing",
  },
  {
    value: "Quotation",
    id: "Quotation",
    label: "Quotation",
    displayLabel: "Quotation / Pricing Sheet",
    shortLabel: "Quotation",
    description: "Commercial pricing details",
  },
  {
    value: "Contract",
    id: "Contract",
    label: "Contract",
    displayLabel: "Contract Agreement",
    shortLabel: "Contract",
    description: "Formal signed engagement contract",
  },
  {
    value: "RateCard",
    id: "RateCard",
    label: "Rate Card",
    displayLabel: "Rate Card",
    shortLabel: "Rate Card",
    description: "Resource pricing structure",
  },
  {
    value: "CR",
    id: "CR",
    label: "Change Request",
    displayLabel: "Change Request (CR)",
    shortLabel: "CR",
    description: "Scope change approval document",
  },
  {
    value: "NDA",
    id: "NDA",
    label: "Non-Disclosure Agreement",
    displayLabel: "NDA (Non-Disclosure Agreement)",
    shortLabel: "NDA",
    description: "Confidentiality agreement",
  },
  {
    value: "SLA",
    id: "SLA",
    label: "Service Level Agreement",
    displayLabel: "Service Level Agreement (SLA)",
    shortLabel: "SLA",
    description: "Support and response commitments",
  },
  {
    value: "Renewal",
    id: "Renewal",
    label: "Renewal",
    displayLabel: "Renewal Agreement",
    shortLabel: "Renewal",
    description: "Agreement extension or renewal terms",
  },
];

export function getDocumentTypeConfig(typeId) {
  return DOCUMENT_TYPES.find((type) => type.value === typeId || type.id === typeId) ?? null;
}

// ── Common fields shared by all document types ────────────────────────────────
const COMMON_FIELDS = [
  // Identity
  { key: "document_number",     label: "Document Number",      type: "text",     section: "Identity" },
  { key: "document_title",      label: "Document Title",       type: "text",     section: "Identity" },
  { key: "document_version",    label: "Document Version",     type: "text",     section: "Identity" },
  // Dates
  { key: "effective_date",      label: "Effective Date",       type: "date",     section: "Dates" },
  { key: "expiry_date",         label: "Expiry / End Date",    type: "date",     section: "Dates" },
  { key: "signed_date",         label: "Signed Date",          type: "date",     section: "Dates" },
  // Engagement
  { key: "project_name",        label: "Project / Engagement", type: "text",     section: "Engagement" },
  { key: "scope_summary",       label: "Scope Summary",        type: "textarea", section: "Engagement" },
  { key: "deliverables",        label: "Deliverables",         type: "tags",     section: "Engagement" },
  // Financials
  { key: "currency",            label: "Currency",             type: "text",     section: "Financials" },
  { key: "total_value",         label: "Total Value",          type: "number",   section: "Financials" },
  { key: "payment_terms",       label: "Payment Terms",        type: "text",     section: "Financials" },
  // Team
  { key: "account_manager",     label: "Account Manager",      type: "text",     section: "Team" },
  { key: "delivery_manager",    label: "Delivery Manager",     type: "text",     section: "Team" },
  { key: "technical_lead",      label: "Technical Lead",       type: "text",     section: "Team" },
  // Customer Stakeholders
  { key: "customer_name",       label: "Customer Name",        type: "text",     section: "Customer" },
  { key: "customer_contact",    label: "Customer Contact",     type: "text",     section: "Customer" },
  { key: "customer_email",      label: "Customer Email",       type: "email",    section: "Customer" },
  { key: "customer_entity",     label: "Customer Legal Entity",type: "text",     section: "Customer" },
  // Legal
  { key: "governing_law",       label: "Governing Law",        type: "text",     section: "Legal" },
  { key: "dispute_resolution",  label: "Dispute Resolution",   type: "text",     section: "Legal" },
  { key: "confidentiality",     label: "Confidentiality Clause",type: "textarea",section: "Legal" },
  // Extraction metadata (read-only)
  { key: "extraction_confidence", label: "Extraction Confidence", type: "text", section: "Extraction Metadata", readOnly: true },
  { key: "extraction_model",    label: "Extraction Model",     type: "text",     section: "Extraction Metadata", readOnly: true },
  { key: "extracted_at",        label: "Extracted At",         type: "text",     section: "Extraction Metadata", readOnly: true },
  { key: "extraction_notes",    label: "Extraction Notes",     type: "textarea", section: "Extraction Metadata", readOnly: true },
  { key: "raw_extraction",      label: "Raw LLM Response",     type: "textarea", section: "Extraction Metadata", readOnly: true },
];

// ── Per-document-type extra fields ────────────────────────────────────────────
const EXTRA_FIELDS = {
  PO: [
    { key: "po_number",          label: "PO Number",           type: "text",   section: "Identity" },
    { key: "vendor_name",        label: "Vendor Name",         type: "text",   section: "Engagement" },
    { key: "line_items",         label: "Line Items",          type: "textarea",section: "Financials" },
    { key: "shipping_terms",     label: "Shipping Terms",      type: "text",   section: "Financials" },
    { key: "billing_address",    label: "Billing Address",     type: "textarea",section: "Customer" },
  ],
  MSA: [
    { key: "services_description", label: "Services Description", type: "textarea", section: "Engagement" },
    { key: "auto_renewal",       label: "Auto-Renewal",        type: "text",   section: "Dates" },
    { key: "termination_notice", label: "Termination Notice Period", type: "text", section: "Legal" },
    { key: "limitation_of_liability", label: "Limitation of Liability", type: "textarea", section: "Legal" },
    { key: "indemnification",    label: "Indemnification",     type: "textarea", section: "Legal" },
  ],
  SOW: [
    { key: "sow_number",         label: "SOW Number",          type: "text",   section: "Identity" },
    { key: "milestones",         label: "Milestones",          type: "tags",   section: "Engagement" },
    { key: "acceptance_criteria",label: "Acceptance Criteria", type: "textarea",section: "Engagement" },
    { key: "assumptions",        label: "Assumptions",         type: "textarea",section: "Engagement" },
    { key: "out_of_scope",       label: "Out of Scope",        type: "textarea",section: "Engagement" },
    { key: "resource_count",     label: "Number of Resources", type: "number", section: "Team" },
  ],
  Proposal: [
    { key: "proposal_number",    label: "Proposal Number",     type: "text",   section: "Identity" },
    { key: "validity_period",    label: "Validity Period",     type: "text",   section: "Dates" },
    { key: "proposed_solution",  label: "Proposed Solution",   type: "textarea",section: "Engagement" },
    { key: "executive_summary",  label: "Executive Summary",   type: "textarea",section: "Engagement" },
    { key: "pricing_model",      label: "Pricing Model",       type: "text",   section: "Financials" },
  ],
  Quotation: [
    { key: "quote_number",       label: "Quote Number",        type: "text",   section: "Identity" },
    { key: "validity_period",    label: "Validity Period",     type: "text",   section: "Dates" },
    { key: "line_items",         label: "Line Items",          type: "textarea",section: "Financials" },
    { key: "discount",           label: "Discount",            type: "number", section: "Financials" },
    { key: "tax",                label: "Tax",                 type: "number", section: "Financials" },
  ],
  Contract: [
    { key: "contract_number",    label: "Contract Number",     type: "text",   section: "Identity" },
    { key: "contract_type",      label: "Contract Type",       type: "text",   section: "Identity" },
    { key: "termination_clause", label: "Termination Clause",  type: "textarea",section: "Legal" },
    { key: "penalty_clause",     label: "Penalty Clause",      type: "textarea",section: "Legal" },
    { key: "warranty_terms",     label: "Warranty Terms",      type: "textarea",section: "Legal" },
  ],
  RateCard: [
    { key: "rate_card_version",  label: "Rate Card Version",   type: "text",   section: "Identity" },
    { key: "role_rates",         label: "Role Rates",          type: "textarea",section: "Financials" },
    { key: "rate_type",          label: "Rate Type",           type: "select", section: "Financials" },
    { key: "billing_unit",       label: "Billing Unit",        type: "text",   section: "Financials" },
  ],
  CR: [
    { key: "cr_number",          label: "CR Number",           type: "text",   section: "Identity" },
    { key: "original_sow_ref",   label: "Original SOW Reference", type: "text", section: "Identity" },
    { key: "change_description", label: "Change Description",  type: "textarea",section: "Engagement" },
    { key: "impact_assessment",  label: "Impact Assessment",   type: "textarea",section: "Engagement" },
    { key: "additional_cost",    label: "Additional Cost",     type: "number", section: "Financials" },
  ],
  NDA: [
    { key: "parties",            label: "Parties Involved",    type: "tags",   section: "Legal" },
    { key: "disclosure_purpose", label: "Purpose of Disclosure",type: "textarea",section: "Legal" },
    { key: "duration",           label: "NDA Duration",        type: "text",   section: "Dates" },
    { key: "exclusions",         label: "Exclusions",          type: "textarea",section: "Legal" },
  ],
  SLA: [
    { key: "service_availability", label: "Service Availability", type: "text", section: "SLA" },
    { key: "response_time",      label: "Response Time",       type: "text",   section: "SLA" },
    { key: "resolution_time",    label: "Resolution Time",     type: "text",   section: "SLA" },
    { key: "penalty_credits",    label: "Penalty / Credits",   type: "textarea",section: "SLA" },
    { key: "incident_categories",label: "Incident Categories", type: "tags",   section: "SLA" },
    { key: "reporting_frequency",label: "Reporting Frequency", type: "text",   section: "SLA" },
  ],
  Renewal: [
    { key: "renewal_number",     label: "Renewal Number",      type: "text",   section: "Identity" },
    { key: "previous_contract_ref", label: "Previous Contract Ref", type: "text", section: "Identity" },
    { key: "renewal_period",     label: "Renewal Period",      type: "text",   section: "Dates" },
    { key: "price_escalation",   label: "Price Escalation (%)", type: "number",section: "Financials" },
    { key: "changes_from_previous", label: "Changes from Previous", type: "textarea", section: "Engagement" },
  ],
};

/**
 * Returns the merged field schema for a given document type.
 * Common fields come first, then document-type-specific extras.
 *
 * @param {string} docType - One of the DOCUMENT_TYPES values
 * @returns {Array<{key, label, type, section, readOnly?}>}
 */
export function getSchemaForType(docType) {
  const extras = EXTRA_FIELDS[docType] ?? [];
  return [...COMMON_FIELDS, ...extras];
}

/**
 * Returns all unique section names for a given document type in display order.
 */
export function getSectionsForType(docType) {
  const fields = getSchemaForType(docType);
  return [...new Set(fields.map((f) => f.section))];
}

/**
 * Returns all field keys that the LLM should populate for this document type.
 * (Used to build the extraction prompt.)
 */
export function getExtractionKeys(docType) {
  return getSchemaForType(docType)
    .filter((f) => !f.readOnly)
    .map((f) => f.key);
}
