import { CheckCircle2, Circle, Play } from 'lucide-react';
import PropTypes from 'prop-types';

const STATUS_STYLES = {
  complete: {
    dotWrap: 'border-primary bg-primary text-primary-foreground',
    sub: 'text-muted-foreground',
    dot: CheckCircle2,
  },
  current: {
    dotWrap: 'border-primary bg-card text-primary ring-4 ring-primary/20',
    sub: 'text-primary font-semibold',
    dot: Play,
  },
  warning: {
    dotWrap: 'border-[#e6a100] bg-card text-[#e6a100]',
    sub: 'text-primary',
    dot: Circle,
  },
  upcoming: {
    dotWrap: 'border-border bg-muted text-muted-foreground',
    sub: 'text-muted-foreground',
    dot: Circle,
  },
};

const getTimelineNodeAlignment = (position) => {
  if (position === 'first') return 'text-left';
  if (position === 'last') return 'text-right';
  return 'text-center';
};

const getDotAlignment = (isFirst, isLast) => {
  if (isFirst) return 'justify-start';
  if (isLast) return 'justify-end';
  return 'justify-center';
};

const getTimelinePosition = (index, stepCount) => {
  if (index === 0) return 'first';
  if (index === stepCount - 1) return 'last';
  return 'middle';
};

function TimelineNode({ step, position }) {
  const style = STATUS_STYLES[step.status] ?? STATUS_STYLES.upcoming;
  const textAlign = getTimelineNodeAlignment(position);

  return (
    <div className={textAlign}>
      <p className="text-xs font-bold text-foreground">{step.date}</p>
      <p className="text-xs font-semibold text-foreground">{step.title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{step.primarySub}</p>
      <p className={`text-xs ${style.sub}`}>{step.secondarySub}</p>
    </div>
  );
}

const timelineStepShape = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  status: PropTypes.string,
  date: PropTypes.string,
  title: PropTypes.string,
  primarySub: PropTypes.string,
  secondarySub: PropTypes.string,
});

TimelineNode.propTypes = {
  step: timelineStepShape.isRequired,
  position: PropTypes.oneOf(['first', 'middle', 'last']).isRequired,
};

export default function CycleTimeline({ monthLabel, steps }) {
  const timelineMinWidth = Math.max(steps.length * 160, 960);
  const gridColumns = `repeat(${steps.length}, minmax(140px, 1fr))`;

  return (
    <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-border md:p-6">
      <h3 className="text-[28px] font-bold leading-none text-foreground md:text-[30px]">
        {monthLabel} - Processing Timeline
      </h3>

      <div className="mt-6 overflow-x-auto pb-2">
        <div className="relative" style={{ minWidth: `${timelineMinWidth}px` }}>
          <div className="absolute left-5 right-5 top-5 h-[2px] bg-border" />

          <div
            className="relative z-10 grid items-center"
            style={{ gridTemplateColumns: gridColumns }}
          >
            {steps.map((step, index) => {
              const style = STATUS_STYLES[step.status] ?? STATUS_STYLES.upcoming;
              const DotIcon = style.dot;
              const isFirst = index === 0;
              const isLast = index === steps.length - 1;
              const dotAlign = getDotAlignment(isFirst, isLast);

              return (
                <div key={`${step.id}-dot`} className={`flex ${dotAlign}`}>
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full border-2 ${style.dotWrap}`}
                  >
                    <DotIcon size={16} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 grid items-start" style={{ gridTemplateColumns: gridColumns }}>
            {steps.map((step, index) => (
              <TimelineNode
                key={step.id}
                step={step}
                position={getTimelinePosition(index, steps.length)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

CycleTimeline.propTypes = {
  monthLabel: PropTypes.string.isRequired,
  steps: PropTypes.arrayOf(timelineStepShape).isRequired,
};
