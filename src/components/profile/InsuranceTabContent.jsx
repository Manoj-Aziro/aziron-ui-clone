import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Eye,
  Info,
  Lock,
  MessageCircle,
  SendHorizontal,
} from 'lucide-react';

import { Card, CardContent } from '@/components/ui/card';
import { TabsContent } from '@/components/ui/tabs';
import {
  GLASS_BG,
  GLASS_BORDER,
  INSURANCE_HERO_GRADIENT,
  INSURANCE_STAT_CARDS,
  INSURANCE_TAGS,
  POLICY_ASSISTANT_PROMPTS,
} from '@/constants/profile.constants';
import InsuranceEnrollment from './InsuranceEnrollment';

function InsuranceAssistantView() {
  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div
            className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5"
            style={{
              borderColor: GLASS_BORDER,
              background: GLASS_BG,
            }}
          >
            <span className="flex size-4 items-center justify-center rounded-full bg-primary/80">
              <MessageCircle className="size-2.5 text-white" />
            </span>
            <span className="text-xs font-semibold text-white">Policy Assistant</span>
          </div>
          <span className="text-xs text-white/65">Powered by Aziron AI</span>
        </div>

        <div className="rounded-2xl bg-primary/25 p-3">
          <p className="text-sm leading-6 text-white">
            Hi there! I&apos;m your Policy Assistant. Ask me anything about your HealthFirst Plus
            coverage, premiums, dependents, or the enrollment process.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {POLICY_ASSISTANT_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="w-fit rounded-full border px-3 py-1.5 text-left text-xs text-white transition-colors hover:bg-white/20"
              style={{
                borderColor: GLASS_BORDER,
                background: 'rgba(255,255,255,0.12)',
              }}
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <div
        className="inline-flex w-full items-center gap-2 rounded-2xl border px-3 py-2"
        style={{
          borderColor: GLASS_BORDER,
          background: GLASS_BG,
        }}
      >
        <input
          type="text"
          readOnly
          value="Ask about your policy..."
          className="w-full bg-transparent text-sm text-white/80 outline-none placeholder:text-white/70"
        />
        <span className="flex size-6 items-center justify-center rounded-full bg-white/10">
          <SendHorizontal className="size-3 text-white/80" />
        </span>
      </div>
    </>
  );
}

function InsuranceOverviewView({ onShowPolicyAssistant }) {
  return (
    <>
      <div className="flex flex-col gap-6">
        <div
          className="inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5"
          style={{
            borderColor: GLASS_BORDER,
            background: GLASS_BG,
          }}
        >
          <span className="size-1.5 rounded-full bg-emerald-400" />
          <span className="text-xs text-white">Enrollment open</span>
        </div>

        <div>
          <h2 className="text-xl font-medium leading-snug text-white sm:text-2xl sm:leading-9">
            HealthFirst Plus
            <br />
            Group Mediclaim Policy
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/85 sm:mt-4 sm:text-base sm:leading-6">
            Comprehensive healthcare coverage designed for you and your family with cashless access
            at 10,000+ hospitals.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {INSURANCE_TAGS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs text-white"
                style={{
                  borderColor: GLASS_BORDER,
                  background: GLASS_BG,
                }}
              >
                <Icon className="size-3" />
                {item.label}
              </div>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onShowPolicyAssistant}
        className="inline-flex h-auto w-full items-center justify-start gap-2.5 rounded-2xl border px-4 py-3 text-left text-white transition-colors hover:bg-white/20"
        style={{
          borderColor: GLASS_BORDER,
          background: GLASS_BG,
        }}
      >
        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/20">
          <MessageCircle className="size-3.5 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-white">Have questions?</p>
          <p className="mt-0.5 text-[11px] text-white/70">
            Ask about coverage, premiums or dependents
          </p>
        </div>
        <ChevronRight className="size-4 shrink-0 text-white/60" />
      </button>
    </>
  );
}

