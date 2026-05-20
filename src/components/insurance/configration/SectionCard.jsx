import { Card } from '@/components/ui/card';

export function SectionCard({ icon: Icon, title, subtitle, children, action }) {
  return (
    <Card hoverable={false} className="rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 border-b border-border">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Icon size={16} className="text-primary" />
          </div>

          <div>
            <p className="text-sm font-semibold text-foreground">Health Insurer Details</p>

            <p className="text-xs text-muted-foreground mt-0.5">
              Primary insurer and policy information for the enrollment program
            </p>
          </div>
        </div>

        {action}
      </div>

      <div className="p-6">{children}</div>
    </Card>
  );
}
