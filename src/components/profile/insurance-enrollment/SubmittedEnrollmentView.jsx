import { Check, FileText } from 'lucide-react';

import { useClipboard } from '@/hooks/use-clipboard';

import { POLICY_SHORT_NAME } from './constants';
import { MemberCoverageCard, OverviewTile } from './common';

export default function SubmittedEnrollmentView({ submission }) {
  const { copyToClipboard, isCopied } = useClipboard();

  return (
    <div className="flex min-h-0 flex-1 basis-0 flex-col">
      <div className="flex min-h-0 w-full flex-1 flex-col" style={{ opacity: 1 }}>
        <div className="flex min-h-0 w-full flex-1 flex-col">
          <div className="relative flex min-h-0 w-full flex-1 flex-col bg-[linear-gradient(180deg,color-mix(in_srgb,var(--muted)_70%,var(--background))_0%,var(--background)_32%)]">
            <div className="mx-auto w-full max-w-5xl px-4 py-5 pb-28 sm:px-6 sm:py-6">
              <div className="space-y-8 pb-6">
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
                            Thanks Admin, we&apos;ve received your enrollment.
                          </p>

                          <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2">
                            <div>
                              <p className="text-xs font-medium text-muted-foreground">
                                Annual premium
                              </p>
                              <p className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                                {submission.premium}/yr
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
                          </div>

                          <div className="mt-5 grid gap-3 sm:grid-cols-3">
                            <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                              <p className="text-[11px] text-muted-foreground">Provider</p>
                              <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-foreground">
                                {submission.provider}
                              </p>
                            </div>
                            <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                              <p className="text-[11px] text-muted-foreground">Validity</p>
                              <p className="mt-0.5 text-xs font-semibold text-foreground">
                                {submission.validity}
                              </p>
                            </div>
                            <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                              <p className="text-[11px] text-muted-foreground">Members covered</p>
                              <p className="mt-0.5 text-xs font-semibold text-foreground">
                                {submission.members.length} insured
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <p className="mt-4 text-xs text-muted-foreground">
                        Reference{' '}
                        <span className="font-mono font-semibold text-foreground">
                          {submission.referenceId}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <section>
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                        Policy overview
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        Key identifiers and plan details at a glance.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <OverviewTile
                      label="Reference ID"
                      value={submission.referenceId}
                      action={
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(submission.referenceId, {
                              successMessage: 'Reference ID copied',
                            })
                          }
                          className="shrink-0 text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none"
                          aria-label="Copy policy reference ID"
                        >
                          {isCopied ? (
                            <Check className="size-[14px]" />
                          ) : (
                            <FileText className="size-[14px]" />
                          )}
                        </button>
                      }
                    />
                    <OverviewTile label="Plan" value={POLICY_SHORT_NAME} />
                    <OverviewTile label="Sum insured" value={submission.coverageAmount} />
                    <OverviewTile label="Coverage type" value={submission.plan} />
                    <OverviewTile label="Annual premium" value={`${submission.premium}/yr`} />
                    <OverviewTile label="Submitted" value={submission.submittedOn} />
                  </div>
                </section>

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

                  <div className="grid gap-3 sm:grid-cols-2">
                    {submission.members.map((member) => (
                      <MemberCoverageCard key={member.id} member={member} />
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
