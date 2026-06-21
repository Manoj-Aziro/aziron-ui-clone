import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Code2,
  Database,
  FileDiff,
  Filter,
  GitBranch,
  GitFork,
  GitMerge,
  History,
  Layers,
  LineChart,
  Network,
  PackageCheck,
  Play,
  Scale,
  Search,
  ShieldCheck,
  Sigma,
  Target,
  TestTube2,
  Workflow,
  Wrench,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const CHAIN = [
  ['Impact Analyst', 'changed files -> symbols', 'claude-haiku-4-5', 'done'],
  ['Risk Oracle', 'P(fail) per candidate', 'gpt-5.4', 'done'],
  ['Selector / Runner', 'cut-line + cache + scope', 'gpt-5-mini', 'done'],
  ['Flake Judge', 'rerun + classify', 'claude-sonnet-4-6', 'done'],
  ['Auditor', 'coverage + report signature', 'gpt-5.4', 'done'],
];

const PAGE_META = {
  signalchain: {
    title: 'SignalChain',
    subtitle: '#165 - PR 532 - Impact -> Risk -> Selector -> Flake -> Auditor - 1 loopback fired',
    icon: GitFork,
  },
  selection: {
    title: 'Selection',
    subtitle: '#165 - PR 532 - aziron-ui - 7 files changed - 2 of 325 unit files selected',
    icon: Filter,
  },
  'change-graph': {
    title: 'Change graph',
    subtitle: 'PR -> changed symbols -> dependent modules -> candidate suites',
    icon: Network,
  },
  coverage: {
    title: 'Coverage',
    subtitle: 'Retained coverage, changed-line coverage, mutation lift, and Sonar attestation',
    icon: Target,
  },
  flake: {
    title: 'Flake docket',
    subtitle: 'Per-repo flaky test state, quarantine decisions, and fix PR queue',
    icon: Scale,
  },
  'risk-model': {
    title: 'Risk model',
    subtitle: 'Per-repo P(fail) features, calibration, drift, and retrain history',
    icon: BrainCircuit,
  },
  'code-intelligence': {
    title: 'Code intelligence',
    subtitle: 'Symbol graph, multi-repo dependencies, changed symbols, and impacted tests',
    icon: Database,
  },
  'shadow-replay': {
    title: 'Shadow replay',
    subtitle: '100 merge replay: Pulse selected set vs full-suite outcome',
    icon: History,
  },
};

function pageKeyFromPath(pathname) {
  if (pathname.includes('/flow')) return 'signalchain';
  if (pathname.includes('/signalchain')) return 'signalchain';
  if (pathname.includes('/selection')) return 'selection';
  if (pathname.includes('/change-graph')) return 'change-graph';
  if (pathname.includes('/coverage')) return 'coverage';
  if (pathname.includes('/flake')) return 'flake';
  if (pathname.includes('/risk-model')) return 'risk-model';
  if (pathname.includes('/code-intel')) return 'code-intelligence';
  if (pathname.includes('/code-intelligence')) return 'code-intelligence';
  if (pathname.includes('/shadow-replay')) return 'shadow-replay';
  return 'signalchain';
}

function DisabledButton({ children, title = 'Pending backend integration' }) {
  return (
    <Button variant="outline" disabled title={title} className="cursor-not-allowed opacity-45">
      {children}
    </Button>
  );
}

