import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';

const OTHER = '__other__';

/**
 * Interactive multiple-choice card for the ask_human human-in-the-loop tool.
 * Renders 1-4 questions, each with single- or multi-select options and an
 * optional free-text "Other", and calls onSubmit with structured answers.
 */
export function MultipleChoiceQuestionCard({ message, disabled = false, onSubmit }) {
  const payload = message?.metadata?.payload || {};
  const questions = Array.isArray(payload.questions) ? payload.questions : [];
  const allowOther = payload.allow_other !== false;
  const answered = Boolean(message?.metadata?.answered) || disabled;

  const [selections, setSelections] = useState({}); // qIndex -> string[]
  const [otherText, setOtherText] = useState({}); // qIndex -> string

  const setSingle = (qi, label) => setSelections((prev) => ({ ...prev, [qi]: [label] }));
  const toggleMulti = (qi, label) =>
    setSelections((prev) => {
      const current = prev[qi] || [];
      const next = current.includes(label)
        ? current.filter((l) => l !== label)
        : [...current, label];
      return { ...prev, [qi]: next };
    });

  const canSubmit = useMemo(
    () =>
      questions.length > 0 &&
      questions.every((_q, qi) => {
        const sel = selections[qi] || [];
        if (sel.length === 0) return false;
        if (sel.includes(OTHER) && !(otherText[qi] || '').trim()) return false;
        return true;
      }),
    [questions, selections, otherText]
  );

  const handleSubmit = () => {
    if (!canSubmit || answered) return;
    const answers = questions.map((q, qi) => {
      const sel = selections[qi] || [];
      const selected = sel.filter((l) => l !== OTHER);
      const other = sel.includes(OTHER) ? (otherText[qi] || '').trim() : '';
      return { question: q.question, selected, ...(other ? { other_text: other } : {}) };
    });
    onSubmit?.(answers);
  };

  if (questions.length === 0) return null;

  return (
    <div className="flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out">
      <div className="w-full space-y-4 rounded-2xl border border-border bg-card px-4 py-4 shadow-sm">
        {questions.map((q, qi) => {
          const sel = selections[qi] || [];
          const showOther = sel.includes(OTHER);
          return (
            <div key={qi} className="space-y-2">
              {q.header ? (
                <span className="inline-block rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {q.header}
                </span>
              ) : null}
              <p className="text-sm font-medium text-foreground">{q.question}</p>

              {q.multiSelect ? (
                <div className="space-y-2">
                  {(q.options || []).map((opt, oi) => {
                    const id = `q${qi}-o${oi}`;
                    return (
                      <label key={id} htmlFor={id} className="flex cursor-pointer items-start gap-2">
                        <Checkbox
                          id={id}
                          checked={sel.includes(opt.label)}
                          disabled={answered}
                          onCheckedChange={() => toggleMulti(qi, opt.label)}
                        />
                        <span className="text-sm">
                          <span className="font-medium">{opt.label}</span>
                          {opt.description ? (
                            <span className="block text-xs text-muted-foreground">
                              {opt.description}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                  {allowOther ? (
                    <label htmlFor={`q${qi}-other`} className="flex cursor-pointer items-center gap-2">
                      <Checkbox
                        id={`q${qi}-other`}
                        checked={showOther}
                        disabled={answered}
                        onCheckedChange={() => toggleMulti(qi, OTHER)}
                      />
                      <span className="text-sm font-medium">Other</span>
                    </label>
                  ) : null}
                </div>
              ) : (
                <RadioGroup
                  value={sel[0] || ''}
                  disabled={answered}
                  onValueChange={(v) => setSingle(qi, v)}
                  className="space-y-2"
                >
                  {(q.options || []).map((opt, oi) => {
                    const id = `q${qi}-o${oi}`;
                    return (
                      <div key={id} className="flex items-start gap-2">
                        <RadioGroupItem id={id} value={opt.label} disabled={answered} />
                        <Label htmlFor={id} className="cursor-pointer text-sm font-normal">
                          <span className="font-medium">{opt.label}</span>
                          {opt.description ? (
                            <span className="block text-xs text-muted-foreground">
                              {opt.description}
                            </span>
                          ) : null}
                        </Label>
                      </div>
                    );
                  })}
                  {allowOther ? (
                    <div className="flex items-center gap-2">
                      <RadioGroupItem id={`q${qi}-other`} value={OTHER} disabled={answered} />
                      <Label htmlFor={`q${qi}-other`} className="cursor-pointer text-sm font-normal">
                        Other
                      </Label>
                    </div>
                  ) : null}
                </RadioGroup>
              )}

              {allowOther && showOther ? (
                <Textarea
                  value={otherText[qi] || ''}
                  disabled={answered}
                  placeholder="Type your answer…"
                  rows={2}
                  onChange={(e) =>
                    setOtherText((prev) => ({ ...prev, [qi]: e.target.value }))
                  }
                />
              ) : null}
            </div>
          );
        })}

        <Button
          type="button"
          size="sm"
          className="w-full"
          disabled={answered || !canSubmit}
          onClick={handleSubmit}
        >
          {answered ? 'Submitted' : 'Submit'}
        </Button>
      </div>
    </div>
  );
}

MultipleChoiceQuestionCard.propTypes = {
  message: PropTypes.object.isRequired,
  disabled: PropTypes.bool,
  onSubmit: PropTypes.func.isRequired,
};

export default MultipleChoiceQuestionCard;
