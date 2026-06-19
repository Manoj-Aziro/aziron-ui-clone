import * as flowUtils from '/src/components/flow-builder/utils.js';
import * as flowNormalizers from '/src/components/flow-builder/normalizers.js';
import * as cronUtils from '/src/components/flow-builder/cron/cronScheduleUtils.js';
import * as cronConstants from '/src/components/flow-builder/cron/constants.js';
import * as peopleUtils from '/src/components/flow-builder/people/peopleVariableUtils.js';
import * as flowSerialization from '/src/components/flow-builder/serialization.js';
import * as flowMetrics from '/src/components/flow-builder/flowMetrics.js';
import * as insuranceAdapters from '/src/components/profile/insurance-enrollment/apiAdapters.js';
import * as pulseTimeline from '/src/lib/pulseTimeline.js';

const MODULE_NAMES = [
  'flowUtils',
  'flowNormalizers',
  'cronUtils',
  'cronConstants',
  'peopleUtils',
  'flowSerialization',
  'flowMetrics',
  'insuranceAdapters',
  'pulseTimeline',
];

const createSummary = () => ({
  calls: 0,
  expectedErrors: 0,
  modules: Object.fromEntries(MODULE_NAMES.map((name) => [name, 0])),
  failures: [],
});

const toMessage = (error) => error?.message || String(error);

function record(summary, moduleName, label, fn) {
  try {
    const value = fn();
    summary.calls += 1;
    summary.modules[moduleName] += 1;
    return value;
  } catch (error) {
    summary.failures.push(`${moduleName}.${label}: ${toMessage(error)}`);
    return null;
  }
}

function recordExpectedError(summary, moduleName, label, fn) {
  try {
    fn();
    summary.failures.push(`${moduleName}.${label}: expected an error`);
  } catch {
    summary.calls += 1;
    summary.expectedErrors += 1;
    summary.modules[moduleName] += 1;
  }
}

function recordCases(summary, moduleName, label, cases, fn) {
  cases.forEach((entry, index) => {
    record(summary, moduleName, `${label}-${index}`, () => fn(entry, index));
  });
}

const makeNode = (id, x, y, data = {}, size = {}) => ({
  id,
  type: 'base-node',
  position: { x, y },
  measured: { width: size.width ?? 220, height: size.height ?? 72 },
  data: {
    label: id,
    nodeType: data.nodeType || 'agent',
    isStarter: false,
    isTerminal: false,
    ...data,
  },
});

const baseNodes = () => [
  makeNode('start', 0, 0, {
    label: 'Start',
    nodeType: 'chat_trigger',
    isStarter: true,
    showTargetHandle: false,
  }),
  makeNode('branch', 420, 0, { label: 'Webhook or manual applicable', nodeType: 'if_else' }),
  makeNode('approve', 840, 0, { label: 'Approve Request', nodeType: 'human_approval' }),
  makeNode('done', 1260, 190, { label: 'Done', nodeType: 'notification', isTerminal: true }),
];

const baseEdges = () => [
  { id: 'e-start-branch', source: 'start', target: 'branch', sourceHandle: 'source' },
  { id: 'e-branch-approve', source: 'branch', target: 'approve', sourceHandle: 'true' },
  { id: 'e-approve-done', source: 'approve', target: 'done', sourceHandle: 'approved' },
];

function exerciseCronConstants(summary) {
  record(summary, 'cronConstants', 'hour-label-good', () => cronConstants.getHourOptionLabel(23));
  record(summary, 'cronConstants', 'hour-label-bad', () => cronConstants.getHourOptionLabel(99));
  record(summary, 'cronConstants', 'minute-label-good', () =>
    cronConstants.getMinuteOptionLabel('07')
  );
  record(summary, 'cronConstants', 'minute-label-fallback', () =>
    cronConstants.getMinuteOptionLabel('bogus')
  );
  record(summary, 'cronConstants', 'timezone-options-custom', () =>
    cronConstants.buildTimezoneOptions(['UTC', 'Asia/Kolkata'])
  );
  record(summary, 'cronConstants', 'timezone-options-default', () =>
    cronConstants.buildTimezoneOptions().slice(0, 3)
  );
  record(summary, 'cronConstants', 'month-day-good', () =>
    cronConstants.getMonthDayOptionLabel(31)
  );
  record(summary, 'cronConstants', 'month-day-bad', () => cronConstants.getMonthDayOptionLabel(0));
  record(summary, 'cronConstants', 'supported-timezones', () =>
    cronConstants.getSupportedTimezones().slice(0, 2)
  );
  recordCases(summary, 'cronConstants', 'cron-day-to-rrule', [0, 1, 6, 9, '2'], (day) =>
    cronConstants.cronDayToRruleWeekday(day)
  );
  recordCases(summary, 'cronConstants', 'rrule-day-to-cron', ['MO', 'su', 'bad', null], (day) =>
    cronConstants.rruleWeekdayToCronDay(day)
  );
}

function exercisePeopleUtils(summary) {
  recordCases(
    summary,
    'peopleUtils',
    'normalize-emails',
    [
      ['USER@EXAMPLE.COM', '', 'other@example.com'],
      ' first@example.com, SECOND@example.com ',
      '["Json@Example.com","json@example.com"]',
      '[broken',
      null,
    ],
    (value) => peopleUtils.normalizePeopleEmails(value)
  );
  record(summary, 'peopleUtils', 'dedupe-emails', () =>
    peopleUtils.dedupePeopleEmails(['A@EXAMPLE.COM', 'a@example.com', '', 'b@example.com'])
  );
  record(summary, 'peopleUtils', 'validate-empty', () => peopleUtils.validatePeopleEmails([]));
  record(summary, 'peopleUtils', 'validate-invalid', () =>
    peopleUtils.validatePeopleEmails(['ok@example.com', 'not-an-email'])
  );
  record(summary, 'peopleUtils', 'get-people-variable-emails', () =>
    peopleUtils.getPeopleVariableEmails({ defaultValue: 'Owner@Example.com, owner@example.com' })
  );
  record(summary, 'peopleUtils', 'prepare-people-sync', () =>
    peopleUtils.preparePeopleVariableForBackend(
      { name: 'owners', default: [], value: ['A@EXAMPLE.COM'] },
      { syncDefaultValue: true }
    )
  );
  record(summary, 'peopleUtils', 'prepare-people-default', () =>
    peopleUtils.preparePeopleVariableForBackend({
      name: 'watchers',
      default_value: [],
      value: 'watcher@example.com',
    })
  );
  record(summary, 'peopleUtils', 'normalize-user', () =>
    peopleUtils.normalizeUser({
      first_name: 'Ana',
      last_name: 'Diaz',
      email: ' ANA@EXAMPLE.COM ',
      profile_picture: '/avatar.png',
    })
  );
  recordCases(
    summary,
    'peopleUtils',
    'normalize-users-response',
    [
      [{ email: 'array@example.com' }, { email: '' }],
      { items: [{ email: 'items@example.com' }] },
      { users: [{ email: 'users@example.com' }] },
      { data: [{ email: 'data@example.com' }] },
      { nope: [] },
    ],
    (value) => peopleUtils.normalizeUsersResponse(value)
  );
}

