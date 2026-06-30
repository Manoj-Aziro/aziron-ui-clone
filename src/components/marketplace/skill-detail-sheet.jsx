import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, FileText, History, Loader2, Star, Wrench } from 'lucide-react';
import PropTypes from 'prop-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { InstallButton } from '@/components/marketplace/install-button';
import { TargetIconStack } from '@/components/marketplace/target-icon-stack';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { getSkill, listSkillVersions, rateSkill } from '@/services/apiService';

const TABS = ['overview', 'prerequisites', 'versions', 'files'];

function stripFrontmatter(content) {
  return String(content || '')
    .replace(/^---[\s\S]*?---\s*\n?/, '')
    .trim();
}

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString();
}

// manifestShaByPath maps each content file's path to its sha256 from a version's
// embedded manifest (manifest.files lists the skill's files, not manifest.json).
function manifestShaByPath(version) {
  const map = {};
  const files = version?.manifest?.files;
  if (Array.isArray(files)) {
    for (const f of files) {
      if (f?.path) map[f.path] = f.sha256 || '';
    }
  }
  return map;
}

// diffVersionFiles computes added/changed/removed files between a version and its
// predecessor by set-diffing per-file sha256 — no bundle download required.
function diffVersionFiles(current, previous) {
  const cur = manifestShaByPath(current);
  if (!previous) {
    return { added: Object.keys(cur).sort(), changed: [], removed: [], initial: true };
  }
  const prev = manifestShaByPath(previous);
  const added = [];
  const changed = [];
  const removed = [];
  for (const path of Object.keys(cur)) {
    if (!(path in prev)) added.push(path);
    else if (cur[path] !== prev[path]) changed.push(path);
  }
  for (const path of Object.keys(prev)) {
    if (!(path in cur)) removed.push(path);
  }
  return { added: added.sort(), changed: changed.sort(), removed: removed.sort(), initial: false };
}

