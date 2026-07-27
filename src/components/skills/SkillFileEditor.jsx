import PropTypes from 'prop-types';
import { FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getFileName, getLanguageForPath } from '@/components/skills/utils/skillPaths';
import { SkillCodeEditor } from './SkillCodeEditor';

export function SkillFileEditor({ file, dirty, onChange }) {
  const { t } = useTranslation('skills');
  const [previewMode, setPreviewMode] = useState(false);
  const language = useMemo(() => (file ? getLanguageForPath(file.path) : 'text'), [file]);
  const isMarkdown = language === 'markdown';

  if (!file) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-background p-6">
        <div className="text-center">
          <FileText className="mx-auto mb-3 size-10 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">{t('fileEditor.emptyTitle')}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t('fileEditor.emptyDescription')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-3 sm:gap-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate text-sm font-medium text-foreground">
            {getFileName(file.path)}
          </span>
          {dirty && (
            <Badge variant="outline" className="shrink-0 whitespace-nowrap">
              {t('editor.dirty')}
            </Badge>
          )}
          <Badge variant="outline" className="hidden shrink-0 font-mono uppercase sm:inline-flex">
            {language}
          </Badge>
        </div>
        {isMarkdown && (
          <div className="flex shrink-0 rounded-md border border-border p-0.5">
            <Button
              type="button"
              size="sm"
              variant={!previewMode ? 'secondary' : 'ghost'}
              onClick={() => setPreviewMode(false)}
              className="h-7 px-2 text-xs"
            >
              {t('fileEditor.edit')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={previewMode ? 'secondary' : 'ghost'}
              onClick={() => setPreviewMode(true)}
              className="h-7 px-2 text-xs"
            >
              {t('fileEditor.preview')}
            </Button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {isMarkdown && previewMode ? (
          <div
            aria-label={t('fileEditor.markdownPreview')}
            className="h-full overflow-auto bg-background px-4 py-4 sm:px-8 sm:py-6"
          >
            <div className="prose prose-sm max-w-none break-words dark:prose-invert prose-pre:overflow-x-auto">
              <ReactMarkdown>{file.content}</ReactMarkdown>
            </div>
          </div>
        ) : (
          <SkillCodeEditor
            key={file.path}
            value={file.content}
            language={language}
            onChange={onChange}
          />
        )}
      </div>
    </div>
  );
}

SkillFileEditor.propTypes = {
  file: PropTypes.shape({
    path: PropTypes.string.isRequired,
    content: PropTypes.string.isRequired,
  }),
  dirty: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
};