function exerciseCronUtils(summary) {
  exerciseCronConstants(summary);
  exercisePeopleUtils(summary);

  record(summary, 'cronUtils', 'create-default', () =>
    cronUtils.createDefaultSchedule({ hour: 8, minute: 45 })
  );
  recordCases(
    summary,
    'cronUtils',
    'timezone-variable-name',
    [
      null,
      {},
      { name: 'hr_cron_expression' },
      { name: 'hr_cron' },
      { name: 'owner', timezone_variable: 'owner_tz' },
      { name: 'plain' },
    ],
    (variable) => cronUtils.resolveTimezoneVariableName(variable)
  );
  record(summary, 'cronUtils', 'find-timezone-variable', () =>
    cronUtils.findTimezoneVariable({ name: 'hr_cron_expression' }, [
      { name: 'hr_cron_timezone', value: 'Asia/Kolkata' },
    ])
  );
  record(summary, 'cronUtils', 'find-timezone-variable-nonarray', () =>
    cronUtils.findTimezoneVariable({ name: 'hr_cron_expression' }, null)
  );
  recordCases(
    summary,
    'cronUtils',
    'timezone-value',
    [
      [{ name: 'a_cron' }, [{ name: 'a_cron_timezone', value: 'UTC' }], 'Asia/Kolkata'],
      [{ name: 'b_cron' }, [{ name: 'b_cron_timezone', default_value: 'Europe/London' }], 'UTC'],
      [{ name: 'c_cron' }, [{ name: 'c_cron_timezone', defaultValue: 'America/New_York' }], 'UTC'],
      [{ name: 'missing' }, [], 'UTC'],
    ],
    ([variable, variables, fallback]) => cronUtils.getTimezoneValue(variable, variables, fallback)
  );
  recordCases(
    summary,
    'cronUtils',
    'parse-cron',
    [
      '',
      null,
      'not cron',
      '0 9 * * *',
      '15 8 * * 1-5',
      '30 6 * * 1,3,5',
      '45 7 12 * *',
      'bad 25 * * *',
      '5 4 * 6 *',
      '0 0 * * 0,6',
    ],
    (cron) => cronUtils.parseCronToSchedule(cron)
  );
  recordCases(
    summary,
    'cronUtils',
    'schedule-to-cron',
    [
      { frequency: cronConstants.CRON_FREQUENCIES.CUSTOM, rawCron: '*/15 * * * *' },
      { frequency: cronConstants.CRON_FREQUENCIES.DAILY, hour: '9', minute: '5' },
      { frequency: cronConstants.CRON_FREQUENCIES.WEEKDAYS, hour: 10, minute: 0 },
      { frequency: cronConstants.CRON_FREQUENCIES.WEEKLY, hour: 8, minute: 30, daysOfWeek: [] },
      {
        frequency: cronConstants.CRON_FREQUENCIES.WEEKLY,
        hour: 8,
        minute: 30,
        daysOfWeek: [5, 1, 1, Number.NaN],
      },
      { frequency: cronConstants.CRON_FREQUENCIES.MONTHLY, hour: 7, minute: 15, monthDay: 99 },
      { frequency: 'mystery', rawCron: '' },
    ],
    (schedule) => cronUtils.scheduleToCron(schedule)
  );
  recordCases(
    summary,
    'cronUtils',
    'schedule-to-rrule',
    [
      { frequency: cronConstants.CRON_FREQUENCIES.DAILY, hour: 9, minute: 15 },
      { frequency: cronConstants.CRON_FREQUENCIES.WEEKDAYS, hour: 10, minute: 0 },
      {
        frequency: cronConstants.CRON_FREQUENCIES.WEEKLY,
        hour: 11,
        minute: 30,
        daysOfWeek: [0, 2, 4],
      },
      { frequency: cronConstants.CRON_FREQUENCIES.MONTHLY, hour: 6, minute: 5, monthDay: 14 },
      { frequency: cronConstants.CRON_FREQUENCIES.CUSTOM, rawCron: '* * * * *' },
    ],
    (schedule) => cronUtils.scheduleToRrule(schedule, 'UTC')
  );

  const dailyRrule = cronUtils.scheduleToRrule({
    frequency: cronConstants.CRON_FREQUENCIES.DAILY,
    hour: 9,
    minute: 15,
  });
  const weeklyRrule = cronUtils.scheduleToRrule({
    frequency: cronConstants.CRON_FREQUENCIES.WEEKLY,
    hour: 11,
    minute: 30,
    daysOfWeek: [0, 2, 4],
  });
  const weekdaysRrule = cronUtils.scheduleToRrule({
    frequency: cronConstants.CRON_FREQUENCIES.WEEKDAYS,
    hour: 10,
    minute: 0,
  });
  const monthlyRrule = cronUtils.scheduleToRrule({
    frequency: cronConstants.CRON_FREQUENCIES.MONTHLY,
    hour: 6,
    minute: 5,
    monthDay: 14,
  });

  recordCases(
    summary,
    'cronUtils',
    'parse-rrule',
    ['', 'not an rrule', dailyRrule, weeklyRrule, weekdaysRrule, monthlyRrule, 'FREQ=YEARLY'],
    (rrule) => cronUtils.parseRruleToSchedule(rrule)
  );
  recordCases(
    summary,
    'cronUtils',
    'resolve-schedule',
    [
      { cron: '5 9 * * *', rrule: weeklyRrule },
      { cron: '', rrule: monthlyRrule },
      { cron: '', rrule: 'broken' },
      {},
    ],
    (value) => cronUtils.resolveScheduleFromVariable(value)
  );
  recordCases(summary, 'cronUtils', 'describe-cron', ['', '0 10 * * 1-5', 'invalid cron'], (cron) =>
    cronUtils.describeCronExpression(cron)
  );
  record(summary, 'cronUtils', 'describe-schedule-with-zone', () =>
    cronUtils.describeSchedule(
      { frequency: cronConstants.CRON_FREQUENCIES.DAILY, hour: 8, minute: 0 },
      'Asia/Kolkata'
    )
  );
  recordCases(
    summary,
    'cronUtils',
    'valid-timezone',
    ['UTC', 'Asia/Kolkata', '', 'Bad/Zone'],
    (tz) => cronUtils.isValidTimezone(tz)
  );
  recordCases(
    summary,
    'cronUtils',
    'validate-schedule',
    [
      [{ frequency: cronConstants.CRON_FREQUENCIES.DAILY, hour: 24, minute: 0 }, 'UTC'],
      [{ frequency: cronConstants.CRON_FREQUENCIES.DAILY, hour: 23, minute: 60 }, 'UTC'],
      [
        { frequency: cronConstants.CRON_FREQUENCIES.WEEKLY, hour: 1, minute: 0, daysOfWeek: [] },
        'UTC',
      ],
      [
        { frequency: cronConstants.CRON_FREQUENCIES.MONTHLY, hour: 1, minute: 0, monthDay: 0 },
        'UTC',
      ],
      [{ frequency: cronConstants.CRON_FREQUENCIES.DAILY, hour: 1, minute: 0 }, 'Bad/Zone'],
      [{ frequency: cronConstants.CRON_FREQUENCIES.CUSTOM, rawCron: '' }, 'UTC'],
      [{ frequency: cronConstants.CRON_FREQUENCIES.CUSTOM, rawCron: '1 2 3' }, 'UTC'],
      [{ frequency: cronConstants.CRON_FREQUENCIES.CUSTOM, rawCron: 'bad bad bad bad bad' }, 'UTC'],
      [{ frequency: cronConstants.CRON_FREQUENCIES.CUSTOM, rawCron: '0 0 * * *' }, 'Bad/Zone'],
      [{ frequency: cronConstants.CRON_FREQUENCIES.WEEKDAYS, hour: 10, minute: 0 }, 'UTC'],
    ],
    ([schedule, timezone]) => cronUtils.validateSchedule(schedule, timezone)
  );
  record(summary, 'cronUtils', 'build-cron-variable-payload', () =>
    cronUtils.buildCronVariablePayload(
      { frequency: cronConstants.CRON_FREQUENCIES.MONTHLY, hour: 9, minute: 0, monthDay: 1 },
      'UTC'
    )
  );
  recordCases(
    summary,
    'cronUtils',
    'cron-variable-expression',
    [
      { value: '1 2 * * *' },
      { default_value: '2 3 * * *' },
      { defaultValue: '3 4 * * *' },
      { default: '4 5 * * *' },
      {},
    ],
    (variable) => cronUtils.getCronVariableExpression(variable)
  );
  record(summary, 'cronUtils', 'prepare-cron-sync', () =>
    cronUtils.prepareCronVariableForBackend(
      {
        name: 'hr_cron_expression',
        type: 'cron',
        value: '0 10 * * 1-5',
        default: '',
      },
      {
        syncDefaultValue: true,
        allVariables: [{ name: 'hr_cron_timezone', value: 'Asia/Kolkata' }],
      }
    )
  );
  record(summary, 'cronUtils', 'prepare-cron-default-fill', () =>
    cronUtils.prepareCronVariableForBackend({
      name: 'reports_cron',
      type: 'cron',
      value: '0 6 * * *',
      default_value: '',
    })
  );
  record(summary, 'cronUtils', 'prepare-flow-variables', () =>
    cronUtils.prepareFlowVariablesForBackend(
      [
        { name: 'owners', type: 'people', value: 'OWNER@EXAMPLE.COM' },
        { name: 'hr_cron_expression', type: 'cron', value: '0 8 * * 1-5' },
        { name: 'hr_cron_timezone', type: 'string', value: 'UTC' },
      ],
      { syncDefaultValue: true }
    )
  );
  record(summary, 'cronUtils', 'prepare-flow-variables-nonarray', () =>
    cronUtils.prepareFlowVariablesForBackend(null)
  );
  record(summary, 'cronUtils', 'hydrate-flow-variable-defaults', () =>
    cronUtils.hydrateFlowVariableDefaults([
      { name: 'owners', type: 'people', default_value: 'user@example.com' },
      { name: 'nightly_cron', type: 'cron', default_value: '0 2 * * *' },
      { name: 'plain', type: 'string', value: 'x' },
    ])
  );
}

