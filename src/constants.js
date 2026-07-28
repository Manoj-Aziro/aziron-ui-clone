import {
  ComputerIcon,
  ConnectorsIcon,
  KeyIcon,
  ResourcesIcon,
  StorageIcon,
  TemplatesIcon,
  TextFileIcon,
  UsageIcon,
  WorkflowIcon,
} from '@/components/icons/sidebar-icons';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { Brain, Wrench, Palette, Bell, Grid3x3, HelpCircle } from 'lucide-react';

import professionalTemplate from './templates/resume/preview/professionalTemplate';

export const APP_NAME = 'Aziron';
export const APP_DESCRIPTION =
  'Design, deploy, and scale AI agents and workflows with enterprise-grade automation infrastructure.';
export const APP_TITLE = 'Build Intelligent Automation';

export const API = 'api';
export const VERSION = 'v1';

export const API_VER_ONE = `/${API}/${VERSION}`;

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/api/v1/auth/login',
    REFRESH: '/api/v1/auth/refresh',
    LOGOUT: '/api/v1/auth/logout',
  },
  // Super-admin LLM provider/key configuration (Bifrost-style fallback). All
  // routes require user.super_user; secrets are never returned (has_secret only).
  LLM_PROVIDERS: {
    LIST: '/api/admin/llm-providers', // GET (?org_id= for per-provider key counts) / POST create
    GET_ONE: (id) => `/api/admin/llm-providers/${id}`, // GET / PUT / DELETE
    ORG_CONFIG: (id, orgId) => `/api/admin/llm-providers/${id}/org-config/${orgId}`, // GET / PUT / DELETE
    KEYS: (id) => `/api/admin/llm-providers/${id}/keys`, // GET (?org_id=) / POST
    KEY: (id, keyId) => `/api/admin/llm-providers/${id}/keys/${keyId}`, // PUT / DELETE
    KEY_ORDER: (id) => `/api/admin/llm-providers/${id}/keys/order`, // PUT [{id, priority}]
    MODELS: (id) => `/api/admin/llm-providers/${id}/models`, // GET / POST (P2)
    // Models actually present on the provider's host — used to seed/refresh the
    // registry for self-hosted providers (e.g. Ollama) instead of hand-typing names.
    LIVE_MODELS: (id) => `/api/admin/llm-providers/${id}/live-models`, // GET
    MODEL: (id, modelId) => `/api/admin/llm-providers/${id}/models/${modelId}`, // PUT / DELETE (P2)
    FALLBACK: (id) => `/api/admin/llm-providers/${id}/fallback`, // PUT {chain, advance_on} (P2)
    COOLDOWN_STATUS: '/api/admin/llm-providers/cooldown-status', // GET
    HEALTH: '/api/admin/llm-providers/health', // GET breaker snapshot (P2)
  },
  // Plans: standalone key ladders assigned to users/groups. A plan owns its own
  // keys (is_plan_key), invisible to the org ladder; an assigned user can ONLY
  // use that plan's keys (hard isolation — no org fallback, ever). Unassigned
  // users get the org ladder. Super-admin only.
  LLM_PLANS: {
    LIST: '/api/admin/llm-plans', // GET ?org_id= / POST create
    GET_ONE: (planId) => `/api/admin/llm-plans/${planId}`, // GET / PUT / DELETE
    KEYS: (planId) => `/api/admin/llm-plans/${planId}/keys`, // GET the plan's ladder (full key objects)
    KEY: (planId, keyId) => `/api/admin/llm-plans/${planId}/keys/${keyId}`, // POST attach / DELETE detach
    KEY_ORDER: (planId) => `/api/admin/llm-plans/${planId}/keys/order`, // PUT [{id, priority}]
    UNATTACHED_KEYS: '/api/admin/llm-plans/unattached-keys', // GET ?org_id= — plan keys in no plan (attach pool)
    ASSIGNMENTS: (planId) => `/api/admin/llm-plans/${planId}/assignments`, // GET / POST {user_id|group_id}
    ASSIGNMENT: (planId, assignmentId) =>
      `/api/admin/llm-plans/${planId}/assignments/${assignmentId}`, // DELETE
    ASSIGNMENTS_ALL: '/api/admin/llm-plans/assignments', // GET ?org_id= — all plans' assignments
    RESOLVE: '/api/admin/llm-plans/resolve', // GET ?org_id=&user_id=
  },
  ORG: {
    ADMINISTERED: '/api/v1/org/administered', // GET orgs the caller may administer (super user: all)
  },
  USERS: {
    GET_ONE: (userId) => `/api/v1/users/${userId}`,
    GET_OVERVIEW: (userId) => `/api/v1/users/${userId}/overview`,
    GET_ACTIVITY: (userId) => `/api/v1/users/${userId}/activity`,
    SEARCH: '/api/v1/users',
  },
  AGENTS: {
    CREATE: '/api/v1/agents',
    GET_ALL: '/api/v1/agents', // GET all agents
    GET_ONE: (agentId) => `/api/v1/agents/${agentId}`, // GET single agent
    UPDATE: (agentId) => `/api/v1/agents/${agentId}`, // PUT/PATCH update agent
    DELETE: (agentId) => `/api/v1/agents/${agentId}`, // DELETE agent
    UPLOAD_FILES: (agentId) => `/api/v1/agents/${agentId}/files/upload`, // POST upload files
    FILE_STATUS: (agentId, fileMetadataId) =>
      `/api/v1/agents/${agentId}/files/${fileMetadataId}/status`, // GET file status
    GET_CONTEXTS: (agentId) => `/api/v1/agents/${agentId}/contexts`, // GET attached context files
    GET_FILE_CONTENT: (fileId) => `/api/v1/files/${fileId}/content`, // GET file content by ID
    PUBLISH: (agentId) => `/api/v1/agents/${agentId}/publish`, // PUT publish / DELETE unpublish
  },
  FLOWS: {
    GET_ALL: '/api/v1/flows?limit=100', // GET all flows
    GET_ONE: (flowId) => `/api/v1/flows/${flowId}`, // GET single flow
    GET_EXECUTIONS: (flowId) => `/api/v1/flows/${flowId}/executions`, // GET flow executions
    GET_VERSIONS: (flowId) => `/api/v1/flows/${flowId}/versions`, // GET flow versions list
    GET_VERSION: (flowId, version) => `/api/v1/flows/${flowId}/versions/${version}`, // GET specific flow version
    CREATE: '/api/v1/flows', // POST create flow
    UPDATE: (flowId) => `/api/v1/flows/${flowId}`, // PUT/PATCH update flow
    DELETE: (flowId) => `/api/v1/flows/${flowId}`, // DELETE flow
    PUBLISH: (flowId) => `/api/v1/flows/${flowId}/publish`, // POST publish / DELETE unpublish
  },
  SKILLS: {
    GET_ALL: '/api/v1/skills',
    RESOLVE: (slug) => `/api/v1/skills/resolve/${encodeURIComponent(slug)}`,
    GET_ONE: (skillId) => `/api/v1/skills/${skillId}`,
    CREATE: '/api/v1/skills',
    UPDATE: (skillId) => `/api/v1/skills/${skillId}`,
    DELETE: (skillId) => `/api/v1/skills/${skillId}`,
    UPDATE_FILES: (skillId) => `/api/v1/skills/${skillId}/files`,
    RELEASE: (skillId) => `/api/v1/skills/${skillId}/release`,
    LINT: (skillId) => `/api/v1/skills/${skillId}/lint`,
    RATE: (skillId) => `/api/v1/skills/${skillId}/rating`,
    COLLECTIONS: '/api/v1/skills/collections',
    GET_VERSIONS: (skillId) => `/api/v1/skills/${skillId}/versions`,
    GET_VERSION: (skillId, version) =>
      `/api/v1/skills/${skillId}/versions/${encodeURIComponent(version)}`,
    DOWNLOAD_VERSION: (skillId, version) =>
      `/api/v1/skills/${skillId}/versions/${encodeURIComponent(version)}/download`,
  },
  MARKETPLACE: {
    LIST: '/api/v1/marketplace',
    FORK_AGENT: (agentId) => `/api/v1/marketplace/${agentId}/fork?type=agent`,
    FORK_FLOW: (flowId) => `/api/v1/marketplace/${flowId}/fork?type=flow`,
    PRECHECK_AGENT: (assetId) => `/api/v1/marketplace/${assetId}/precheck?type=agent`,
    PRECHECK_FLOW: (assetId) => `/api/v1/marketplace/${assetId}/precheck?type=flow`,
  },
  EXECUTIONS: {
    GET_ONE: (executionId) => `/api/v1/executions/${executionId}`,
    GET_CONVERSATION: (executionId) => `/api/v1/executions/${executionId}/conversation`,
    STOP: (executionId) => `/api/v1/executions/${executionId}/stop`,
  },
  CHAT: {
    POST_MESSAGE: (agentId) => `/api/v1/agents/${agentId}/message`,
  },
  DISCOVERY: {
    MODELS: '/api/v1/search/discovery/models',
    TOOLS: '/api/v1/search/discovery/tools',
  },
  DATABASES: {
    VECTOR: '/api/v1/vectordb',
    COLLECTIONS: (dbId) => `/api/v1/vectordb/${dbId}/collections`,
  },
  SEARCH: {
    MESSAGE: '/api/v1/search',
  },
  VOICE: {
    SYNTHESIZE: '/api/v1/voice/synthesize',
    TRANSCRIBE: '/api/v1/voice/transcribe',
    SESSION: '/api/v1/voice/session',
    CONTEXT: ({ agentId, conversationId }) =>
      agentId
        ? `/api/v1/agents/${encodeURIComponent(agentId)}/conversations/${encodeURIComponent(conversationId)}/voice`
        : `/api/v1/conversations/${encodeURIComponent(conversationId)}/voice`,
    // Public, room-token-authenticated proxies used by the candidate interview room (no login).
    ROOM_SESSION: '/api/v1/voice/room/session',
    ROOM_SYNTHESIZE: '/api/v1/voice/room/synthesize',
    ROOM_PROCTOR: '/api/v1/voice/room/proctor',
    REALTIME_TOOL_CALL: '/api/v1/voice/realtime/tool-call',
    CONTEXT_TOOL_CALL: ({ agentId, conversationId }) =>
      agentId
        ? `/api/v1/agents/${encodeURIComponent(agentId)}/conversations/${encodeURIComponent(conversationId)}/voice/realtime/tool-call`
        : `/api/v1/conversations/${encodeURIComponent(conversationId)}/voice/realtime/tool-call`,
    REALTIME_TURN: '/api/v1/voice/realtime/turn',
    CONTEXT_TURN: ({ agentId, conversationId }) =>
      agentId
        ? `/api/v1/agents/${encodeURIComponent(agentId)}/conversations/${encodeURIComponent(conversationId)}/voice/turn`
        : `/api/v1/conversations/${encodeURIComponent(conversationId)}/voice/turn`,
  },
  GMI: {
    ACTIVE_POLICY_DETAILS: '/api/v1/gmi/policies/active/details',
    ADMIN_BATCHES: '/api/v1/gmi/admin/enrollments/batches',
    ADMIN_BATCH_SUMMARY: (batchName, batchMonth) =>
      `/api/v1/gmi/admin/enrollments/batch-summary?batch_name=${encodeURIComponent(batchName)}&batch_month=${encodeURIComponent(batchMonth)}`,
    ADMIN_BATCH_REPORT: (batchName, batchMonth, status) => {
      const params = new URLSearchParams();
      params.set('batch_name', batchName);
      params.set('batch_month', batchMonth);
      if (status) params.set('status', status);
      return `/api/v1/gmi/admin/reports/coverage?${params.toString()}`;
    },
    AGENT_CONFIG: '/api/v1/gmi/agent-config',
    ENROLLMENT_DRAFT: '/api/v1/gmi/enrollment/draft',
    ENROLLMENT_MY: '/api/v1/gmi/enrollment/my',
    ENROLLMENT_PREFILL: '/api/v1/gmi/enrollment/prefill',
    ENROLLMENT_SUBMIT: '/api/v1/gmi/enrollment/submit',
    PREMIUM_CALCULATE: '/api/v1/gmi/premiums/calculate',
    PENDING_ENROLLMENT: '/api/v1/gmi/user/pending_enrollment',
    USER_DETAILS: '/api/v1/gmi/user/details',
  },
  CONVERSATIONS: {
    LIST: '/api/v1/conversations',
    BY_AGENT: (agentId) => `/api/v1/conversations/agent/${encodeURIComponent(agentId)}`,
    GET_ONE: (conversationId) => `/api/v1/conversations/${conversationId}`,
  },
  VAULTS: {
    GET_ALL: '/api/v1/env-variables',
    GET_ONE: (key) => `/api/v1/env-variables/${encodeURIComponent(key)}`,
    GET_VALUE: (key) => `/api/v1/env-variables/${encodeURIComponent(key)}/value`,
    CREATE: '/api/v1/env-variables',
    UPDATE: (key) => `/api/v1/env-variables/${encodeURIComponent(key)}`,
    DELETE: (key) => `/api/v1/env-variables/${encodeURIComponent(key)}`,
  },
  ML_MODELS: {
    GET_ALL: '/api/v1/models',
    REGISTER: '/api/v1/models',
    GET_VERSIONS: (name) => `/api/v1/models/${encodeURIComponent(name)}/versions`,
    PROMOTE: (name) => `/api/v1/models/${encodeURIComponent(name)}/promote`,
    PREDICT: (name) => `/api/v1/models/${encodeURIComponent(name)}/predict`,
    DELETE: (name) => `/api/v1/models/${encodeURIComponent(name)}`,
  },
  INVOICE: {
    // Customers
    CUSTOMERS: '/api/v1/ar/customers',
    CUSTOMER: (id) => `/api/v1/ar/customers/${id}`,
    // Projects
    PROJECTS: '/api/v1/ar/projects',
    PROJECT: (id) => `/api/v1/ar/projects/${id}`,
    // Currency Rates
    CURRENCIES: '/api/v1/ar/currencies',
    CURRENCY: (id) => `/api/v1/ar/currencies/${id}`,
    CURRENCY_RATE: '/api/v1/ar/currencies/rate',
    // Invoices
    INVOICES: '/api/v1/ar/invoices',
    INVOICE: (id) => `/api/v1/ar/invoices/${id}`,
    INVOICE_NEXT_NUMBER: '/api/v1/ar/invoices/next-number',
    INVOICE_SUBMIT: (id) => `/api/v1/ar/invoices/${id}/submit`,
    INVOICE_APPROVE: (id) => `/api/v1/ar/invoices/${id}/approve`,
    INVOICE_FINALIZE: (id) => `/api/v1/ar/invoices/${id}/finalize`,
    INVOICE_VOID: (id) => `/api/v1/ar/invoices/${id}/void`,
    INVOICE_MARK_PAID: (id) => `/api/v1/ar/invoices/${id}/mark-paid`,
    INVOICE_BULK_UPLOAD: '/api/v1/ar/invoices/bulk-upload',
    INVOICE_BULK_UPLOAD_STATUS: (jobId) => `/api/v1/ar/invoices/bulk-upload/${jobId}`,
    INVOICE_BULK_UPLOAD_ERRORS: (jobId) => `/api/v1/ar/invoices/bulk-upload/${jobId}/errors`,
    INVOICE_LOCK: (id) => `/api/v1/ar/invoices/${id}/lock`,
    INVOICE_UNLOCK: (id) => `/api/v1/ar/invoices/${id}/unlock`,
    // Payments
    PAYMENTS: '/api/v1/ar/payments',
    PAYMENT: (id) => `/api/v1/ar/payments/${id}`,
    PAYMENT_ALLOCATE: (id) => `/api/v1/ar/payments/${id}/allocate`,
    PAYMENT_DEALLOCATE: (id) => `/api/v1/ar/payments/${id}/deallocate`,
    PAYMENT_REVERSE: (id) => `/api/v1/ar/payments/${id}/reverse`,
    PAYMENT_ADVANCE: '/api/v1/ar/payments/advance',
    PAYMENT_BY_INVOICE: (id) => `/api/v1/ar/payments/invoice/${id}`,
    PAYMENT_BY_CUSTOMER: (id) => `/api/v1/ar/payments/customer/${id}`,
    PAYMENT_SUMMARY: (id) => `/api/v1/ar/payments/summary/${id}`,
    PAYMENT_ALLOCATIONS: (id) => `/api/v1/ar/payments/${id}/allocations`,
    INVOICE_ALLOCATIONS: (id) => `/api/v1/ar/invoices/${id}/allocations`,
    // Credit Notes
    CREDIT_NOTES: '/api/v1/ar/credit-notes',
    CREDIT_NOTE: (id) => `/api/v1/ar/credit-notes/${id}`,
    INVOICE_CREDIT_NOTES: (id) => `/api/v1/ar/invoices/${id}/credit-notes`,
    CREDIT_NOTE_APPROVE: (id) => `/api/v1/ar/credit-notes/${id}/approve`,
    CREDIT_NOTE_REJECT: (id) => `/api/v1/ar/credit-notes/${id}/reject`,
    // Reports
    REPORTS_DASHBOARD: '/api/v1/ar/reports/dashboard',
    REPORTS_AGING: '/api/v1/ar/reports/aging',
    REPORTS_RECEIVABLES: '/api/v1/ar/reports/receivables',
    REPORTS_RECEIVABLES_OVERDUE: '/api/v1/ar/invoice-reports/receivables-plain',
    REPORTS_REVENUE: '/api/v1/ar/reports/revenue',
    REPORTS_PROJECT_TOTAL_REVENUE: '/api/v1/ar/reports/project_total_revenue',
    REPORTS_PENDING_INVOICES: '/api/v1/ar/reports/pending_invoices',
    REPORTS_OVERDUE: '/api/v1/ar/reports/overdue',
    REPORTS_PAYMENT_TRENDS: '/api/v1/ar/reports/payment-trends',
    REPORTS_MSA_EXPIRATION: '/api/v1/ar/reports/msa-expiration',
    REPORTS_SOW_EXPIRATION: '/api/v1/ar/reports/sow-expiration',
  },
  INTERVIEW: {
    // Requisitions
    REQUISITIONS: '/api/v1/ta/requisitions',
    REQUISITION: (id) => `/api/v1/ta/requisitions/${id}`,
    REQUISITION_JD_UPLOAD: (id) => `/api/v1/ta/requisitions/${id}/jd-upload`,
    REQUISITION_EXTRACT: (id) => `/api/v1/ta/requisitions/${id}/extract`,
    // Candidates
    CANDIDATES: '/api/v1/ta/candidates',
    CANDIDATE: (id) => `/api/v1/ta/candidates/${id}`,
    CANDIDATE_CV_UPLOAD: (id) => `/api/v1/ta/candidates/${id}/cv-upload`,
    CANDIDATE_CV_DOWNLOAD: (id) => `/api/v1/ta/candidates/${id}/cv-download`,
    CANDIDATE_EXTRACT: (id) => `/api/v1/ta/candidates/${id}/extract`,
    CANDIDATE_CLAIMS: (id) => `/api/v1/ta/candidates/${id}/claims`,
    // Applications
    APPLICATIONS: '/api/v1/ta/applications',
    APPLICATION: (id) => `/api/v1/ta/applications/${id}`,
    APPLICATION_PRECHECK: (id) => `/api/v1/ta/applications/${id}/precheck`,
    APPLICATION_FOCUS_AREAS: (id) => `/api/v1/ta/applications/${id}/focus-areas`,
    APPLICATION_GENERATE_PLAN: (id) => `/api/v1/ta/applications/${id}/plans/generate`,
    // Interview Plans
    PLANS: '/api/v1/ta/plans',
    PLAN: (id) => `/api/v1/ta/plans/${id}`,
    PLAN_APPROVE: (id) => `/api/v1/ta/plans/${id}/approve`,
    // Interview Sessions
    SESSIONS: '/api/v1/ta/sessions',
    SESSION: (id) => `/api/v1/ta/sessions/${id}`,
    SESSION_START: (id) => `/api/v1/ta/sessions/${id}/start`,
    SESSION_COMPLETE: (id) => `/api/v1/ta/sessions/${id}/complete`,
    SESSION_COMPLETE_INTERVIEW: (id) => `/api/v1/ta/sessions/${id}/complete-interview`,
    SESSION_CANCEL: (id) => `/api/v1/ta/sessions/${id}/cancel`,
    SESSION_SCHEDULE_TEAMS: (id) => `/api/v1/ta/sessions/${id}/schedule-teams`,
    SESSION_CONSENT: (id) => `/api/v1/ta/sessions/${id}/consent`,
    SESSION_TRANSCRIPT_UPLOAD: (id) => `/api/v1/ta/sessions/${id}/transcript-upload`,
    SESSION_TRANSCRIPT_FETCH: (id) => `/api/v1/ta/sessions/${id}/transcript-fetch`,
    SESSION_GENERATE_EVALUATION: (id) => `/api/v1/ta/sessions/${id}/evaluations/generate`,
    SESSION_LIVE_BOT_STATUS: (id) => `/api/v1/ta/sessions/${id}/live-bot/status`,
    SESSION_LIVE_BOT_MANIFEST: (id) => `/api/v1/ta/sessions/${id}/live-bot/manifest`,
    SESSION_LIVE_BOT_VALIDATE: (id) => `/api/v1/ta/sessions/${id}/live-bot/validate`,
    SESSION_LIVE_BOT_JOIN: (id) => `/api/v1/ta/sessions/${id}/live-bot/join`,
    SESSION_LIVE_BOT_LEAVE: (id) => `/api/v1/ta/sessions/${id}/live-bot/leave`,
    // Candidate interview room (public, room-token-authenticated)
    SESSION_ROOM_BOOTSTRAP: (id) => `/api/v1/ta/sessions/${id}/live-bot/room-bootstrap`,
    SESSION_ROOM_CONSENT: (id) => `/api/v1/ta/sessions/${id}/live-bot/room-consent`,
    SESSION_ROOM_TURN: (id) => `/api/v1/ta/sessions/${id}/live-bot/turn`,
    SESSION_ROOM_TRANSCRIPT_APPEND: (id) => `/api/v1/ta/sessions/${id}/live-bot/transcript-append`,
    SESSION_ROOM_PROCTOR_FRAME: (id) => `/api/v1/ta/sessions/${id}/live-bot/proctor-frame`,
    SESSION_ROOM_INTEGRITY_EVENT: (id) => `/api/v1/ta/sessions/${id}/live-bot/room-integrity-event`,
    SESSION_ROOM_LIVEKIT_SESSION: (id) => `/api/v1/ta/sessions/${id}/live-bot/livekit-session`,
    SESSION_ROOM_COMPLETE: (id) => `/api/v1/ta/sessions/${id}/live-bot/complete`,
    // Recruiter live monitor (authenticated)
    SESSION_LIVE_MONITOR: (id) => `/api/v1/ta/sessions/${id}/live-monitor`,
    // Candidate room link lifecycle (POST mint/rotate, DELETE revoke)
    SESSION_ROOM_LINK: (id) => `/api/v1/ta/sessions/${id}/room-link`,
    // Mint/reuse the room link and email it to the candidate (dev: redirected to override inbox)
    SESSION_SEND_INVITE: (id) => `/api/v1/ta/sessions/${id}/send-invite`,
    // Create the next interview round (L2/L3/managerial…) as a new session.
    SESSION_REINTERVIEW: (id) => `/api/v1/ta/sessions/${id}/reinterview`,
    // Evaluations
    EVALUATIONS: '/api/v1/ta/evaluations',
    EVALUATION: (id) => `/api/v1/ta/evaluations/${id}`,
    EVALUATION_REVIEW: (id) => `/api/v1/ta/evaluations/${id}/review`,
    EVALUATION_FINALIZE: (id) => `/api/v1/ta/evaluations/${id}/finalize`,
    // Decisions
    DECISIONS: '/api/v1/ta/decisions',
    DECISION: (id) => `/api/v1/ta/decisions/${id}`,
    DASHBOARD: '/api/v1/ta/dashboard',
    AUDIT: '/api/v1/ta/audit',
    SETTINGS: '/api/v1/ta/settings',
    RETENTION_POLICY: '/api/v1/ta/retention/policy',
    RETENTION_PURGE: '/api/v1/ta/retention/purge',
    ATS_CONNECTORS: '/api/v1/ta/ats/connectors',
    ATS_CONNECTOR: (provider) => `/api/v1/ta/ats/connectors/${encodeURIComponent(provider)}`,
    ATS_VALIDATE: (provider) => `/api/v1/ta/ats/${encodeURIComponent(provider)}/validate`,
    ATS_SYNC: (provider) => `/api/v1/ta/ats/${encodeURIComponent(provider)}/sync`,
    EVALUATION_PUSH_ATS: (id) => `/api/v1/ta/evaluations/${id}/push-ats`,
  },
  SIGNAL: {
    // Runtime identity / capability discovery
    META: '/api/v1/signal/meta',
    // Overview
    OVERVIEW: '/api/v1/signal/overview',
    SOURCE_HEALTH: '/api/v1/signal/sources/health',
    // Events
    EVENTS: '/api/v1/signal/events',
    EVENT: (id) => `/api/v1/signal/events/${id}`,
    STREAM: '/api/v1/signal/stream',
    // Incidents
    INCIDENTS: '/api/v1/signal/incidents',
    INCIDENT: (id) => `/api/v1/signal/incidents/${id}`,
    DECLARE: '/api/v1/signal/incidents/declare',
    RESOLVE_INCIDENT: (id) => `/api/v1/signal/incidents/${id}/resolve`,
    OVERRIDE_RESOLVE_INCIDENT: (id) => `/api/v1/signal/incidents/${id}/resolve/override`,
    REOPEN_INCIDENT: (id) => `/api/v1/signal/incidents/${id}/reopen`,
    ACK_INCIDENT: (id) => `/api/v1/signal/incidents/${id}/ack`,
    ASSIGN_INCIDENT: (id) => `/api/v1/signal/incidents/${id}/assign`,
    INCIDENT_NOTES: (id) => `/api/v1/signal/incidents/${id}/notes`,
    INCIDENT_FEEDBACK: (id) => `/api/v1/signal/incidents/${id}/feedback`,
    REFRESH_INCIDENT_EVIDENCE: (id) => `/api/v1/signal/incidents/${id}/evidence/refresh`,
    DECISION_PACK: (id) => `/api/v1/signal/incidents/${id}/decision-pack`,
    REFRESH_DECISION_PACK: (id) => `/api/v1/signal/incidents/${id}/decision-pack/refresh`,
    RESPONSE_PLAN: (id) => `/api/v1/signal/incidents/${id}/response-plan`,
    RESOLUTION_LEARNING: (id) => `/api/v1/signal/incidents/${id}/resolution-learning`,
    REFRESH_RESPONSE_PLAN: (id) => `/api/v1/signal/incidents/${id}/response-plan/refresh`,
    REVIEW_RESPONSE_DECISION: (id, decisionId) =>
      `/api/v1/signal/incidents/${id}/response-plan/decisions/${encodeURIComponent(decisionId)}/review`,
    POSTMORTEM: (id) => `/api/v1/signal/incidents/${id}/postmortem`,
    RUN_ACTION: (id, name) => `/api/v1/signal/incidents/${id}/actions/${name}`,
    // Read-only pre-flight probe for one action — dispatch mode + runtime checks
    PREFLIGHT: (id, action) => `/api/v1/signal/incidents/${id}/actions/${action}/preflight`,
    RUN_LOG: (id, runId) => `/api/v1/signal/incidents/${id}/runs/${encodeURIComponent(runId)}/log`,
    OP_APPROVE: (id, runId, opId) =>
      `/api/v1/signal/incidents/${id}/runs/${encodeURIComponent(runId)}/ops/${encodeURIComponent(opId)}/approve`,
    OP_DENY: (id, runId, opId) =>
      `/api/v1/signal/incidents/${id}/runs/${encodeURIComponent(runId)}/ops/${encodeURIComponent(opId)}/deny`,
    AUTO_MODE_ABORT: (id) => `/api/v1/signal/incidents/${id}/auto-mode/abort`,
    AUTO_MODE_LEDGER: '/api/v1/signal/auto-mode/ledger',
    // Canonical service ownership / runbook catalog
    SERVICES: '/api/v1/signal/services',
    // Code intelligence — emitting log sites from the Atlas-generated catalog
    CODESITES: '/api/v1/signal/codesites',
    // Maintenance windows
    MAINTENANCE: '/api/v1/signal/maintenance',
    END_MAINTENANCE: (id) => `/api/v1/signal/maintenance/${id}/end`,
    // Topology
    TOPOLOGY: '/api/v1/signal/topology',
    TOPOLOGY_EDGES: '/api/v1/signal/topology/edges',
    // Correlation chains
    CHAINS: '/api/v1/signal/chains',
    CHAIN: (name) => `/api/v1/signal/chains/${name}`,
    // Discovered correlation rules awaiting operator ratification
    PROPOSALS: '/api/v1/signal/proposals',
    REFRESH_PROPOSALS: '/api/v1/signal/proposals/refresh',
    APPROVE_PROPOSAL: (id) => `/api/v1/signal/proposals/${id}/approve`,
    REJECT_PROPOSAL: (id) => `/api/v1/signal/proposals/${id}/reject`,
    // Hygiene
    HYGIENE: '/api/v1/signal/hygiene',
    // Config
    CONFIG: '/api/v1/signal/config',
    // Incident-type catalog (?source=)
    CATALOG: '/api/v1/signal/catalog',
    // Integrations / sources
    INTEGRATIONS: '/api/v1/signal/integrations',
    INTEGRATION: (key) => `/api/v1/signal/integrations/${key}`,
    INTEGRATION_SETUP: (key) => `/api/v1/signal/integrations/${key}/setup`,
    INTEGRATION_TEST: (key) => `/api/v1/signal/integrations/${key}/test`,
    // Source instances (multi-workspace, PR5)
    INSTANCES: (key) => `/api/v1/signal/integrations/${key}/instances`,
    INSTANCE: (key, instance) => `/api/v1/signal/integrations/${key}/instances/${instance}`,
    INSTANCE_SETUP: (key, instance) =>
      `/api/v1/signal/integrations/${key}/instances/${instance}/setup`,
    INSTANCE_TEST: (key, instance) =>
      `/api/v1/signal/integrations/${key}/instances/${instance}/test`,
    // Workstations (multi-workstation, PR4/PR5)
    WORKSTATIONS: '/api/v1/signal/workstations',
    WORKSTATION: (id) => `/api/v1/signal/workstations/${id}`,
    RUNBOOK_COMPILE: '/api/v1/signal/runbooks/compile',
    WORKSTATION_RUNBOOKS: (id) => `/api/v1/signal/workstations/${id}/runbooks`,
    // Delivery routing
    DELIVERY: '/api/v1/signal/delivery',
    // AWS onboarding stack
    AWS_STACK: '/api/v1/signal/stacks/aws',
    // Scenario fixtures
    SCENARIOS: '/api/v1/signal/scenarios',
    RUN_SCENARIO: (name) => `/api/v1/signal/scenarios/${name}/run`,
  },
  HARNESS: {
    // Aziron Harness — LLM gateway admin plane (docs/HARNESS_GATEWAY_API.md)
    OVERVIEW: '/api/v1/harness/overview',
    USAGE: '/api/v1/harness/usage',
    PROVIDERS: '/api/v1/harness/providers',
    PROVIDER: (id) => `/api/v1/harness/providers/${encodeURIComponent(id)}`,
    KEYS: '/api/v1/harness/keys',
    KEY: (id) => `/api/v1/harness/keys/${encodeURIComponent(id)}`,
    PLANS: '/api/v1/harness/plans',
    PLAN: (id) => `/api/v1/harness/plans/${encodeURIComponent(id)}`,
    // Per-provider CREDENTIAL LADDER (harness_provider_keys). Distinct from the
    // provider row's own api_key, which is the legacy single-credential path:
    // these are the ordered rungs the gateway actually walks — CLI seats first,
    // then by priority ascending — and the only place plan-scoped keys live.
    PROVIDER_KEYS: (id) => `/api/v1/harness/providers/${encodeURIComponent(id)}/keys`,
    PROVIDER_KEY: (id) => `/api/v1/harness/provider-keys/${encodeURIComponent(id)}`,
    // Plan -> user/group bindings, holding OPAQUE Aziron ids (no FK, no join).
    PLAN_ASSIGNMENTS: (id) => `/api/v1/harness/plans/${encodeURIComponent(id)}/assignments`,
    PLAN_ASSIGNMENT: (id) => `/api/v1/harness/plan-assignments/${encodeURIComponent(id)}`,
    ALIASES: '/api/v1/harness/aliases',
    // MCP + first-party tool registry (org-scoped catalog)
    MCP_TOOLS: '/api/v1/harness/mcp/tools',
    // Aziron Atlas recall-savings passthrough
    SAVINGS: '/api/v1/harness/savings',
  },
  FILES: {
    EXTRACT_TEXT: '/api/v1/files/extract',
  },
  KEKA: {
    EMPLOYEES: '/api/v1/keka/employees',
  },
};

