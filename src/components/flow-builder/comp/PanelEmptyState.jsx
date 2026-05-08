export const PanelEmptyState = ({ icon, title, description }) => (
  <div className="flex flex-col items-center justify-center gap-1.5 py-6 text-center">
    {icon}
    <span className="text-xs font-medium text-muted-foreground">{title}</span>
    <span className="text-[11px] text-muted-foreground/60">{description}</span>
  </div>
);