function exerciseFlowUtils(summary) {
  const nodes = baseNodes();
  const edges = baseEdges();
  const lookup = new Map(nodes.map((node) => [node.id, node]));

  recordCases(
    summary,
    'flowUtils',
    'raw-dynamic-icon',
    [
      ['Chat voice capture', ''],
      ['Send upload response', ''],
      ['', 'webhook'],
      ['unknown', 'agent_call'],
      ['', ''],
    ],
    ([name, type]) => flowUtils.getRawDynamicIcon(name, type)
  );
  record(summary, 'flowUtils', 'unique-dynamic-icon-empty', () =>
    flowUtils.getUniqueDynamicIcon('n1', 'Analyze and recommend', 'agent_call', null)
  );
  record(summary, 'flowUtils', 'unique-dynamic-icon-used', () =>
    flowUtils.getUniqueDynamicIcon('n2', 'Analyze and recommend', 'agent_call', [
      { id: 'n1', data: { label: 'Analyze and recommend', nodeType: 'agent_call' } },
      { id: 'n3', data: { icon: flowUtils.FALLBACK_ICONS[0] } },
    ])
  );
  record(summary, 'flowUtils', 'generate-id', () => flowUtils.generateId('branch-sweep'));
  recordCases(
    summary,
    'flowUtils',
    'relative-handle-side',
    [
      { sourceNode: null, targetNode: nodes[0] },
      { sourceNode: nodes[0], targetNode: makeNode('right', 500, 0) },
      { sourceNode: nodes[0], targetNode: makeNode('left', -500, 0) },
      { sourceNode: nodes[0], targetNode: makeNode('bottom', 0, 500) },
      { sourceNode: nodes[0], targetNode: makeNode('top', 0, -500) },
    ],
    (value) => flowUtils.resolveRelativeHandleSide(value)
  );
  recordCases(
    summary,
    'flowUtils',
    'connection-handles',
    [
      { source: 'start', target: 'branch', sourceHandle: 'output', targetHandle: 'input' },
      { source: 'branch', target: 'approve', sourceHandle: 'true', targetHandle: 'target' },
      { source: 'branch', target: 'done', sourceHandle: '', targetHandle: '' },
      { source: 'approve', target: 'done', source_port: 'right', target_port: 'left' },
      { source_node: 'missing', target_node: 'done', source_port: 'custom', target_port: 'custom' },
    ],
    (connection) => flowUtils.resolveConnectionHandles(connection, lookup)
  );
  recordCases(
    summary,
    'flowUtils',
    'renderable-edge-handles',
    [
      { sourceNode: null, targetNode: null, sourceHandle: '', targetHandle: '' },
      { sourceNode: nodes[1], targetNode: nodes[2], sourceHandle: 'true', targetHandle: 'target' },
      { sourceNode: nodes[1], targetNode: makeNode('below', 420, 500), sourceHandle: 'false' },
      { sourceNode: nodes[0], targetNode: makeNode('above', 0, -500), sourceHandle: 'source' },
      {
        sourceNode: nodes[0],
        targetNode: makeNode('left', -500, 0),
        sourceHandle: 'custom-source',
        targetHandle: 'custom-target',
      },
    ],
    (value) => flowUtils.resolveRenderableEdgeHandles(value)
  );
  recordCases(
    summary,
    'flowUtils',
    'variable-type-label',
    ['bool', 'string', 'number', 'boolean', 'object', 'array', 'cron', 'unknown', null],
    (type) => flowUtils.normalizeFlowVariableTypeLabel(type)
  );
  recordCases(
    summary,
    'flowUtils',
    'reconcile-variable-type',
    [
      { type: 'object', value: ['a'] },
      { type: 'object', default_value: {}, description: 'comma-separated owners' },
      { type: 'bool', defaultValue: true },
      { value: 42 },
      { value: null },
      {},
    ],
    (variable) => flowUtils.reconcileFlowVariableType(variable)
  );
  recordCases(
    summary,
    'flowUtils',
    'normalize-variable-entry',
    [
      null,
      'raw',
      { name: 'owners', type: 'object', value: ['a'] },
      { name: 'flag', type: 'boolean', value: true },
    ],
    (variable) => flowUtils.normalizeFlowVariableEntry(variable)
  );
  recordCases(
    summary,
    'flowUtils',
    'normalize-variables',
    [
      [{ name: 'x', type: 'object', value: ['a'] }],
      { a: 1, b: true, c: ['x'], d: { ok: true }, e: null },
      null,
    ],
    (variables) => flowUtils.normalizeFlowVariables(variables)
  );
  recordCases(
    summary,
    'flowUtils',
    'effective-variable-value',
    [
      null,
      { value: 'v', default_value: 'd' },
      { value: undefined, default_value: 'd' },
      { defaultValue: 'dv' },
      {},
    ],
    (variable) => flowUtils.getFlowVariableEffectiveValueFromEntry(variable)
  );
  record(summary, 'flowUtils', 'serialize-flow-variables', () =>
    flowUtils.serializeFlowVariablesForBackend([
      { name: 'a', value: 1, defaultValue: 0 },
      { name: 'b', default_value: 'x' },
    ])
  );
  recordCases(
    summary,
    'flowUtils',
    'unwrap-flow-response',
    [
      null,
      2,
      '{"nodes":[],"connections":[]}',
      '{bad',
      { data: { flow: { nodes: [{ id: 'n' }], edges: [] } } },
      { payload: JSON.stringify({ nodes: [{ id: 'json' }], connections: [] }) },
      [{ item: { nodes: [{ id: 'array' }], edges: [] } }],
    ],
    (payload) => flowUtils.unwrapFlowResponse(payload)
  );
  record(summary, 'flowUtils', 'sync-schedule-config-no-vars', () =>
    flowUtils.syncScheduleConfigFromVariables({ variables: [], triggers: [{ type: 'schedule' }] })
  );
  record(summary, 'flowUtils', 'sync-schedule-config', () =>
    flowUtils.syncScheduleConfigFromVariables({
      variables: [
        { name: 'hr_cron_expression', value: '0 7 * * 1-5' },
        { name: 'hr_cron_timezone', value: 'Asia/Kolkata' },
      ],
      triggers: [{ type: 'schedule', config: { old: true } }, { type: 'manual' }],
      nodes: [
        { id: 'cron', type: 'cron', config: {} },
        { id: 'agent', type: 'agent' },
      ],
    })
  );
  record(summary, 'flowUtils', 'build-backend-flow-payload', () =>
    flowUtils.buildBackendFlowPayload({
      nodes,
      edges: [
        ...edges,
        {
          id: 'e-branch-done',
          source: 'branch',
          target: 'done',
          sourceHandle: 'false',
          data: { mappings: [{ from: 'result', to: 'input' }], status: 'completed' },
        },
      ],
      flowMetadata: {
        id: 'flow-1',
        name: 'Branch Sweep',
        version: '2',
        description: 'coverage',
        variables: [
          { name: 'owners', type: 'people', value: 'owner@example.com' },
          { name: 'hr_cron_expression', type: 'cron', value: '0 10 * * 1-5' },
          { name: 'hr_cron_timezone', type: 'string', value: 'UTC' },
        ],
      },
      sourceFlow: {
        id: 'flow-1',
        startNode: 'legacy-start',
        nodes: [{ id: 'legacy', type: 'agent', ui: { isStarter: true } }],
        edges: [{ id: 'legacy-edge', source_node: 'legacy', target_node: 'done' }],
        createdAt: 'old',
        executionResults: {},
      },
    })
  );
  recordCases(
    summary,
    'flowUtils',
    'build-node',
    [
      ['calculation', { x: 1, y: 2 }, {}],
      ['agent', { x: 2, y: 3 }, {}],
      ['tool_search', { x: 3, y: 4 }, { data: { toolLabel: 'Search Tool' } }],
      ['vault_secret', { x: 4, y: 5 }, { data: { vaultKey: 'db_password' } }],
      ['knowledgeHub_docs', { x: 5, y: 6 }, { data: { knowledgeHubName: 'Docs' } }],
      ['custom_node', { x: 6, y: 7 }, { id: 'custom-id', data: { label: 'Custom' } }],
    ],
    ([type, position, overrides]) => flowUtils.buildNode(type, position, overrides)
  );
  record(summary, 'flowUtils', 'convert-backend-flow', () =>
    flowUtils.convertBackendFlowToReactFlow({
      name: 'Backend Flow',
      description: 'flow',
      version: '3',
      nodes: [
        { id: 'a', type: 'chat_trigger', name: 'A', position: { x: 0, y: 0 }, ui: {} },
        {
          id: 'b',
          type: 'if_else',
          name: 'B',
          position: { x: 0, y: 0 },
          execution: { status: 'completed' },
        },
        { id: 'c', type: 'agent', name: 'C', position: { x: 0, y: 0 } },
        { id: 'd', type: 'notification', name: 'D', position: { x: 0, y: 0 } },
        { id: 'e', type: 'tool_custom', name: 'E', position: { x: 0, y: 0 } },
        { id: 'f', type: 'vault_key', name: 'F', position: { x: 0, y: 0 } },
        { id: 'g', type: 'knowledgeHub_docs', name: 'G', position: { x: 0, y: 0 } },
      ],
      connections: [
        { id: 'ab', source_node: 'a', target_node: 'b', source_port: 'out' },
        { id: 'bc', source: 'b', target: 'c', sourceHandle: 'true' },
        { id: 'bd', source: 'b', target: 'd', sourceHandle: 'false', label: 'No' },
        { id: 'bad', source: 'missing', target: 'd' },
      ],
    })
  );
  recordExpectedError(summary, 'flowUtils', 'convert-backend-flow-invalid', () =>
    flowUtils.convertBackendFlowToReactFlow({})
  );
  record(summary, 'flowUtils', 'create-default-flow', () => flowUtils.createDefaultFlow());
  recordCases(
    summary,
    'flowUtils',
    'validate-connection',
    [
      [{ source: '', target: 'a' }, nodes, []],
      [{ source: 'start', target: 'start' }, nodes, []],
      [{ source: 'done', target: 'start' }, nodes, []],
      [{ source: 'start', target: 'start' }, [nodes[0]], []],
      [
        { source: 'branch', target: 'done', sourceHandle: 'true' },
        nodes,
        [{ source: 'branch', target: 'approve', sourceHandle: 'true' }],
      ],
      [
        { source: 'start', target: 'branch' },
        nodes,
        [{ source: 'start', target: 'branch', sourceHandle: 'source', targetHandle: 'target' }],
      ],
      [{ source: 'start', target: 'branch' }, nodes, []],
    ],
    ([connection, caseNodes, caseEdges]) =>
      flowUtils.validateConnection(connection, caseNodes, caseEdges)
  );
  record(summary, 'flowUtils', 'analyze-dependencies', () =>
    flowUtils.analyzeDependencies(nodes, edges)
  );
  record(summary, 'flowUtils', 'analyze-dependencies-cycle', () =>
    flowUtils.analyzeDependencies(
      [makeNode('a', 0, 0), makeNode('b', 1, 1)],
      [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'a' },
        { source: 'missing', target: 'b' },
      ]
    )
  );
  recordCases(
    summary,
    'flowUtils',
    'evaluate-formula',
    ['1 + 2 * 3', '-2 ** 2', '(-2) ** 2', '10 % 3', '+5'],
    (expression) => flowUtils.evaluateFormulaExpression(expression)
  );
  recordCases(
    summary,
    'flowUtils',
    'evaluate-formula-errors',
    ['', '1 +', '(1 + 2', 'a + 1', '1 / 0'],
    (expression) =>
      recordExpectedError(summary, 'flowUtils', `formula-${String(expression)}`, () =>
        flowUtils.evaluateFormulaExpression(expression)
      )
  );
  const serialized = record(summary, 'flowUtils', 'serialize-flow', () =>
    flowUtils.serializeFlow(nodes, edges, {
      id: 'flow-json',
      name: 'Serializable',
      variables: { threshold: 3 },
    })
  );
  record(summary, 'flowUtils', 'load-flow-new', () => flowUtils.loadFlow(serialized));
  record(summary, 'flowUtils', 'load-flow-old', () =>
    flowUtils.loadFlow({
      id: 'legacy',
      nodes: [{ id: 'old', type: 'agent', data: { label: 'Old', showSourceHandle: false } }],
      edges: [{ id: 'edge', source: 'old', target: 'old-2' }],
    })
  );
  record(summary, 'flowUtils', 'load-flow-null', () => flowUtils.loadFlow(null));
  recordExpectedError(summary, 'flowUtils', 'load-flow-invalid', () => flowUtils.loadFlow('{'));
  recordCases(
    summary,
    'flowUtils',
    'node-data-from-selection',
    [
      ['agent', { id: 'a1', name: 'Agent One', agentAvatar: '/a.png' }],
      ['tool', { value: 'search', label: 'Search', description: 'Find things' }],
      ['vault', { key: 'secret', description: 'Secret value' }],
      ['knowledgeHub', { id: 'hub1', name: 'Hub', description: 'Docs' }],
      ['plain', null],
    ],
    ([type, item]) => flowUtils.buildNodeDataFromSelection(type, item)
  );
  recordCases(summary, 'flowUtils', 'hash-icon', ['', 'alpha', 'beta', 'alpha beta'], (value) =>
    flowUtils.getHashedIconIndex(value)
  );
  recordCases(summary, 'flowUtils', 'hash-accent', ['', 'alpha', 'beta', 'alpha beta'], (value) =>
    flowUtils.getHashedAccentIndex(value)
  );
  recordCases(
    summary,
    'flowUtils',
    'formula-number',
    [1, true, false, ' 42 ', 'nope', null],
    (value) => flowUtils.toFormulaNumber(value)
  );
  recordCases(
    summary,
    'flowUtils',
    'format-log-time',
    [null, 'not-a-date', '2026-06-19T01:02:03.004Z'],
    (value) => flowUtils.formatLogTime(value)
  );
  recordCases(
    summary,
    'flowUtils',
    'log-dot-class',
    ['node_failed', 'node_started', 'ok'],
    (value) => flowUtils.getLogDotClass(value)
  );
  recordCases(
    summary,
    'flowUtils',
    'duration-ms',
    [
      null,
      { durationMs: 250 },
      { duration_ms: '500' },
      { duration: 2_000_000_000 },
      { started_at: '2026-06-19T00:00:00.000Z', completed_at: '2026-06-19T00:00:02.500Z' },
      { startedAt: 'bad', completedAt: 'also-bad' },
    ],
    (value) => flowUtils.getExecutionDurationMs(value)
  );
  recordCases(
    summary,
    'flowUtils',
    'duration-label',
    [-1, 250, 1500, 59000, 119900, 3600000, 90000000],
    (value) => flowUtils.formatDurationLabel(value)
  );
  recordCases(
    summary,
    'flowUtils',
    'time-ago',
    [
      new Date(Date.now() - 30 * 1000).toISOString(),
      new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    ],
    (value) => flowUtils.getTimeAgo(value)
  );
}

