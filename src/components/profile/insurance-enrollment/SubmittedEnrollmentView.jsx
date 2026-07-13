import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle } from 'lucide-react';
import PropTypes from 'prop-types';

import PolicyAssistantChat from '../insurance-tab/PolicyAssistantChat';
import { MemberCoverageCard } from './common';

export default function SubmittedEnrollmentView({ submission, policyAgentId = '' }) {
  const [chatOpen, setChatOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  useEffect(() => {
    if (!chatOpen) return undefined;
    const prevBody = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBody;
    };
  }, [chatOpen]);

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

  const fabButton = chatOpen ? null : (
    <button
      type="button"
      onClick={() => setChatOpen(true)}
      className="fixed bottom-4 right-4 z-[200] flex size-12 items-center justify-center rounded-full text-white shadow-lg transition-all hover:scale-105 hover:shadow-xl active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:bottom-6 sm:right-6 sm:size-14"
      style={{
        background:
          'linear-gradient(145deg, var(--primary) 0%, color-mix(in srgb, var(--primary) 70%, var(--success) 30%) 100%)',
        boxShadow: '0px 12px 28px -6px color-mix(in srgb, var(--primary) 45%, transparent)',
      }}
      aria-label="Open policy assistant"
    >
      <MessageCircle size={22} strokeWidth={2} aria-hidden />

      <span className="absolute -top-0.5 -right-0.5 flex size-3.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-50" />
        <span className="relative inline-flex size-3.5 rounded-full border-2 border-white bg-success" />
      </span>
    </button>
  );

  const chatOverlay = chatOpen ? (
    <div className="fixed inset-0 z-[210]">
      <button
        type="button"
        className="absolute inset-0 bg-background/70 backdrop-blur-sm"
        onClick={() => setChatOpen(false)}
        aria-label="Close policy assistant"
      />
      <dialog
        open
        className="absolute inset-x-3 bottom-3 top-auto z-10 m-0 flex h-[calc(100dvh-1.5rem)] w-auto flex-col overflow-hidden rounded-2xl border border-white/20 p-3 shadow-2xl sm:inset-x-auto sm:bottom-6 sm:left-auto sm:right-6 sm:top-auto sm:h-[min(80vh,680px)] sm:w-[min(420px,calc(100vw-2rem))] sm:p-5 lg:max-h-[min(85vh,720px)]"
        style={{
          background: 'linear-gradient(127.24deg, var(--primary) 0%, var(--destructive) 100%)',
          boxShadow: '0px 24px 48px -12px rgba(15,23,42,0.35)',
        }}
        aria-modal="true"
        aria-label="Policy assistant"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white">
            <span className="flex size-4 items-center justify-center rounded-full bg-white/20">
              <MessageCircle className="size-2.5 text-white" />
            </span>
            <span>Policy Assistant</span>
          </div>
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white/90 transition-colors hover:bg-white/20"
          >
            Close
          </button>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/20 bg-white/10 backdrop-blur-sm">
          <div className="absolute inset-0">
            <PolicyAssistantChat agent={agent} />
          </div>
        </div>
      </dialog>
    </div>
  ) : null;

  return (
    <div className="relative flex min-h-full w-full flex-col bg-[linear-gradient(180deg,color-mix(in_srgb,var(--muted)_70%,var(--background))_0%,var(--background)_32%)]">
      <div className="w-full pb-20 sm:pb-24">
        <div className="flex min-h-0 flex-1 basis-0 flex-col">
          <div className="flex min-h-0 w-full flex-1 flex-col" style={{ opacity: 1 }}>
            <div className="flex min-h-0 w-full flex-1 flex-col">
              <div className="relative flex min-h-0 w-full flex-1 flex-col bg-[linear-gradient(180deg,color-mix(in_srgb,var(--muted)_70%,var(--background))_0%,var(--background)_32%)]">
                <div className="mx-auto w-full max-w-6xl px-2 py-2 sm:px-4 sm:py-4 lg:px-6">
                  <div className="space-y-6 pb-6">
                    <div className="-mx-1 px-1 pb-2">
                      <div
                        className="relative overflow-hidden rounded-2xl border border-border/60 bg-card shadow-lg"
                        style={{
                          background:
                            'linear-gradient(135deg, color-mix(in srgb, var(--card) 92%, var(--primary) 8%) 0%, var(--card) 45%, color-mix(in srgb, var(--card) 95%, var(--success) 5%) 100%)',
                        }}
                      >
                        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_100%_0%,color-mix(in_srgb,var(--primary)_12%,transparent),transparent)]" />
                        <div className="relative p-5 sm:p-6">
                          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-4xl border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-primary">
                                    Submitted
                                  </span>
                                </div>
                              </div>
                              <p className="mt-3 text-sm text-muted-foreground">
                                Thanks, we&apos;ve received your enrollment.
                              </p>

                              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <div>
                                  <p className="text-xs font-medium text-muted-foreground">
                                    Premium
                                  </p>
                                  <p className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                                    {submission.premium}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-xs font-medium text-muted-foreground">
                                    Sum insured
                                  </p>
                                  <p className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                                    {submission.coverageAmount}
                                  </p>
                                </div>

                                <div className="pb-1">
                                  <p className="text-xs font-medium text-muted-foreground">Plan</p>
                                  <p className="text-sm font-semibold text-foreground">
                                    {submission.plan}
                                  </p>
                                </div>

                                <div className="pb-1">
                                  <p className="text-xs font-medium text-muted-foreground">
                                    Submitted
                                  </p>
                                  <p className="text-sm font-semibold text-foreground">
                                    {submission.submittedOn}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                                  <p className="text-[11px] text-muted-foreground">Provider</p>
                                  <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-foreground">
                                    {submission.provider}
                                  </p>
                                </div>

                                <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                                  <p className="text-[11px] text-muted-foreground">Policy Start</p>
                                  <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-foreground">
                                    {submission.policyStartDate}
                                  </p>
                                </div>

                                <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                                  <p className="text-[11px] text-muted-foreground">
                                    Policy Validity
                                  </p>
                                  <p className="mt-0.5 text-xs font-semibold text-foreground">
                                    {submission.validity}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                                  <p className="text-[11px] text-muted-foreground">
                                    Members covered
                                  </p>
                                  <p className="mt-0.5 text-xs font-semibold text-foreground">
                                    {submission.members.length} insured
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <section>
                      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                          <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                            Insured members
                          </h2>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            Everyone covered under this policy.
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-3 md:grid-cols-2">
                        {submission.members.map((member) => (
                          <MemberCoverageCard
                            key={member.id}
                            member={member}
                            isExpanded={isExpanded}
                            setIsExpanded={setIsExpanded}
                          />
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        {fabButton}
      </div>

      {typeof document !== 'undefined' && createPortal(<>{chatOverlay}</>, document.body)}
    </div>
  );
}

SubmittedEnrollmentView.propTypes = {
  submission: PropTypes.shape({
    premium: PropTypes.string,
    coverageAmount: PropTypes.string,
    plan: PropTypes.string,
    submittedOn: PropTypes.string,
    provider: PropTypes.string,
    policyStartDate: PropTypes.string,
    validity: PropTypes.string,
    members: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      })
    ).isRequired,
  }).isRequired,
  policyAgentId: PropTypes.string,
};