const CURRENCY_METADATA = {
  INR: { symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  USD: { symbol: '$', name: 'US Dollar', locale: 'en-US' },
  AUD: { symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' },
  EURO: { symbol: '€', name: 'Euro', locale: 'en-GB' },
  GBP: { symbol: '£', name: 'British Pound', locale: 'en-GB' },
};

export const CURRENCY_CONFIG = {
  USD: { locale: 'en-US', currency: 'USD', symbol: '$' },
  INR: { locale: 'en-IN', currency: 'INR', symbol: '₹' },
  AUD: { locale: 'en-AU', currency: 'AUD', symbol: 'A$' },
  EURO: { locale: 'en-GB', currency: 'EUR', symbol: '€' },
  EUR: { locale: 'en-GB', currency: 'EUR', symbol: '€' },
  GBP: { locale: 'en-GB', currency: 'GBP', symbol: '£' },
  JPY: { locale: 'ja-JP', currency: 'JPY', symbol: '¥' },
};

const buildCurrencyOption = (code) => ({
  value: code,
  shortLabel: `${code} (${CURRENCY_METADATA[code].symbol})`,
  longLabel: `${code} (${CURRENCY_METADATA[code].name})`,
});

export const INVOICE_CURRENCY_OPTIONS = ['INR', 'USD', 'AUD'].map(buildCurrencyOption);

export const CURRENCY_RATE_OPTIONS = ['INR', 'AUD', 'EURO', 'GBP'].map(buildCurrencyOption);

export const BILLING_BOOK_OPTIONS = [
  { value: 'Gophers India', label: 'Gophers India' },
  { value: 'Aziro US', label: 'Aziro US' },
  { value: 'Aziro AUS', label: 'Aziro AUS' },
  { value: 'Aziro India', label: 'Aziro India' },
];

export const TEAM_CATEGORY_OPTIONS = [
  { value: 'GB Staffing', label: 'GB Staffing' },
  { value: 'Digital', label: 'Digital' },
  { value: 'Infrastructure', label: 'Infrastructure' },
];

export const SIDEBAR_ITEMS = {
  BUILD: {
    GROUP_LABEL: 'BUILD',
    ITEMS: [
      {
        label: 'Flows',
        icon: WorkflowIcon,
        isActive: false,
        to: 'flows',
        description: 'Create and manage your flows, run history and run issues',
      },
      {
        label: 'Agents',
        icon: ComputerIcon,
        isActive: false,
        to: '/dashboard',
        description: 'Create and oversee your team of virtual professionals.',
      },
    ],
  },
  PLATFORM: {
    GROUP_LABEL: 'PLATFORM',
    ITEMS: [
      {
        label: 'Storage',
        icon: StorageIcon,
        isActive: false,
        to: 'storage',
      },
      {
        label: 'Logs',
        icon: TextFileIcon,
        isActive: false,
        to: 'logs',
      },
      {
        label: 'Vaults',
        icon: KeyIcon,
        isActive: false,
        to: 'vaults',
      },
      {
        label: 'Connectors',
        icon: ConnectorsIcon,
        isActive: false,
        to: 'connectors',
      },
      {
        label: 'Templates',
        icon: TemplatesIcon,
        isActive: false,
        to: 'templates',
      },
    ],
  },
  MANAGE: {
    GROUP_LABEL: 'MANAGE',
    ITEMS: [
      {
        label: 'Usage',
        icon: UsageIcon,
        isActive: false,
        to: 'usage',
      },
      {
        label: 'Resources',
        icon: ResourcesIcon,
        isActive: false,
        to: 'resources',
      },
    ],
  },
};

export const PAGE_HEIGHT = 842; // px for reduced A4 display (~75% of full size)
export const PAGE_WIDTH = 595; // px for reduced A4 display (~75% of full size)

export const DOCUMENT_STYLE = {
  headerBorder: 'D1D5DB',
  titleColor: '05339C',
};

export const PAGE_PADDING = 160; // header + footer space

/**
 * Template Component Registry
 * Centralized registry for all document templates with support for preview and download variants
 *
 * Structure:
 * {
 *   [type]: {
 *     [template]: {
 *       preview: Component,     // HTML-based component for in-app preview (React component)
 *       metadata: {
 *         name: string,
 *         description: string,
 *         category: string,
 *         supportedFormats: string[] // e.g., ['pdf', 'docx']
 *       }
 *     }
 *   }
 * }
 *
 * Usage:
 * - Backend sends: { type: 'resume', template: 'professional' }
 * - Preview: TEMPLATE_REGISTRY['resume']['professional'].preview
 * - Download templates are lazy-loaded via template-util download loader map
 */
export const TEMPLATE_REGISTRY = {
  resume: {
    professional: {
      preview: professionalTemplate,
      metadata: {
        name: 'Professional Resume',
        description: 'Professional Resume template with clean layout',
        category: 'resume',
        supportedFormats: ['pdf', 'docx'],
      },
    },
    // Future Resume templates can be added here:
    // modern: {
    //   preview: ModernCVPreview,
    //   download: ModernCVDownload,
    //   metadata: { ... }
    // },
  },
  // Future document types can be added here:
  // invoice: {
  //   professional: {
  //     preview: InvoicePreview,
  //     download: InvoiceDownload,
  //     metadata: { ... }
  //   }
  // },
  // report: {
  //   technical: {
  //     preview: TechnicalReportPreview,
  //     download: TechnicalReportDownload,
  //     metadata: { ... }
  //   }
  // }
};

export const MAX_FILE_SIZE_MB = 5;

// Allowed file types for upload (MIME types)
export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
];

// Allowed file extensions for upload (for input accept attribute)
export const ALLOWED_FILE_EXTENSIONS =
  '.pdf,.txt,.csv,.xls,.xlsx,.doc,.docx,.png,.jpg,.jpeg,.gif,.webp';

/**
 * Document file types enumeration
 */
export const DOCUMENT_FILE_TYPES = {
  PDF: 'pdf',
  DOCX: 'docx',
  DOC: 'doc',
  TXT: 'txt',
  HTML: 'html',
  JSON: 'json',
  XML: 'xml',
  CSV: 'csv',
};

// MIME type mapping to file extensions
export const MIME_TYPES_MAP = {
  'application/pdf': DOCUMENT_FILE_TYPES.PDF,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    DOCUMENT_FILE_TYPES.DOCX,
  'application/msword': DOCUMENT_FILE_TYPES.DOC,
  'text/plain': DOCUMENT_FILE_TYPES.TXT,
  'text/html': DOCUMENT_FILE_TYPES.HTML,
  'application/json': DOCUMENT_FILE_TYPES.JSON,
  'application/xml': DOCUMENT_FILE_TYPES.XML,
  'text/xml': DOCUMENT_FILE_TYPES.XML,
  'text/csv': DOCUMENT_FILE_TYPES.CSV,
};

export const DEV_ENV = import.meta.env.DEV;

/**
 * Document action types enumeration
 */
export const DOCUMENT_ACTION_TYPES = {
  DOWNLOAD: 'download',
  PREVIEW: 'preview',
  SHARE: 'share',
  PRINT: 'print',
  EDIT: 'edit',
  DELETE: 'delete',
};

export const MB = 1 * 1024 * 1024;
export const DEFAULT_VECTOR_DB_PROVIDER = 'qdrant';
export const DEFAULT_EMBEDDING_PROVIDER = 'openai';
export const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small';
export const DEFAULT_CHUNK_SIZE = 10_000;
export const DEFAULT_CHUNK_OVERLAP = 1_000;
export const COLLECTION_SUFFIX_MIN = 1000000000;
export const COLLECTION_SUFFIX_RANGE = 9000000000;

export const KHUB_RESOURCES = 'kHubResources';
export const AGENT_CONTEXTS = 'agentContexts';
export const STORE_NAME = 'FilesStore';
export const DB_NAME = 'kHubFilesDB';

export const PWA_DB_NAME = 'aziron-pwa-db';
export const PWA_STORE_NAME = 'pwa-preferences';

export const AGENT_UPLOADS_DB_NAME = 'aziron-agent-uploads';
export const AGENT_UPLOADS_STORE = 'agentUploads';

export const CHAT_SESSIONS_DB_NAME = 'aziron-chat-sessions';
export const CHAT_SESSIONS_STORE = 'chatSessions';
export const CHAT_SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

export const K_HUB_ACTIONS_FILES = 'k-hub-actions-files';

export const ADD_COLLECTIONS = 'add-collections';

export const K_H_UPLOAD = 'k-h-upload';

export const K_H_ERR = 'k-h-err';

export const CONV_HISTORY = 'conv-history';

export const VITAL_EVENTS_GROUPS = {
  REASONING: 'REASONING',
  TOOL_CALL: 'TOOL_CALL',
  AGENT_ANSWER: 'AGENT_ANSWER',
  FLOW_GENERATION: 'FLOW_GENERATION',
  FLOW_PROGRESS: 'FLOW_PROGRESS',
  PULSE_TIMELINE: 'PULSE_TIMELINE',
};

export const EVENT_CONFIG = {
  REASONING: {
    icon: Brain,
    label: 'Thinking',
    iconColor: 'text-red-400 dark:text-red-300',
  },
  TOOL_CALL: {
    icon: Wrench,
    label: 'Tool execution(s)',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  FLOW_GENERATION: {
    icon: FlowTileIcon,
    label: 'Generating flow',
    labelDone: 'Flow generated',
    iconColor: 'text-purple-500 dark:text-purple-400',
  },
};

export const PROFILE_TABS = [
  { value: 'appearance', label: 'Appearance', icon: Palette },
  // { value: 'account', label: 'Account', icon: User },
  { value: 'notification', label: 'Notifications', icon: Bell },
  // { value: 'security', label: 'Security', icon: Shield },
  // { value: 'data-privacy', label: 'Data & Privacy', icon: Lock },
  // { value: 'billing', label: 'Billing & Usage', icon: CreditCard },
  { value: 'integration', label: 'Integration', icon: Grid3x3 },
  // RETIRED: 'LLM Providers' configured the LLM transport when it ran embedded
  // in aziron-server. Transport now lives in the standalone Aziron Harness, so
  // providers/keys/plans are managed on Harness → Providers (nav: /harness).
  // The legacy /api/admin/llm-providers endpoints still answer (they are the
  // migration source for cmd/harness-import and back the model registry), but
  // editing them no longer affects live traffic — which is exactly why the tab
  // is gone rather than left as a trap.
  // { value: 'llm-providers', label: 'LLM Providers', icon: Server },
  { value: 'support', label: 'Support', icon: HelpCircle },
];

export const VS_CODE_REDIRECT_DELAY_MS = 800;
export const MS_OAUTH_STATE_STORAGE_KEY = 'ms_oauth_state';
export const THEME_STORAGE_KEY = 'aziron-ui-theme';

export const ENV_VALUE = 'prod';

export const DISABLE_FEATURES = [
  'notification',
  'integration',
  'support',
  'workspace',
  'logs',
  'connectors',
];

export const LABEL_ANIMATION_MS = 300;
export const LABEL_TRANSITION = `max-width ${LABEL_ANIMATION_MS}ms ease-in-out, opacity ${LABEL_ANIMATION_MS}ms ease-in-out, margin-left ${LABEL_ANIMATION_MS}ms ease-in-out, transform ${LABEL_ANIMATION_MS}ms ease-in-out`;

export const ROOT_PAGES = {
  INSURANCE: 'insurance',
};
