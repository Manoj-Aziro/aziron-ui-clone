import { CheckCircle, AlertCircle, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import SourceCard from './SourceCard';

/**
 * AnswerView — renders the completed answer from the query orchestrator.
 * @param {{ answer: object, events: {type:string,payload:any}[] }} props
 */
export default function AnswerView({ answer, events }) {
  const [showTrace, setShowTrace] = useState(false);

  if (!answer) return null;

  const {
    answer: answerText,
    insights = [],
    sources = [],
    confidence_score,
    widgets = [],
  } = answer;

  return (
    <div className="space-y-6">
      {/* Main answer */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <CheckCircle className="h-4 w-4 text-green-500" />
            Answer
            {confidence_score != null && (
              <span className="ml-auto text-xs text-muted-foreground font-normal">
                Confidence: {Math.round(confidence_score * 100)}%
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm whitespace-pre-wrap leading-relaxed">{answerText}</p>
        </CardContent>
      </Card>

      {/* Insights */}
      {insights.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Key Insights</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {insights.map((ins, i) => (
                <li key={i} className="flex gap-2 text-sm">
                  <span className="mt-0.5 shrink-0 text-primary">•</span>
                  <span>{typeof ins === 'string' ? ins : ins.insight}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Sources */}
      {sources.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold mb-2 text-muted-foreground uppercase tracking-wide">
            Sources ({sources.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {sources.map((src, i) => (
              <SourceCard key={i} source={src} />
            ))}
          </div>
        </section>
      )}

      {/* Agent trace (collapsible) */}
      {events.length > 0 && (
        <section>
          <button
            type="button"
            onClick={() => setShowTrace((p) => !p)}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            {showTrace ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Agent trace ({events.length} events)
          </button>
          {showTrace && (
            <ul className="mt-2 space-y-1 border rounded-md p-3 bg-muted/30 max-h-64 overflow-y-auto">
              {events.map((ev, i) => (
                <li key={i} className="text-xs font-mono">
                  <span className="text-primary">[{ev.type}]</span>{' '}
                  {typeof ev.payload === 'string'
                    ? ev.payload
                    : JSON.stringify(ev.payload)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/**
 * QueryStatusBar — shows live progress while query is executing.
 */
export function QueryStatusBar({ status, events }) {
  const lastEvent = events[events.length - 1];
  const label = {
    idle: null,
    planning: 'Planning execution…',
    executing: lastEvent
      ? `Running: ${lastEvent.type.replace(/_/g, ' ')}`
      : 'Executing…',
    done: 'Complete',
    error: 'Failed',
  }[status];

  if (!label) return null;

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
      {status === 'done' ? (
        <CheckCircle className="h-4 w-4 text-green-500" />
      ) : status === 'error' ? (
        <AlertCircle className="h-4 w-4 text-destructive" />
      ) : (
        <Loader2 className="h-4 w-4 animate-spin" />
      )}
      {label}
    </div>
  );
}
