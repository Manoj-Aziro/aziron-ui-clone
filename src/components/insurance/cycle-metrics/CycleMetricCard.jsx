import PropTypes from 'prop-types';

export default function CycleMetricCard({ icon: Icon, label, value, subtitle, trend }) {
  return (
    <article className="rounded-2xl bg-card px-4 py-3 shadow-sm ring-1 ring-border">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-1 rounded-xl bg-primary/10 p-2 text-primary">
            <Icon size={18} />
          </div>

          <div>
            <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
            <p className="text-4xl font-extrabold leading-none text-foreground">{value}</p>
            <p className="mt-1 text-[13px] text-muted-foreground">{subtitle}</p>
          </div>
        </div>

        {trend ? <p className="text-xs font-semibold text-destructive">{trend}</p> : null}
      </div>
    </article>
  );
}

CycleMetricCard.propTypes = {
  icon: PropTypes.elementType.isRequired,
  label: PropTypes.node.isRequired,
  value: PropTypes.node.isRequired,
  subtitle: PropTypes.node.isRequired,
  trend: PropTypes.node,
};
