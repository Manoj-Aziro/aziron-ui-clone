import { TrendingUp, TrendingDown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { fmtCurrency } from './utils';

/**
 * Individual statistic card component
 * @param {Object} props - Component props
 * @param {React.ReactNode} props.icon - Icon component
 * @param {string} props.iconBg - Background color class for icon
 * @param {string} props.iconColor - Icon color class
 * @param {string} props.label - Card label
 * @param {number} props.value - Numeric value to display
 * @param {string} [props.format='currency'] - Format type ('currency' | 'percent' | 'number')
 * @param {React.ReactNode} [props.subtext] - Optional subtext content
 * @param {number} [props.changePct] - Optional percentage change to display
 */
export function StatCard({
  icon: Icon,
  iconBg,
  iconColor,
  label,
  value,
  format = 'currency',
  subtext,
  changePct,
}) {
  const formatValue = () => {
    switch (format) {
      case 'currency':
        return fmtCurrency(value);
      case 'percent':
        return `${value}%`;
      case 'number':
        return value.toLocaleString();
      default:
        return value;
    }
  };

  const isPositiveChange = changePct > 0;

  return (
    <Card hoverable={false} className="rounded-2xl p-5 flex items-start gap-3">
      <div
        className={`size-10 rounded-xl ${iconBg} flex items-center justify-center flex-shrink-0`}
      >
        <Icon size={18} className={iconColor} />
      </div>
      <div>
        <p className="text-xs text-muted-foreground font-medium mb-1">{label}</p>
        <p className="text-2xl font-bold text-foreground">{formatValue()}</p>
        {changePct !== undefined && (
          <div className="flex items-center gap-1 mt-1 text-[11px]">
            {isPositiveChange ? (
              <>
                <TrendingUp size={11} className="text-success" />
                <span className="text-success font-semibold">
                  +{changePct}%
                </span>
              </>
            ) : (
              <>
                <TrendingDown size={11} className="text-destructive" />
                <span className="text-destructive font-semibold">{changePct}%</span>
              </>
            )}
            <span className="text-muted-foreground">vs prev cycle</span>
          </div>
        )}
        {subtext && <p className="text-[11px] text-muted-foreground mt-1">{subtext}</p>}
      </div>
    </Card>
  );
}
