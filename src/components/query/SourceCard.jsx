import { ExternalLink } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

/**
 * SourceCard — displays a single source citation from a query answer.
 * @param {{ source: { title: string, url: string, snippet: string, agent: string } }} props
 */
export default function SourceCard({ source }) {
  const { title, url, snippet, agent } = source ?? {};
  return (
    <Card className="hover:border-primary/50 transition-colors">
      <CardContent className="p-3 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium leading-tight line-clamp-2">{title ?? url ?? 'Source'}</p>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 text-muted-foreground hover:text-foreground"
              aria-label="Open source"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
        {snippet && (
          <p className="text-xs text-muted-foreground line-clamp-3">{snippet}</p>
        )}
        {agent && (
          <span className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase tracking-wide">
            {agent}
          </span>
        )}
      </CardContent>
    </Card>
  );
}