function exerciseFlowNormalizers(summary) {
  const nodes = baseNodes();
  const edges = baseEdges();
  const messages = [
    {
      id: 'm1',
      execution_id: 'exec-1',
      flow_id: 'flow-1',
      node_id: 'start',
      node_name: 'Start',
      event_type: 'user_prompt',
      message: 'Run it',
      metadata: { role: 'user' },
      created_at: '2026-06-19T00:00:00.000Z',
    },
    {
      id: 'm2',
      executionId: 'exec-1',
      nodeId: 'branch',
      nodeName: 'Branch',
      nodeType: 'code_block',
      eventType: 'node_completed',
      message: '',
      nodeOutput: { output: { artifact_url: '/artifact.json', result: { ok: true } } },
      createdAt: '2026-06-19T00:00:01.000Z',
    },
    {
      id: 'm3',
      eventType: 'node_failed',
      nodeId: 'approve',
      message: 'Approval failed',
      priority: 'high',
      metadata: { node_type: 'human_approval' },
      createdAt: '2026-06-19T00:00:02.000Z',
    },
  ];

  recordCases(
    summary,
    'flowNormalizers',
    'unwrap-flow-payload',
    [null, 'raw', { data: { id: 1 } }, { id: 2 }],
    (payload) => flowNormalizers.unwrapFlowPayload(payload)
  );
  recordCases(
    summary,
    'flowNormalizers',
    'normalize-flows-list',
    [
      null,
      [{ id: 'a' }],
      { data: [{ id: 'b' }], metadata: { total: 1 } },
      { data: { items: [{ id: 'nested' }] } },
      { items: [{ id: 'items' }], metadata: 'bad' },
      { data: { data: { items: [{ id: 'deep' }] } } },
    ],
    (payload) => flowNormalizers.normalizeFlowsListResponse(payload)
  );
  recordCases(
    summary,
    'flowNormalizers',
    'normalize-version-options',
    [
      null,
      [null, 3, '2', { version_number: 4, created_at: '2026-06-19T12:34:00.000Z' }],
      {
        versions: [
          { id: 'v5', version: 5, label: 'Release 5', createdAt: 'bad' },
          { uuid: 'u4', versionNumber: 4 },
          { latest_version: 'latest' },
          { version: 5 },
          { version: '' },
        ],
      },
      { data: { items: [{ id: 1 }, { id: 2, timestamp: '2026-01-02T03:04:00.000Z' }] } },
    ],
    (payload) => flowNormalizers.normalizeFlowVersionOptions(payload)
  );
  recordCases(
    summary,
    'flowNormalizers',
    'normalize-execution-history',
    [
      null,
      ['raw-id', null],
      {
        executions: [
          { id: 'e1', status: 'completed', started_at: '2026-06-18T00:00:00.000Z', duration: '5' },
          { executionId: 'e2', state: 'running', createdAt: '2026-06-19T00:00:00.000Z' },
          { no_id: true },
        ],
      },
      { data: { items: [{ run_id: 'r1', completedAt: 'bad', label: 'Run' }] } },
    ],
    (payload) => flowNormalizers.normalizeFlowExecutionHistory(payload)
  );
  const conversation = record(summary, 'flowNormalizers', 'normalize-conversation', () =>
    flowNormalizers.normalizeExecutionConversationPayload({
      data: { execution_id: 'exec-1', messages: [null, ...messages], count: 99 },
    })
  );
  record(summary, 'flowNormalizers', 'normalize-conversation-array', () =>
    flowNormalizers.normalizeExecutionConversationPayload(messages)
  );
  recordCases(
    summary,
    'flowNormalizers',
    'normalize-status',
    ['', 'failed with error', 'cancelled', 'queued', 'running', 'success done', 'unknown'],
    (status) => flowNormalizers.normalizeFlowStatusFromExecution(status)
  );
  recordCases(
    summary,
    'flowNormalizers',
    'badge-status',
    [
      ['completed', false],
      ['failed', false],
      ['cancelled', false],
      ['running', true],
      ['', false],
    ],
    ([status, executing]) => flowNormalizers.resolveFlowBadgeStatus(status, executing)
  );
  recordCases(
    summary,
    'flowNormalizers',
    'edge-status',
    ['Executing', 'Completed', 'Failed', 'Idle', null],
    (status) => flowNormalizers.getFlowEdgeStatus(status)
  );
  record(summary, 'flowNormalizers', 'edge-status-map-empty', () =>
    flowNormalizers.buildFlowEdgeStatusMap({ edges: [], events: [] })
  );
  record(summary, 'flowNormalizers', 'edge-status-map-rich', () =>
    flowNormalizers.buildFlowEdgeStatusMap({
      edges,
      events: [
        { nodeId: 'branch', prevNodeId: 'start', eventType: 'node_started' },
        { nodeId: 'branch', prevNodeId: 'start', eventType: 'node_completed' },
        { nodeId: 'approve', eventType: 'input_required' },
        { nodeId: 'approve', eventType: 'node_error' },
        { nodeId: '', eventType: 'node_started' },
      ],
    })
  );
  record(summary, 'flowNormalizers', 'execution-detail-invalid', () =>
    flowNormalizers.normalizeExecutionDetailToFlowSnapshot(null, { nodes })
  );
  record(summary, 'flowNormalizers', 'execution-detail-rich', () =>
    flowNormalizers.normalizeExecutionDetailToFlowSnapshot(
      {
        execution_id: 'exec-1',
        status: 'running',
        current_node: 'approve',
        progress: { completed: 1, total: 4 },
        node_statuses: { start: 'success', branch: 'processing', approve: 'pending' },
        input_request: {
          prompt: 'Approve?',
          input_type: 'choice',
          custom_fields: [{ name: 'reason' }],
          default_value: 'yes',
          options: ['yes', 'no'],
        },
        executed_nodes: [
          {
            node_id: 'start',
            status: 'completed',
            completed_at: '2026-06-19T00:00:00.000Z',
            input: { node_type: 'chat_trigger' },
            output: { message: 'ok' },
          },
          {
            nodeId: 'branch',
            status: 'failed',
            startedAt: '2026-06-19T00:00:02.000Z',
            nodeType: 'if_else',
          },
          { input: { node_id: '' } },
        ],
      },
      { nodes }
    )
  );
  record(summary, 'flowNormalizers', 'execution-detail-camel', () =>
    flowNormalizers.normalizeExecutionDetailToFlowSnapshot(
      {
        id: 'exec-2',
        status: 'completed',
        currentNode: '',
        nodeStatuses: { done: 'done' },
        executedNodes: [{ nodeId: 'done', status: 'completed', completedAt: 'bad' }],
      },
      { nodes }
    )
  );
  recordCases(
    summary,
    'flowNormalizers',
    'infer-node-status',
    [
      ['node_failed', 'running'],
      ['node_started', 'running'],
      ['monitoring', 'running'],
      ['anything', 'failed'],
      ['anything', 'completed'],
    ],
    ([eventType, flowStatus]) =>
      flowNormalizers.inferNodeStatusFromConversationEvent(eventType, flowStatus)
  );
  record(summary, 'flowNormalizers', 'chat-messages', () =>
    flowNormalizers.buildChatMessagesFromExecutionConversation(conversation?.messages || messages)
  );
  record(summary, 'flowNormalizers', 'flow-events-from-conversation', () =>
    flowNormalizers.buildFlowEventsFromExecutionConversation(messages, {
      executionId: 'exec-1',
      flowStatus: 'failed',
    })
  );
  record(summary, 'flowNormalizers', 'backfill-empty', () =>
    flowNormalizers.backfillCompletedAncestorEvents({ events: [], edges, nodes })
  );
  record(summary, 'flowNormalizers', 'backfill-rich', () =>
    flowNormalizers.backfillCompletedAncestorEvents({
      events: [
        {
          eventType: 'node_completed',
          nodeId: 'done',
          nodeStatus: 'Completed',
          timestamp: '2026-06-19T00:00:10.000Z',
        },
        { eventType: 'node_failed', nodeId: 'approve', nodeStatus: 'Failed' },
      ],
      edges,
      nodes,
      executionId: 'exec-1',
      flowStatus: 'completed',
    })
  );
  record(summary, 'flowNormalizers', 'mark-all-empty', () =>
    flowNormalizers.markAllNodesCompletedForExecution({ events: [], nodes: [] })
  );
  record(summary, 'flowNormalizers', 'mark-all-rich', () =>
    flowNormalizers.markAllNodesCompletedForExecution({
      events: [{ timestamp: 'bad' }],
      nodes,
      executionId: 'exec-1',
      flowStatus: 'completed',
    })
  );
}