function InsuranceHeroCard({ showPolicyAssistant, setShowPolicyAssistant }) {
  return (
    <div
      className="relative flex flex-col overflow-hidden rounded-2xl border p-5 shadow-lg lg:w-1/3"
      style={{
        background: INSURANCE_HERO_GRADIENT,
        borderColor: GLASS_BORDER,
      }}
    >
      <div className="absolute right-[-80px] top-[-80px] size-72 rounded-full bg-white/30 blur-3xl" />
      <div className="absolute bottom-0 left-[-40px] size-64 rounded-full bg-accent/35 blur-3xl" />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-4">
        {showPolicyAssistant ? (
          <InsuranceAssistantView />
        ) : (
          <InsuranceOverviewView onShowPolicyAssistant={() => setShowPolicyAssistant(true)} />
        )}
      </div>
    </div>
  );
}

function DeadlineInfo({ showDeadlineInfo }) {
  if (!showDeadlineInfo) {
    return null;
  }

  return (
    <div className="mt-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 dark:border-primary/35 dark:bg-primary/10">
      <div className="flex gap-3">
        <div className="mt-1 flex-shrink-0">
          <Info className="size-5 text-muted-foreground" />
        </div>
        <div className="flex-1">
          <h4 className="font-semibold text-foreground">
            If you miss the deadline - employee-only plan applies automatically
          </h4>
          <p className="mt-2 text-sm text-muted-foreground">
            After Jun 15, 2026 (May 1 - May 15), if you have{' '}
            <strong className="font-semibold">not completed</strong> enrollment, the system will
            automatically assign the <strong className="font-semibold">employee-only</strong>{' '}
            corporate insurance option. You will be{' '}
            <strong className="font-semibold">notified by email</strong> when this runs.
          </p>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <span className="font-semibold">-</span>
              <span>
                Dependents are <strong className="font-semibold">not covered</strong> under this
                automatic default.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-semibold">-</span>
              <span>
                Coverage is <strong className="font-semibold">employee-only</strong> (no spouse,
                parents, or children on the policy).
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-semibold">-</span>
              <span>
                Premium is <strong className="font-semibold">calculated automatically</strong> from
                your employer&apos;s corporate insurance configuration - not from any in-progress
                draft with dependents.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-semibold">-</span>
              <span>
                Your <strong className="font-semibold">enrollment / HR status</strong> is updated
                after the enrollment window expires.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function InsuranceStatCards() {
  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {INSURANCE_STAT_CARDS.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.title} className="rounded-xl border border-border/80 bg-card shadow-sm">
            <CardContent className="flex flex-col p-4">
              <div
                className="mb-4 flex size-9 items-center justify-center rounded-xl"
                style={card.iconStyle}
              >
                <Icon className="size-4 text-white" />
              </div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {card.title}
              </p>
              <p className="text-sm leading-5 text-foreground">{card.value}</p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function InsuranceComplianceFooter() {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5 sm:gap-5">
      <div className="flex items-center gap-1.5">
        <Lock className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">Information is securely encrypted</span>
      </div>
      <div className="flex items-center gap-1.5">
        <CircleCheck className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">HR &amp; Insurance compliant</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Info className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">Used only for enrollment purposes</span>
      </div>
    </div>
  );
}

function InsuranceDetailsCard({
  displayName,
  showDeadlineInfo,
  setShowDeadlineInfo,
  setPolicyOpen,
  onContinueEnrollment,
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card/95 shadow-lg backdrop-blur-md dark:bg-card lg:w-2/3">
      <div className="flex flex-col px-4 pb-4 pt-4 sm:px-5 sm:pb-5 sm:pt-5 md:px-5 md:py-5 lg:px-6 lg:py-5">
        <div className="mb-4 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[1.2px] text-primary">
            <span className="inline-block size-1.5 rounded-full bg-emerald-500" />
            Open Enrollment - Closes May 15
          </span>
          <div className="h-px flex-1 bg-gradient-to-r from-primary/30 to-transparent" />
        </div>

        <h3 className="mb-3 text-lg font-medium text-foreground sm:text-xl">
          Welcome, {displayName}
        </h3>

        <div
          className="mb-4 flex flex-col gap-2 rounded-2xl border border-border bg-muted/50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
          role="region"
          aria-label="Enrollment deadline"
        >
          <div className="flex min-w-0 items-start gap-2">
            <Calendar className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <div>
              <p className="text-xs font-medium text-foreground">
                Enrollment closes <strong className="font-semibold">Jun 15, 2026</strong>
                <span className="font-normal text-muted-foreground"> - Batch 1</span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Window: May 1 - May 15 (end of day, your local time)
              </p>
            </div>
          </div>
          <span className="self-start rounded-full border border-border bg-card px-2.5 py-1 text-xs font-bold tabular-nums text-foreground sm:self-center">
            26 days left
          </span>
        </div>

        <p className="mb-3 text-sm leading-relaxed text-muted-foreground sm:text-base sm:leading-6">
          Aziro has partnered with{' '}
          <strong className="font-bold text-foreground">HealthFirst Plus</strong> to provide
          comprehensive corporate health insurance coverage for you and your eligible dependents.
          Review the policy and complete enrollment in about 5 minutes.
        </p>

        <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
          To add <strong className="font-semibold text-foreground">family members</strong> (spouse,
          parents, children) to your policy, submit before the window closes. If you miss the
          deadline, the company automatically assigns you{' '}
          <strong className="font-semibold text-foreground">individual-only coverage</strong> at no
          extra cost.
        </p>

        <div className="mb-4">
          <button
            type="button"
            onClick={() => setShowDeadlineInfo(!showDeadlineInfo)}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-muted/70 px-4 py-3 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <span>What if I miss the deadline?</span>
            <ChevronDown
              className={`size-4 shrink-0 text-muted-foreground transition-transform ${
                showDeadlineInfo ? 'rotate-180' : ''
              }`}
            />
          </button>
          <DeadlineInfo showDeadlineInfo={showDeadlineInfo} />
        </div>

        <InsuranceStatCards />

        <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-[280px_minmax(220px,1fr)] md:items-center">
          <button
            type="button"
            onClick={onContinueEnrollment}
            className="inline-flex h-[50px] w-full items-center justify-center gap-1.5 rounded-2xl bg-primary px-6 py-2 text-base font-medium text-primary-foreground shadow-md transition-colors hover:bg-primary/90"
          >
            Continue Enrollment
            <ArrowRight className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => setPolicyOpen(true)}
            aria-label="Open policy details panel"
            className="inline-flex h-[50px] w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-background px-6 py-2 text-base font-medium text-foreground transition-colors hover:bg-muted"
          >
            View Policy Details
            <Eye className="size-3.5" />
          </button>
        </div>

        <InsuranceComplianceFooter />
      </div>
    </div>
  );
}

export default function InsuranceTabContent({
  displayName,
  showPolicyAssistant,
  setShowPolicyAssistant,
  showDeadlineInfo,
  setShowDeadlineInfo,
  setPolicyOpen,
  onContinueEnrollment,
  showInsuranceEnrollment,
}) {
  if (showInsuranceEnrollment) {
    return (
      <TabsContent
        value="insurance"
        className="m-0 bg-slate-100 p-2 dark:bg-slate-900/60 md:p-3 lg:p-4"
      >
        <InsuranceEnrollment />
      </TabsContent>
    );
  }

  return (
    <TabsContent
      value="insurance"
      className="m-0 bg-slate-100 p-2 dark:bg-slate-900/60 md:p-3 lg:p-4"
    >
      <div className="relative z-10 flex w-full flex-col gap-4 rounded-2xl px-3 py-3 lg:flex-row lg:gap-4 lg:px-4 lg:py-4">
        <InsuranceHeroCard
          showPolicyAssistant={showPolicyAssistant}
          setShowPolicyAssistant={setShowPolicyAssistant}
        />
        <InsuranceDetailsCard
          displayName={displayName}
          showDeadlineInfo={showDeadlineInfo}
          setShowDeadlineInfo={setShowDeadlineInfo}
          setPolicyOpen={setPolicyOpen}
          onContinueEnrollment={onContinueEnrollment}
        />
      </div>
    </TabsContent>
  );
}
