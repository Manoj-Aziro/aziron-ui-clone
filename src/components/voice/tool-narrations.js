/**
 * Narration strings for tool calls and streaming events used by the voice conversation system.
 * Keys match tool_name values from SSE stream events.
 */

export const TOOL_NARRATIONS = {
  // Observability / logging
  splunk_search: 'Querying the Splunk logs...',
  splunk_query: 'Querying the Splunk logs...',
  log_search: 'Searching through the logs...',

  // Health / monitoring
  health_check: 'Checking system health...',
  health_monitor: 'Checking system health...',
  check_health: 'Checking system health...',
  monitor_service: 'Monitoring the service...',

  // Remote execution
  ssh_execute: 'Running the remediation script on the server...',
  ssh_command: 'Executing commands on the server...',
  run_command: 'Executing the command...',
  execute_script: 'Running the script...',

  // Kubernetes
  kubectl: 'Querying the Kubernetes cluster...',
  kubectl_exec: 'Executing commands in Kubernetes...',
  kubectl_get: 'Fetching Kubernetes resources...',
  kubectl_apply: 'Applying Kubernetes configuration...',

  // Database
  database_query: 'Running a database query...',
  sql_query: 'Running a SQL query...',
  db_query: 'Querying the database...',

  // Search / knowledge
  web_search: 'Searching the web for information...',
  knowledge_search: 'Searching the knowledge base...',
  search: 'Searching for relevant information...',

  // Jira / ticketing
  jira_get: 'Fetching the Jira issue...',
  jira_create: 'Creating a Jira ticket...',
  jira_update: 'Updating the Jira issue...',
  jira_search: 'Searching Jira...',

  // File operations
  file_read: 'Reading file contents...',
  file_write: 'Writing to file...',
  read_file: 'Reading the file...',
  write_file: 'Writing the file...',

  // API / HTTP
  api_call: 'Calling the external API...',
  http_request: 'Making an HTTP request...',
  rest_call: 'Calling the REST endpoint...',

  // RCA / analysis
  root_cause_analysis: 'Performing root cause analysis...',
  analyze_logs: 'Analyzing the logs...',
  anomaly_detection: 'Detecting anomalies...',

  // Notifications
  send_alert: 'Sending the alert...',
  send_notification: 'Sending the notification...',
  slack_message: 'Sending a Slack message...',
};

export const EVENT_NARRATIONS = {
  thinking: 'Let me think about this...',
  agent_thinking: 'Let me think about this...',
  // tool_execution_start is narrated by tool name via TOOL_NARRATIONS
  tool_execution_start: null,
  tool_execution_complete: null, // silent — tool result will follow
};
