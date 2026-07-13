import PropTypes from 'prop-types';
import {
  CheckSquare,
  Code2,
  Globe,
  Lock,
  MoreVertical,
  Pencil,
  Square,
  Tag,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

export function SkillCard({
  skill,
  onEditSkill,
  onDeleteSkill,
  onSelectionChange,
  selectable = false,
  selectionMode = false,
  selected = false,
}) {
  const { t } = useTranslation('skills');
  const [actionsOpen, setActionsOpen] = useState(false);
  const name = skill.name || t('card.untitled');
  const description = skill.description || t('card.noDescription');
  const isPublic = skill.visibility === 'public';
  const latestVersion = skill.latest_version ?? skill.latestVersion;
  const canMutate = !skill.read_only;
  const canSelect = selectable && canMutate && Boolean(skill.id);
  const fileCount = Array.isArray(skill.files) ? skill.files.length : Number(skill.file_count || 0);

  return (
    <Card
      role="button"
      tabIndex={0}
      hoverable={false}
      onClick={() => onEditSkill(skill)}
      onKeyDown={(event) => {
        if (event.currentTarget !== event.target) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onEditSkill(skill);
        }
      }}
      className={cn(
        'group/card relative flex min-h-[11rem] cursor-pointer flex-col overflow-hidden rounded-xl border-border bg-card p-4 shadow-sm',
        'transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-[2px] hover:border-primary/40 hover:shadow-md',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        selected && 'border-primary/60 bg-primary/[0.03] ring-1 ring-primary/25'
      )}
    >
      <CardHeader className="flex h-full flex-col gap-3 p-0">
        <div className="flex items-start gap-3">
          {canSelect && selectionMode && (
            <Checkbox
              checked={selected}
              aria-label={t('bulkDelete.selectSkill', { name })}
              onClick={(event) => event.stopPropagation()}
              onCheckedChange={(checked) => {
                onSelectionChange?.(skill, checked === true);
              }}
              className="mt-3"
            />
          )}

          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15"
          >
            <Wrench className="size-5" />
          </span>

          <div className="min-w-0 flex-1">
            <CardTitle className="truncate text-[15px] font-semibold leading-tight">
              {name}
            </CardTitle>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className="h-5 rounded-md border-border bg-muted px-1.5 py-0 text-[10px]"
              >
                {isPublic ? <Globe className="mr-1 size-3" /> : <Lock className="mr-1 size-3" />}
                {isPublic ? t('editor.public') : t('editor.private')}
              </Badge>
              <Badge
                variant="outline"
                className="h-5 rounded-md border-border bg-muted px-1.5 py-0 text-[10px]"
              >
                <Tag className="mr-1 size-3" />
                {latestVersion ? t('card.latest', { version: latestVersion }) : t('card.draft')}
              </Badge>
            </div>
          </div>

          {canMutate && (
            <Popover open={actionsOpen} onOpenChange={setActionsOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={t('card.actions')}
                  onClick={(event) => {
                    event.stopPropagation();
                    setActionsOpen((current) => !current);
                  }}
                  className={cn(
                    'inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                  )}
                >
                  <MoreVertical className="size-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-40 p-1"
                onClick={(event) => event.stopPropagation()}
              >
                {canSelect && (
                  <>
                    <button
                      type="button"
                      aria-label={
                        selected
                          ? t('bulkDelete.unselectSkill', { name })
                          : t('bulkDelete.selectSkill', { name })
                      }
                      onClick={() => {
                        setActionsOpen(false);
                        onSelectionChange?.(skill, !selected);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                    >
                      {selected ? (
                        <CheckSquare className="size-3.5 text-muted-foreground" />
                      ) : (
                        <Square className="size-3.5 text-muted-foreground" />
                      )}
                      {selected ? t('bulkDelete.unselect') : t('bulkDelete.select')}
                    </button>
                    <Separator className="my-1" />
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    onEditSkill(skill);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                >
                  <Pencil className="size-3.5 text-muted-foreground" />
                  {t('card.edit')}
                </button>
                <Separator className="my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    onDeleteSkill(skill);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-3.5" />
                  {t('card.delete')}
                </button>
              </PopoverContent>
            </Popover>
          )}
        </div>

        <CardDescription className="line-clamp-3 text-xs leading-5 text-muted-foreground">
          {description}
        </CardDescription>

        <div className="mt-auto flex items-center justify-between border-t border-border/70 pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Code2 className="size-3.5" />
            {t('card.files', { count: fileCount })}
          </span>
          {skill.updated_at && (
            <span>
              {new Date(skill.updated_at).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          )}
        </div>
      </CardHeader>
    </Card>
  );
}

SkillCard.propTypes = {
  skill: PropTypes.object.isRequired,
  onEditSkill: PropTypes.func.isRequired,
  onDeleteSkill: PropTypes.func.isRequired,
  onSelectionChange: PropTypes.func,
  selectable: PropTypes.bool,
  selectionMode: PropTypes.bool,
  selected: PropTypes.bool,
};
