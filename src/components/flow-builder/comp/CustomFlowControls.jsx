import { useReactFlow } from '@xyflow/react';
import { ZoomIn, ZoomOut, Crosshair } from 'lucide-react';
import { FLOW_INITIAL_FIT_MIN_ZOOM } from '../constants';

export function CustomFlowControls() {
  const { zoomIn, zoomOut, fitView, setViewport } = useReactFlow();

  return (
    <div className="absolute bottom-4 left-4 z-10 flex flex-col gap-1 rounded-[8px] border border-border bg-card p-1 shadow-sm">
      <button
        type="button"
        title="Zoom in"
        aria-label="Zoom in"
        onClick={(e) => {
          e.stopPropagation();
          zoomIn({ duration: 180 });
        }}
        className="flex size-7 items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:bg-muted"
      >
        <ZoomIn size={14} />
      </button>

      <div className="h-px bg-border" />

      <button
        type="button"
        title="Zoom out"
        aria-label="Zoom out"
        onClick={(e) => {
          e.stopPropagation();
          zoomOut({ duration: 180 });
        }}
        className="flex size-7 items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:bg-muted"
      >
        <ZoomOut size={14} />
      </button>

      <div className="h-px bg-border" />

      <button
        type="button"
        title="Reset viewport"
        aria-label="Reset viewport"
        onClick={(e) => {
          e.stopPropagation();

          fitView({
            padding: 0.24,
            includeHiddenNodes: true,
            minZoom: FLOW_INITIAL_FIT_MIN_ZOOM,
            maxZoom: 1,
            duration: 300,
          });

          // optional hard reset:
          // setViewport({ x: 0, y: 0, zoom: 1 });
        }}
        className="flex size-7 items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:bg-muted"
      >
        <Crosshair size={14} />
      </button>
    </div>
  );
}