function toolEvent(id, payload, extras = {}) {
  return {
    id: `event-${id}`,
    event_type: 'agent.message',
    occurred_at: '2026-06-19T00:00:00.000Z',
    message: typeof payload === 'string' ? payload : JSON.stringify(payload),
    ...extras,
  };
}

function exercisePulseTimeline(summary) {
  const searchReplace =
    '<<<<<<< SEARCH\n:start_line:10\n-------\nkeep\nold\n=======\nkeep\nnew\n>>>>>>> REPLACE';
  const multiReplace = `${searchReplace}\n${searchReplace.replace('old', 'older')}`;
  const unified = pulseTimeline.searchReplaceToUnified(searchReplace);
  const events = [
    toolEvent(1, { tool: 'read_file', path: 'src/a.js' }),
    toolEvent(2, { tool: 'readFile', batchFiles: [{ path: 'src/b.js' }, { path: 'src/c.js' }] }),
    toolEvent(3, { tool: 'apply_diff', path: 'src/d.js', diff: unified }),
    toolEvent(4, { tool: 'new_file', path: 'src/new.js' }),
    toolEvent(5, { tool: 'execute_command', command: 'npm test' }),
    toolEvent(6, { tool: 'search_files', query: 'coverage' }),
    toolEvent(7, { tool: 'list_files', path: 'src' }),
    toolEvent(8, { tool: 'update_todo_list', todos: [{ content: 'done', status: 'completed' }] }),
    toolEvent(9, { toolName: 'browser_search', arguments: { query: 'docs' } }),
    toolEvent(10, { tool: 'attempt_completion', result: 'finished' }),
    toolEvent(11, { tool: 'switchMode', mode: 'code' }),
    toolEvent(12, { tool: 'unknown_tool' }),
    toolEvent(13, '{"message":"hello"}'),
    toolEvent(14, '{"question":"Approve?"}'),
    toolEvent(15, '{"result":"done"}'),
    toolEvent(16, '{"tokensIn":1}'),
    toolEvent(17, '{"count":10,'),
    toolEvent(18, '[1,2,3]'),
    toolEvent(19, 'abcdef1234567890'),
    toolEvent(20, '<no shell integration>'),
    toolEvent(21, 'SHARED FLOW MEMORY:\n\nActual directive'),
    { event_type: 'agent.taskTokenUsageUpdated' },
    { event_type: 'session.created', message: 'created' },
    { event_type: 'session.queued', title: 'Queued for a runner' },
    { event_type: 'runner.update', title: 'Queued native RCA evidence gathering' },
    { event_type: 'job.claimed' },
    { event_type: 'agent.taskStarted' },
    { event_type: 'task.completed', title: 'Opened PR' },
    {
      event_type: 'task.directive',
      title: 'Directive',
      message: 'SHARED FLOW MEMORY:\n\nWork here',
    },
    { event_type: 'runner.update', title: 'Runner went down', status: 'error', message: 'lost' },
    {
      event_type: 'session.files',
      title: 'Files',
      metadata: {
        files: ['src/a.js', { path: 'src/b.js', meta: 'read' }, { nope: true }],
        files_total: 5,
        files_tag: 'context',
        details: ['owner: ui', ''],
      },
    },
  ];

  record(summary, 'pulseTimeline', 'merge-empty-incoming', () =>
    pulseTimeline.mergeTimelineEvents(events, [])
  );
  record(summary, 'pulseTimeline', 'merge-empty-prev', () =>
    pulseTimeline.mergeTimelineEvents([], events)
  );
  record(summary, 'pulseTimeline', 'merge-dedupe', () =>
    pulseTimeline.mergeTimelineEvents(
      [{ id: 'same', occurred_at: '2026-06-19T00:00:02.000Z', event_type: 'a' }],
      [{ id: 'same', occurred_at: '2026-06-19T00:00:01.000Z', event_type: 'b' }, events[0]]
    )
  );
  recordCases(
    summary,
    'pulseTimeline',
    'time-label',
    [{}, { created_at: 'bad' }, { occurred_at: '2026-06-19T00:00:00.000Z' }],
    (event) => pulseTimeline.eventTimeLabel(event)
  );
  recordCases(
    summary,
    'pulseTimeline',
    'parse-tool-payload',
    [
      '',
      'plain',
      '{"tool":"read_file","path":"a.js"}',
      '{"tool":"execute_command",',
      '{"type":"use_mcp_tool","toolName":"serper",',
      '{"message":"not a tool"}',
    ],
    (message) => pulseTimeline.parseToolPayload(message)
  );
  record(summary, 'pulseTimeline', 'search-replace-unified', () =>
    pulseTimeline.searchReplaceToUnified(searchReplace)
  );
  record(summary, 'pulseTimeline', 'search-replace-multi', () =>
    pulseTimeline.searchReplaceToUnified(multiReplace)
  );
  record(summary, 'pulseTimeline', 'search-replace-plain', () =>
    pulseTimeline.searchReplaceToUnified('plain text')
  );
  record(summary, 'pulseTimeline', 'diff-stats', () =>
    pulseTimeline.diffStats('--- a\n+++ b\n-old\n+new\n+new2\n context')
  );
  recordCases(
    summary,
    'pulseTimeline',
    'strip-preamble',
    ['', 'plain', 'SHARED FLOW MEMORY:\n\nTask'],
    (text) => pulseTimeline.stripFlowPreamble(text)
  );
  events.forEach((event, index) => {
    record(summary, 'pulseTimeline', `summarize-${index}`, () =>
      pulseTimeline.summarizeEvent(event)
    );
  });
  record(summary, 'pulseTimeline', 'coalesce-steps', () =>
    pulseTimeline.coalesceSteps([
      { kind: 'read', files: ['a.js'], time: 't1' },
      { kind: 'read', files: ['a.js', 'b.js'], time: 't2' },
      { kind: 'search', detail: 'query one', time: 't3' },
      { kind: 'search', detail: 'query two', time: 't4' },
      { kind: 'edit', files: ['c.js'], edits: [{ path: 'c.js', diff: unified }], time: 't5' },
      { kind: 'command', command: 'npm test', time: 't6' },
      { kind: 'list', title: 'Listed src', time: 't7' },
      { kind: 'mcp', title: 'Used docs', detail: 'lookup', time: 't8' },
      { kind: 'thought', detail: 'thinking', time: 't9' },
      { kind: 'directive', detail: 'work here', time: 't10' },
      { kind: 'raw', raw: '{"x":1}', time: 't11' },
      { kind: 'plan', detail: 'v1', todos: [{ content: 'a', status: 'pending' }], time: 't12' },
      { kind: 'plan', detail: 'v2', todos: [], time: 't13' },
      { kind: 'milestone', title: 'Break', time: 't14' },
    ])
  );
  record(summary, 'pulseTimeline', 'build-pipeline', () => pulseTimeline.buildPipeline(events));
}