export function SkillDetailSheet({ skillId, open, onOpenChange }) {
  const { t } = useTranslation('marketplace');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [selectedVersion, setSelectedVersion] = useState('');

  const rateMutation = useMutation({
    mutationFn: (rating) => rateSkill(skillId, { rating }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['skill-detail', skillId] });
      queryClient.invalidateQueries({ queryKey: ['marketplace-skills'] });
      toast.success(t('detail.ratingSaved', 'Thanks for rating!'));
    },
    onError: () => toast.error(t('detail.ratingFailed', 'Could not save your rating')),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['skill-detail', skillId],
    queryFn: () => getSkill(skillId),
    enabled: Boolean(open && skillId),
    select: (res) => res?.data ?? null,
    staleTime: 30_000,
  });

  const { data: versions = [] } = useQuery({
    queryKey: ['skill-versions', skillId],
    queryFn: () => listSkillVersions(skillId),
    enabled: Boolean(open && skillId),
    select: (res) => res?.data?.versions ?? [],
    staleTime: 30_000,
  });

  const latestVersion = detail?.latest_version || detail?.version || '';
  // value falls back to the latest version until the user picks one; the sheet
  // content is keyed by skillId (below) so this resets when a new skill opens.
  const effectiveVersion = selectedVersion || latestVersion;

  // Plain derived values — the React Compiler handles memoization.
  const targets = Array.isArray(detail?.targets) ? detail.targets : [];
  const prerequisites = Array.isArray(detail?.prerequisites) ? detail.prerequisites : [];
  const customizedFor = Array.isArray(detail?.customized_for) ? detail.customized_for : [];
  const files = Array.isArray(detail?.files) ? detail.files : [];

  const skillMd = files.find((f) => String(f?.file_path || f?.path || '').endsWith('SKILL.md'));
  const overview = stripFrontmatter(skillMd?.content);

  const installSlug = detail?.slug || '';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        key={skillId || 'none'}
        side="right"
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        closeClassName="right-5 top-5 rounded-md border-0 bg-transparent text-muted-foreground opacity-100 shadow-none ring-0 ring-offset-0 hover:bg-muted hover:text-foreground focus:ring-0 focus:ring-offset-0 data-[state=open]:bg-transparent"
        onOpenAutoFocus={(event) => event.preventDefault()}
        data-testid="skill-detail-sheet"
      >
        <SheetHeader className="space-y-2 border-b border-border p-5 pr-12 text-left">
          <div className="flex items-start">
            <SheetTitle className="min-w-0 truncate leading-6" data-testid="detail-name">
              {detail?.name || detail?.slug || t('skillCard.untitled')}
            </SheetTitle>
          </div>
          <SheetDescription className="line-clamp-2">
            {detail?.description || t('skillCard.noDescription')}
          </SheetDescription>
          {detail?.author_name || detail?.author_handle ? (
            <p className="text-[11px] text-muted-foreground" data-testid="detail-author">
              {t('skillCard.by', 'by {{author}}', {
                author: detail.author_name || detail.author_handle,
              })}
            </p>
          ) : null}
          <div className="flex min-w-0 flex-wrap items-center gap-2 pt-1">
            {versions.length > 0 ? (
              <select
                value={effectiveVersion}
                onChange={(e) => setSelectedVersion(e.target.value)}
                aria-label={t('detail.selectVersion', 'Select version')}
                data-testid="version-select"
                className="h-7 rounded-md border border-border bg-background px-2 text-[11px] text-foreground"
              >
                {versions.map((v) => (
                  <option key={v.id || v.version} value={v.version}>
                    v{v.version}
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                {latestVersion ? `v${latestVersion}` : t('skillCard.draft', 'Draft')}
              </span>
            )}
            <TargetIconStack targets={targets} className="shrink-0" />
            {detail?.category ? (
              <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {detail.category}
              </span>
            ) : null}
            {customizedFor.length > 0 ? (
              <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {t('detail.tailoredFor', 'Tailored for {{list}}', {
                  list: customizedFor.join(', '),
                })}
              </span>
            ) : null}
          </div>

          {/* Rating: shows the average + lets the viewer rate 1-5. */}
          <div className="flex items-center gap-2 pt-1" data-testid="detail-rating">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <div
                className="flex items-center"
                role="group"
                aria-label={t('detail.rate', 'Rate this skill')}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={t('detail.rateN', 'Rate {{n}} of 5', { n })}
                    data-testid={`rate-star-${n}`}
                    disabled={rateMutation.isPending}
                    onClick={() => rateMutation.mutate(n)}
                    className="p-0.5 text-muted-foreground transition-colors hover:text-amber-500 disabled:opacity-50"
                  >
                    <Star
                      className={cn(
                        'size-3.5',
                        n <= Math.round(Number(detail?.avg_rating) || 0)
                          ? 'fill-amber-500 text-amber-500'
                          : ''
                      )}
                      aria-hidden
                    />
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-muted-foreground">
                {Number(detail?.rating_count) > 0
                  ? t('detail.ratingSummary', '{{avg}} ({{count}})', {
                      avg: (Number(detail?.avg_rating) || 0).toFixed(1),
                      count: detail.rating_count,
                    })
                  : t('detail.noRatings', 'No ratings yet')}
              </span>
              {Number(detail?.install_count) > 0 ? (
                <span className="text-[10px] text-muted-foreground">
                  · {t('detail.installs', '{{count}} installs', { count: detail.install_count })}
                </span>
              ) : null}
            </div>
          </div>
        </SheetHeader>

        {/* Tabs */}
        <div className="flex shrink-0 gap-1 border-b border-border px-5 pt-2" role="tablist">
          {TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              data-testid={`detail-tab-${id}`}
              onClick={() => setTab(id)}
              className={cn(
                'rounded-t-md px-3 py-1.5 text-xs font-medium transition-colors',
                tab === id
                  ? 'border-b-2 border-primary text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t(`detail.tabs.${id}`, id)}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 text-sm">
          {detailLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {t('detail.loading', 'Loading…')}
            </div>
          ) : tab === 'overview' ? (
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
              {overview || detail?.description || t('skillCard.noPrompt')}
            </p>
          ) : tab === 'prerequisites' ? (
            prerequisites.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('detail.noPrereqs', 'No prerequisites — installs anywhere.')}
              </p>
            ) : (
              <ul className="space-y-2">
                {prerequisites.map((p) => (
                  <li
                    key={p.id}
                    className="rounded-lg border border-border p-3"
                    data-testid="prereq-item"
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className="size-3.5 text-amber-600 dark:text-amber-400"
                        aria-hidden
                      />
                      <span className="text-xs font-medium text-foreground">{p.label || p.id}</span>
                    </div>
                    {p.install ? (
                      <code className="mt-1 block font-mono text-[11px] text-muted-foreground">
                        {p.install}
                      </code>
                    ) : null}
                    {Array.isArray(p.targets) && p.targets.length > 0 ? (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {t('detail.appliesTo', 'Applies to')}: {p.targets.join(', ')}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )
          ) : tab === 'versions' ? (
            versions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('detail.noVersions', 'No released versions yet.')}
              </p>
            ) : (
              <ul className="space-y-2">
                {versions.map((v, i) => {
                  // versions are newest-first, so the predecessor is the next row.
                  const diff = diffVersionFiles(v, versions[i + 1]);
                  const changedFiles = [
                    ...diff.added.map((p) => ({ p, kind: 'added' })),
                    ...diff.changed.map((p) => ({ p, kind: 'changed' })),
                    ...diff.removed.map((p) => ({ p, kind: 'removed' })),
                  ];
                  return (
                    <li
                      key={v.id || v.version}
                      className="rounded-lg border border-border p-3"
                      data-testid="version-row"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                          <History className="size-3.5" aria-hidden />v{v.version}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {formatDate(v.published_at)}
                        </span>
                      </div>
                      {v.release_notes ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">{v.release_notes}</p>
                      ) : null}
                      <p
                        className="mt-1 text-[10px] text-muted-foreground"
                        data-testid="version-diff"
                      >
                        {diff.initial
                          ? t('detail.initialRelease', '{{count}} files', {
                              count: diff.added.length,
                            })
                          : changedFiles.length === 0
                            ? t('detail.noFileChanges', 'No file changes')
                            : t('detail.fileChanges', '+{{added}} · ~{{changed}} · -{{removed}}', {
                                added: diff.added.length,
                                changed: diff.changed.length,
                                removed: diff.removed.length,
                              })}
                      </p>
                      {changedFiles.length > 0 && !diff.initial ? (
                        <ul className="mt-1 space-y-0.5">
                          {changedFiles.map(({ p, kind }) => (
                            <li
                              key={`${kind}-${p}`}
                              className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground"
                            >
                              <span
                                className={cn(
                                  'inline-block w-3 shrink-0 text-center font-bold',
                                  kind === 'added'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : kind === 'removed'
                                      ? 'text-destructive'
                                      : 'text-amber-600 dark:text-amber-400'
                                )}
                              >
                                {kind === 'added' ? '+' : kind === 'removed' ? '−' : '~'}
                              </span>
                              {p}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )
          ) : (
            <ul className="space-y-1" data-testid="files-list">
              {files.map((f) => {
                const path = f?.file_path || f?.path || '';
                return (
                  <li
                    key={path}
                    className="flex items-center gap-2 text-[11px] text-muted-foreground"
                  >
                    <FileText className="size-3" aria-hidden />
                    {path}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Install rail */}
        <div className="shrink-0 border-t border-border p-5">
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            <Wrench className="size-3" aria-hidden />
            {t('detail.install', 'Install')}
          </div>
          {installSlug ? <InstallButton slug={installSlug} version={effectiveVersion} /> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

SkillDetailSheet.propTypes = {
  skillId: PropTypes.string,
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
};