function Kpi({ icon: Icon, label, value, detail, tone }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        {label}
      </div>
      <div className={cn('mt-2 text-2xl font-bold tracking-tight', tone)}>{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

function Panel({ icon: Icon, title, children, action, className }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border bg-card shadow-sm', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          {Icon ? <Icon className="h-4 w-4 text-muted-foreground" /> : null}
          <h2 className="text-base font-semibold">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function ProgressBar({ value, tone = 'bg-primary' }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-muted">
      <span className={cn('block h-full rounded-full', tone)} style={{ width: `${value}%` }} />
    </span>
  );
}

function SignalChainPage() {
  const [expanded, setExpanded] = useState('Risk Oracle');
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          [Workflow, 'Tiers', '5 / 5', 'Impact through Auditor'],
          [GitFork, 'Loopbacks', '1', 'Flake -> Selector fired'],
          [Activity, 'Runtime', '4m 35s', '41 selected of 880'],
          [BarChart3, 'Token spend', '~206K', '$0.21 estimated'],
          [ShieldCheck, 'Attested', 'yes', 'signed report slot ready'],
        ].map(([Icon, label, value, detail]) => (
          <Kpi key={label} icon={Icon} label={label} value={value} detail={detail} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel icon={Workflow} title="Flow timeline">
          <div className="divide-y">
            {CHAIN.map(([stage, role, model]) => {
              const open = expanded === stage;
              return (
                <div key={stage} className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? '' : stage)}
                    className="flex w-full items-center gap-3 text-left"
                  >
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{stage}</span>
                      <span className="block text-xs text-muted-foreground">{role}</span>
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">{model}</span>
                  </button>
                  {open ? (
                    <div className="mt-3 rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                      {stage === 'Risk Oracle'
                        ? 'Ranked import-edge candidates by predicted failure probability. InterviewSettings.test.jsx crossed the balanced cut-line at P(fail)=0.88.'
                        : 'Stage evidence is represented here as a read-only v2.6 model until live stage-event persistence is exposed for list views.'}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel icon={BarChart3} title="Tokens & cost">
          <div className="space-y-3 p-4">
            {[
              ['Impact', 31, '$0.03'],
              ['Risk', 42, '$0.08'],
              ['Selector', 18, '$0.02'],
              ['Flake', 27, '$0.04'],
              ['Auditor', 12, '$0.04'],
            ].map(([label, value, cost]) => (
              <div key={label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span>{label}</span>
                  <span className="font-mono text-muted-foreground">{cost}</span>
                </div>
                <ProgressBar value={value} />
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function SelectionPage() {
  const [budget, setBudget] = useState('balanced');
  const budgetData = {
    aggressive: ['6', 0.02],
    balanced: ['2', 0.08],
    safe: ['11', 0.15],
  };
  const selected = budgetData[budget][0];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Filter} label="Selected" value={`${selected} / 325`} detail="unit files" />
        <Kpi icon={FileDiff} label="Changed files" value="7" detail="2 with test reach" />
        <Kpi icon={Target} label="File-TIA baseline" value="91" detail="would run ~28%" />
        <Kpi icon={ShieldCheck} label="Coverage gate" value="satisfied" detail="+/-0.0%" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <Panel icon={FileDiff} title="Changed files">
          <div className="divide-y">
            {[
              ['src/pages/interview/InterviewSettings.jsx', 'hits 2 suites'],
              ['src/utils/detailHelpers.jsx', 'import edge'],
              ['src/components/agent/ChatPanel.jsx', 'cached'],
              ['nginx/default.conf', 'config-only'],
            ].map(([file, detail]) => (
              <div key={file} className="px-4 py-3">
                <div className="truncate font-mono text-sm">{file}</div>
                <div className="text-xs text-muted-foreground">{detail}</div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          icon={TestTube2}
          title="Selected tests"
          action={
            <div className="inline-flex rounded-md border p-0.5 text-xs">
              {['aggressive', 'balanced', 'safe'].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setBudget(item)}
                  className={cn(
                    'rounded px-2.5 py-1 font-semibold capitalize',
                    budget === item ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Suite</th>
                  <th className="px-4 py-2">Reason</th>
                  <th className="px-4 py-2 text-right">P(fail)</th>
                  <th className="px-4 py-2">State</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['InterviewSettings.test.jsx', 'import edge detailHelpers.jsx', '0.88', 'run'],
                  ['mergeStreamText.test.js', 'changed stream boundary', '0.61', 'run'],
                  ['AgentChatPanel.test.jsx', 'below cut-line in balanced mode', '0.04', 'cache'],
                ].map(([suite, reason, pFail, state]) => (
                  <tr key={suite} className="border-b last:border-0">
                    <td className="px-4 py-3 font-semibold">{suite}</td>
                    <td className="px-4 py-3 text-muted-foreground">{reason}</td>
                    <td className="px-4 py-3 text-right font-mono">{pFail}</td>
                    <td className="px-4 py-3">
                      <Badge variant={state === 'run' ? 'default' : 'secondary'}>{state}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t px-4 py-3 text-xs text-muted-foreground">
            Current cut-line: P(fail) &gt;= {budgetData[budget][1].toFixed(2)}. Skipped tests remain
            cached until artifact-backed selection history is connected.
          </div>
        </Panel>
      </div>
    </div>
  );
}

function ChangeGraphPage() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={GitBranch} label="Changed files" value="7" detail="base main -> head a3f91c2" />
        <Kpi icon={Sigma} label="Changed symbols" value="14" detail="5 exported" />
        <Kpi icon={Network} label="Cross-repo edges" value="3" detail="server -> ui contracts" />
        <Kpi icon={TestTube2} label="Candidate suites" value="41" detail="before risk cut-line" />
      </div>
      <Panel icon={Network} title="PR -> symbols -> tests">
        <div className="grid gap-px bg-border md:grid-cols-4">
          {[
            ['PR #532', 'insurance enrollment payload'],
            ['Changed symbols', 'buildEnrollmentPayload(), normalizePlan()'],
            ['Dependent modules', 'InterviewSettings, BillingProration, service token path'],
            ['Candidate suites', 'InterviewSettings, BillingProrationE2E, appconnect token tests'],
          ].map(([title, detail]) => (
            <div key={title} className="bg-card p-4">
              <div className="text-sm font-semibold">{title}</div>
              <div className="mt-2 text-xs leading-relaxed text-muted-foreground">{detail}</div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel icon={GitMerge} title="Dependency edges">
        <div className="divide-y">
          {[
            ['aziron-ui -> Aziron server', 'OpenAPI contract edge', 'high'],
            ['aziron-pulse -> aziron-ui', 'Pulse route import edge', 'medium'],
            ['aziron-mcp -> Aziron server', 'shared auth token shape', 'medium'],
          ].map(([edge, detail, risk]) => (
            <div key={edge} className="flex items-center gap-3 px-4 py-3">
              <Network className="h-4 w-4 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{edge}</div>
                <div className="text-xs text-muted-foreground">{detail}</div>
              </div>
              <Badge variant={risk === 'high' ? 'destructive' : 'secondary'}>{risk}</Badge>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function CoveragePage() {
  const grid = Array.from({ length: 90 }, (_, index) => {
    if (index % 17 === 0 || index % 23 === 0) return 'bg-red-500';
    if (index % 13 === 0) return 'bg-slate-300';
    return 'bg-emerald-600';
  });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Target}
          label="Diff coverage"
          value="94%"
          detail="changed lines"
          tone="text-emerald-600"
        />
        <Kpi icon={ShieldCheck} label="Retained" value="+/-0.0%" detail="vs full run" />
        <Kpi icon={TestTube2} label="Mutation score" value="81%" detail="62 -> 81 lift" />
        <Kpi icon={Wrench} label="Gap PRs" value="86" detail="merged in 30d" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel icon={BarChart3} title="Unit coverage lift by area">
          <div className="space-y-4 p-4">
            {[
              ['internal/appconnect', 89, '64 -> 89%'],
              ['internal/llmcost', 92, '40 -> 92%'],
              ['internal/agent', 83, '71 -> 83%'],
              ['aziron-ui utils', 74, '58 -> 74%'],
            ].map(([area, value, detail]) => (
              <div key={area} className="grid gap-2 sm:grid-cols-[11rem_1fr_5rem] sm:items-center">
                <div>
                  <div className="font-mono text-sm font-semibold">{area}</div>
                  <div className="text-xs text-muted-foreground">{detail}</div>
                </div>
                <ProgressBar value={value} tone="bg-emerald-600" />
                <div className="text-right font-mono text-sm font-semibold text-emerald-600">
                  {value}%
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel icon={LineChart} title="Changed-line coverage - 30 merge windows">
          <div className="flex h-56 items-end gap-1 p-4">
            {Array.from({ length: 30 }, (_, index) => {
              const h = 42 + index * 1.5 + (index % 5) * 4;
              return (
                <span
                  key={index}
                  className={cn(
                    'flex-1 rounded-t',
                    index < 9 ? 'bg-red-400' : index < 18 ? 'bg-amber-600' : 'bg-emerald-600'
                  )}
                  style={{ height: `${h}%` }}
                />
              );
            })}
          </div>
        </Panel>
      </div>
      <Panel icon={TestTube2} title="Mutation testing - do the unit tests catch bugs?">
        <div className="grid gap-4 p-4 lg:grid-cols-[8rem_minmax(0,1fr)]">
          <div className="grid place-items-center rounded-xl border bg-muted/20 text-3xl font-bold">
            81%
          </div>
          <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}>
            {grid.map((color, index) => (
              <span key={index} className={cn('h-6 rounded-sm', color)} />
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}

function FlakePage() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Scale} label="Quarantined" value="5" detail="2 fix PRs open" />
        <Kpi
          icon={AlertTriangle}
          label="Standing red"
          value="23"
          detail="invisible to gate"
          tone="text-amber-600"
        />
        <Kpi
          icon={CheckCircle2}
          label="Clean days"
          value="142"
          detail="0 escaped defects"
          tone="text-emerald-600"
        />
        <Kpi icon={Wrench} label="Auto-fix ready" value="2" detail="warm-pool candidates" />
      </div>
      <Panel
        icon={Scale}
        title="Flake docket - aziron-ui"
        action={
          <DisabledButton title="Quarantine writes need Flake Judge persistence.">
            Toggle quarantine
          </DisabledButton>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2">Test</th>
                <th className="px-4 py-2">Signal</th>
                <th className="px-4 py-2 text-right">Flake score</th>
                <th className="px-4 py-2">State</th>
                <th className="px-4 py-2">Fix</th>
              </tr>
            </thead>
            <tbody>
              {[
                [
                  'BillingProrationE2E',
                  'passes retry-2, order-dependent',
                  '0.97',
                  'quarantined',
                  'ai/flake-be-2210',
                ],
                [
                  'mergeStreamText timeout',
                  'timer drift in jsdom',
                  '0.82',
                  'fixing',
                  'ai/flake-mergestream-timer',
                ],
                [
                  'insuranceGmiService',
                  'standing red after endpoint removal',
                  '0.12',
                  'standing red',
                  'ai/flake-gmi-service',
                ],
              ].map(([test, signal, score, state, fix]) => (
                <tr key={test} className="border-b last:border-0">
                  <td className="px-4 py-3 font-semibold">{test}</td>
                  <td className="px-4 py-3 text-muted-foreground">{signal}</td>
                  <td className="px-4 py-3 text-right font-mono">{score}</td>
                  <td className="px-4 py-3">
                    <Badge variant="secondary">{state}</Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-primary">{fix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function RiskModelPage() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {[
          [BrainCircuit, 'AUC', '0.94', '30d shadow'],
          [Target, 'Recall', '99.9%', '0 escapes'],
          [Sigma, 'Features', '18', '5 global'],
          [Activity, 'Drift', 'stable', 'PSI < 0.1'],
          [Database, 'Labels', '1,842', 'shadow replay'],
          [History, 'Retrain', '14d', 'cadence'],
        ].map(([Icon, label, value, detail]) => (
          <Kpi key={label} icon={Icon} label={label} value={value} detail={detail} />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel icon={Sigma} title="Feature contribution">
          <div className="space-y-3 p-4">
            {[
              ['Changed exported symbol', 92],
              ['Cross-repo contract edge', 79],
              ['Historical failure cluster', 64],
              ['Coverage gap density', 48],
              ['Owner churn', 21],
            ].map(([feature, value]) => (
              <div
                key={feature}
                className="grid gap-2 sm:grid-cols-[14rem_1fr_3rem] sm:items-center"
              >
                <div className="text-sm font-semibold">{feature}</div>
                <ProgressBar value={value} />
                <div className="text-right font-mono text-xs">{value}</div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel icon={LineChart} title="Calibration">
          <div className="space-y-3 p-4">
            {[
              ['0.0-0.1', 7, 8],
              ['0.1-0.3', 21, 18],
              ['0.3-0.6', 49, 52],
              ['0.6-1.0', 83, 81],
            ].map(([bucket, predicted, actual]) => (
              <div key={bucket} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span>{bucket}</span>
                  <span className="font-mono">
                    {predicted}% predicted / {actual}% actual
                  </span>
                </div>
                <ProgressBar value={actual} tone="bg-emerald-600" />
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function CodeIntelPage() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Database} label="Indexed repos" value="5 / 16" detail="11 queued" />
        <Kpi icon={Code2} label="Symbols" value="18,420" detail="TS + Go" />
        <Kpi icon={Network} label="Dependency edges" value="1,204" detail="cross-repo + imports" />
        <Kpi icon={PackageCheck} label="Snapshots" value="1 / SHA" detail="cached + reused" />
      </div>
      <Panel
        icon={Search}
        title="Symbol impact lookup"
        action={
          <DisabledButton title="Interactive symbol search needs code-intelligence API pagination.">
            Search symbols
          </DisabledButton>
        }
      >
        <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_16rem]">
          <Input
            disabled
            className="cursor-not-allowed opacity-50"
            placeholder="Search symbols..."
          />
          <Badge variant="secondary" className="justify-center">
            read-only model view
          </Badge>
        </div>
      </Panel>
      <Panel icon={Layers} title="Repo dependency map">
        <div className="divide-y">
          {[
            ['aziron-ui', 'TS - Vite', '3,014 tests', 'enforcing candidate'],
            ['Aziron server', 'Go', '~311 packages', 'enforcing'],
            ['aziron-pulse', 'Go', '430 tests', 'advisory'],
            ['aziron-mcp', 'Go', '312 tests', 'shadow'],
            ['aziron-canvas', 'Go', 'warming', 'indexing'],
          ].map(([repo, lang, suite, mode]) => (
            <div key={repo} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-4">
              <div className="font-mono font-semibold">{repo}</div>
              <div className="text-muted-foreground">{lang}</div>
              <div className="text-muted-foreground">{suite}</div>
              <Badge variant="secondary" className="w-fit">
                {mode}
              </Badge>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function ShadowReplayPage() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={History} label="Replay window" value="100" detail="merge builds" />
        <Kpi
          icon={Target}
          label="Recall"
          value="99.9%"
          detail="faulty changes caught"
          tone="text-emerald-600"
        />
        <Kpi icon={AlertTriangle} label="Escapes" value="0" detail="142 days clean" />
        <Kpi icon={Filter} label="Median select" value="2 / 325" detail="~0.6% suite" />
      </div>
      <Panel icon={GitMerge} title="Selection replay">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2">Build</th>
                <th className="px-4 py-2">PR</th>
                <th className="px-4 py-2">Pulse selected</th>
                <th className="px-4 py-2">Full suite outcome</th>
                <th className="px-4 py-2">Verdict</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['#158', 'PR 586', '236 / 325', 'failed same suite', 'caught'],
                ['#173', 'PR 617', '0 / 325', 'green', 'safe skip'],
                ['#184', 'PR 614', '9 / 325', 'green', 'trusted green'],
                ['#190', 'PR 532', '2 / 325', 'failed selected', 'caught'],
              ].map(([build, pr, selected, outcome, verdict]) => (
                <tr key={build} className="border-b last:border-0">
                  <td className="px-4 py-3 font-mono font-semibold">{build}</td>
                  <td className="px-4 py-3">{pr}</td>
                  <td className="px-4 py-3 font-mono">{selected}</td>
                  <td className="px-4 py-3 text-muted-foreground">{outcome}</td>
                  <td className="px-4 py-3">
                    <Badge variant="secondary">{verdict}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export default function PulseTestControlPage() {
  const location = useLocation();
  const key = pageKeyFromPath(location.pathname);
  const meta = PAGE_META[key];
  const Icon = meta.icon;

  const content = useMemo(() => {
    switch (key) {
      case 'selection':
        return <SelectionPage />;
      case 'change-graph':
        return <ChangeGraphPage />;
      case 'coverage':
        return <CoveragePage />;
      case 'flake':
        return <FlakePage />;
      case 'risk-model':
        return <RiskModelPage />;
      case 'code-intelligence':
        return <CodeIntelPage />;
      case 'shadow-replay':
        return <ShadowReplayPage />;
      default:
        return <SignalChainPage />;
    }
  }, [key]);

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 text-sm text-muted-foreground">
            Aziron / <span className="text-primary">Pulse</span> / Test Control
          </div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Icon className="h-5 w-5 text-muted-foreground" />
            {meta.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{meta.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild>
            <Link to="/pulse/runs/new">
              <Play className="h-4 w-4" />
              Start run
            </Link>
          </Button>
          <DisabledButton title="Export/replay actions need artifact-backed test-run evidence.">
            Export
          </DisabledButton>
        </div>
      </div>
      <div className="rounded-lg border border-dashed bg-card px-3 py-2 text-xs text-muted-foreground">
        This page is implemented as the v2.6 Test Control UI model. Controls that mutate runtime,
        quarantine, rollout, export, or replay state remain disabled until live run artifacts and
        governance persistence are wired.
      </div>
      {content}
    </div>
  );
}