function exerciseInsuranceAdapters(summary) {
  recordCases(
    summary,
    'insuranceAdapters',
    'self-details',
    [
      null,
      {
        mobile: ' 123 ',
        user_data: {
          first_name: ' Ana ',
          last_name: ' Diaz ',
          date_of_birth: '1990-01-02',
          gender: 'F',
        },
      },
      { user_data: { first_name: '', date_of_birth: 'bad', gender: '' } },
      { user_data: { first_name: 'Future', date_of_birth: '2999-01-01' } },
    ],
    (payload) => insuranceAdapters.getSelfDetailsFromPrefill(payload)
  );
  recordCases(
    summary,
    'insuranceAdapters',
    'pick-submitted',
    [
      {
        enrollments: [
          { id: 'draft', status: 'draft' },
          { id: 'submitted', status: 'Submitted' },
        ],
      },
      { enrollments: [{ id: 'first', status: 'draft' }] },
      { enrollment: { id: 'single' } },
      { id: 'direct' },
      {},
      null,
    ],
    (payload) => insuranceAdapters.pickSubmittedEnrollment(payload)
  );
  record(summary, 'insuranceAdapters', 'build-submitted-view-nested', () =>
    insuranceAdapters.buildSubmittedViewFromMy({
      myPayload: {
        enrollments: [
          {
            id: 'ENR-1',
            status: 'submitted',
            submitted_at: '2026-06-01',
            total_premium: 12345,
            self_sum_insured_id: 'cov-1',
            enrollment_dependents: [
              {
                dependent: {
                  id: 'dep-1',
                  name: ' Kid ',
                  relation: 'child',
                  dob: '2015-05-05',
                  gender: 'M',
                },
              },
            ],
            policy_start_date: '2026-07-01',
            policy_end_date: '2027-06-30',
            policy: { name: 'Gold' },
          },
        ],
      },
      selectedCoverage: 'cov-2',
      familyMembers: [],
      submittedAt: '2026-06-02',
      selfDetails: { name: 'Ana Diaz', dob: 'Jan 02, 1990', gender: 'F' },
      policyData: {
        policy: { name: 'Policy Gold' },
        coverageOptions: [{ id: 'cov-2', amount: 500000 }],
      },
      prefillData: { sum_insured_options: [{ id: 'cov-1', amount: 750000 }] },
    })
  );
  record(summary, 'insuranceAdapters', 'build-submitted-view-fallbacks', () =>
    insuranceAdapters.buildSubmittedViewFromMy({
      myPayload: {
        enrollment: {
          id: '',
          dependents: [{ name: '', relationship: '', date_of_birth: 'bad', gender: '' }],
          coverage_amount: 0,
        },
      },
      selectedCoverage: 'cov-3',
      familyMembers: [{ name: 'Parent', relationship: 'parent', dob: '1960-01-01' }],
      submittedAt: 'bad',
      selfDetails: null,
      policyData: { policy: {}, coverageOptions: [{ id: 'cov-3', amount: 100000 }] },
      prefillData: null,
    })
  );
  record(summary, 'insuranceAdapters', 'build-submitted-view-direct', () =>
    insuranceAdapters.buildSubmittedViewFromMy({
      myPayload: {
        id: 'DIRECT-1',
        sum_insured_amount: 250000,
        total_premium: null,
        policy_end_date: null,
      },
      selectedCoverage: '',
      familyMembers: [{ id: 'fallback', name: 'Sibling', relation: 'sibling', dob: '2000-01-01' }],
      submittedAt: '2026-06-03',
      selfDetails: { name: '', dob: '', gender: '' },
      policyData: null,
      prefillData: {},
    })
  );
}

