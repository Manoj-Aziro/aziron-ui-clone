import { Link } from 'react-router-dom';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LayoutDashboard, Clock, ArrowRight, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

// Simple deterministic colour from a string (based on title)
function titleHue(str = '') {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash) % 360;
}

const DashboardGalleryCard = ({ dashboard, onDelete }) => {
  const createdAt = dashboard.created_at
    ? new Date(dashboard.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '—';

  const hue = titleHue(dashboard.title);

  return (
    <Card className="group flex flex-col overflow-hidden hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5">
      {/* Visual preview band */}
      <Link to={`/pulse/${dashboard.id}`} className="block">
        <div
          className="h-24 w-full relative flex items-center justify-center"
          style={{
            background: `linear-gradient(135deg, hsl(${hue},60%,55%) 0%, hsl(${(hue + 40) % 360},50%,45%) 100%)`,
          }}
        >
          <LayoutDashboard className="h-8 w-8 text-white/60" />
          {dashboard.widget_count > 0 && (
            <Badge
              className="absolute top-2 right-2 bg-black/30 text-white border-0 text-[10px]"
            >
              {dashboard.widget_count} widgets
            </Badge>
          )}
        </div>
      </Link>

      <CardContent className="flex-1 px-4 pt-3 pb-2 space-y-1.5">
        <Link to={`/pulse/${dashboard.id}`}>
          <h3 className="text-sm font-semibold leading-snug line-clamp-2 hover:text-primary transition-colors group-hover:text-primary">
            {dashboard.title}
          </h3>
        </Link>

        {dashboard.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">
            {dashboard.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
          {dashboard.source_label && (
            <span className="text-[10px] text-muted-foreground truncate max-w-[160px]">
              {dashboard.source_label}
            </span>
          )}
          <span className={cn(
            'flex items-center gap-1 text-[10px] text-muted-foreground',
            dashboard.source_label && 'border-l pl-3',
          )}>
            <Clock className="h-2.5 w-2.5" />
            {createdAt}
          </span>
        </div>
      </CardContent>

      <CardFooter className="px-4 py-2.5 border-t flex items-center justify-between">
        <Link to={`/pulse/${dashboard.id}`}>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1 text-primary hover:text-primary">
            Open
            <ArrowRight className="h-3 w-3" />
          </Button>
        </Link>

        {onDelete && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            onClick={() => onDelete(dashboard.id)}
            aria-label="Delete dashboard"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </CardFooter>
    </Card>
  );
};

export default DashboardGalleryCard;
