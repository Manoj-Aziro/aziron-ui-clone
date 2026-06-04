import { ChevronRight, MessageCircle, SendHorizontal } from 'lucide-react';

import {
  GLASS_BG,
  GLASS_BORDER,
  INSURANCE_HERO_GRADIENT,
  INSURANCE_TAGS,
  POLICY_ASSISTANT_PROMPTS,
} from '@/constants/profile.constants';

function InsuranceAssistantView({ policyName }) {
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
          <span className="text-xs text-white/80">Powered by Aziron AI</span>
        </div>

        <div className="rounded-2xl bg-primary/25 p-3">
          <p className="text-sm leading-6 text-white">
            Hi there! I&apos;m your Policy Assistant. Ask me anything about your {policyName}{' '}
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

function InsuranceOverviewView({ onShowPolicyAssistant, policyName }) {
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
            {policyName}
            <br />
            Group Mediclaim Policy
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/95 sm:mt-4 sm:text-base sm:leading-6">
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
          <p className="mt-0.5 text-[11px] text-white/85">
            Ask about coverage, premiums or dependents
          </p>
        </div>
        <ChevronRight className="size-4 shrink-0 text-white/80" />
      </button>
    </>
  );
}

export default function InsuranceHeroCard({
  showPolicyAssistant,
  setShowPolicyAssistant,
  policyName,
}) {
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
          <InsuranceAssistantView policyName={policyName} />
        ) : (
          <InsuranceOverviewView
            onShowPolicyAssistant={() => setShowPolicyAssistant(true)}
            policyName={policyName}
          />
        )}
      </div>
    </div>
  );
}