function exerciseNearbyPureHelpers(summary) {
  const nodes = baseNodes();
  recordCases(
    summary,
    'flowSerialization',
    'sanitize-node',
    [
      null,
      {
        id: 'n1',
        data: {
          label: 'Keep',
          icon: () => null,
          onDelete: () => null,
          nested: { ok: true },
        },
      },
    ],
    (node) => flowSerialization.sanitizeFlowNodeForRedux(node)
  );
  record(summary, 'flowSerialization', 'overview-steps', () =>
    flowSerialization.buildSerializableFlowOverviewSteps([
      ...nodes,
      { id: 'agent-name', data: { agentName: 'Agent Name' } },
      null,
    ])
  );
  const today = new Date();
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const old = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
  record(summary, 'flowMetrics', 'flow-overflow-empty', () =>
    flowMetrics.buildFlowOverflowMetrics([], 3)
  );
  record(summary, 'flowMetrics', 'flow-overflow-rich', () =>
    flowMetrics.buildFlowOverflowMetrics(
      [
        { started_at: today.toISOString(), status: 'completed', duration: 2_000_000_000 },
        { started_at: today.toISOString(), status: 'failed', duration: 5_000_000_000 },
        { started_at: yesterday.toISOString(), status: 'completed', duration: 4_000_000_000 },
        { started_at: old.toISOString(), status: 'completed', duration: 1_000_000_000 },
        { status: 'completed', duration: 1_000_000_000 },
      ],
      7
    )
  );
}

export function exerciseUtilsBranchSweepCoverage() {
  const summary = createSummary();

  exerciseCronUtils(summary);
  exerciseFlowUtils(summary);
  exerciseFlowNormalizers(summary);
  exercisePulseTimeline(summary);
  exerciseInsuranceAdapters(summary);
  exerciseNearbyPureHelpers(summary);

  return summary;
}
