import { useMemo } from 'react';
import { ChevronRight, MessageCircle } from 'lucide-react';
import PropTypes from 'prop-types';

import PolicyAssistantChat from './PolicyAssistantChat';
import {
  GLASS_BG,
  GLASS_BORDER,
  INSURANCE_HERO_GRADIENT,
  INSURANCE_TAGS,
} from '@/constants/profile.constants';

function InsuranceAssistantView({ policyAgentId, onBack }) {
  const agent = useMemo(
    () => ({
      id: policyAgentId,
      name: 'Policy Assistant',
      provider: 'anthropic',
      model: 'claude-sonnet-4-6',
      isFlow: false,
      quick_prompts: [],
      is_preview: false,
    }),
    [policyAgentId]
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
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
        <button
          type="button"
          onClick={onBack}
          className="rounded-full border px-3 py-1 text-xs font-semibold text-white/90 transition-colors hover:bg-white/20"
          style={{
            borderColor: GLASS_BORDER,
            background: GLASS_BG,
          }}
        >
          Back
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/20 bg-white/10 backdrop-blur-sm">
        <div className="absolute inset-0">
          <PolicyAssistantChat agent={agent} />
        </div>
      </div>
    </div>
  );
}

InsuranceAssistantView.propTypes = {
  policyAgentId: PropTypes.string,
  onBack: PropTypes.func.isRequired,
};

function InsuranceOverviewView({ onShowPolicyAssistant, policyName }) {
  return (
    <>
      <div className="flex flex-col gap-5 sm:gap-6">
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
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/95 sm:mt-4 sm:text-base sm:leading-6 lg:max-w-none">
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
        className="inline-flex h-auto w-full items-center justify-start gap-2.5 rounded-2xl border px-4 py-3 text-left text-white transition-colors hover:bg-white/20 sm:max-w-md lg:max-w-none"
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

InsuranceOverviewView.propTypes = {
  onShowPolicyAssistant: PropTypes.func.isRequired,
  policyName: PropTypes.string,
};

export default function InsuranceHeroCard({
  showPolicyAssistant,
  setShowPolicyAssistant,
  policyName,
  policyAgentId,
}) {
  return (
    <div
      className="relative flex min-h-[360px] flex-col overflow-hidden rounded-2xl border p-4 shadow-lg sm:min-h-[420px] sm:p-5 lg:h-full lg:min-h-0 lg:w-[38%] lg:min-w-[380px] xl:w-1/3 xl:min-w-0"
      style={{
        background: INSURANCE_HERO_GRADIENT,
        borderColor: GLASS_BORDER,
      }}
    >
      <div className="absolute right-[-80px] top-[-80px] size-72 rounded-full bg-white/30 blur-3xl" />
      <div className="absolute bottom-0 left-[-40px] size-64 rounded-full bg-accent/35 blur-3xl" />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-4">
        {showPolicyAssistant ? (
          <InsuranceAssistantView
            policyAgentId={policyAgentId}
            onBack={() => setShowPolicyAssistant(false)}
          />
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

InsuranceHeroCard.propTypes = {
  showPolicyAssistant: PropTypes.bool,
  setShowPolicyAssistant: PropTypes.func.isRequired,
  policyName: PropTypes.string,
  policyAgentId: PropTypes.string,
};
