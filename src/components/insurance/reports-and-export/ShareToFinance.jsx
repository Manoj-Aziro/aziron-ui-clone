import { Send } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function ShareToFinance() {
  return (
    <Card hoverable={false} className="rounded-2xl">
      <CardContent className="flex items-center gap-4 py-5">
        <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <Send size={18} className="text-primary" />
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Share Estimation Report with Finance Team
          </p>

          <p className="text-xs text-muted-foreground mt-0.5">
            Auto-send cycle-level financial summaries for budgeting, approvals, and fund allocation.
          </p>
        </div>

        <Button className="flex items-center gap-1.5 h-9 px-4 rounded-xl text-sm font-semibold flex-shrink-0">
          <Send size={13} />

          <span>Send to Finance</span>
        </Button>
      </CardContent>
    </Card>
  );
}
