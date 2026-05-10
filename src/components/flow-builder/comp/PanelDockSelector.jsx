import { cn } from '@/lib/utils';
import { PanelLeft, PanelRight, PanelTop, PanelBottom, PictureInPicture2 } from 'lucide-react';
import { useAppSelector, useAppDispatch } from '@/hooks/useRedux';
import { selectPanelDock, setPanelDock } from '@/redux/slices/flowBuilderSlice';

/* -------------------------------------------------------------------------- */
/* Dock Options                                                               */
/* -------------------------------------------------------------------------- */

const DOCK_OPTIONS = [
  {
    id: 'left',
    label: 'Dock left',
    icon: PanelLeft,
  },
  {
    id: 'right',
    label: 'Dock right',
    icon: PanelRight,
  },
  {
    id: 'top',
    label: 'Dock top',
    icon: PanelTop,
  },
  {
    id: 'bottom',
    label: 'Dock bottom',
    icon: PanelBottom,
  },
  {
    id: 'float',
    label: 'Detach panel',
    icon: PictureInPicture2,
  },
];

/* -------------------------------------------------------------------------- */
/* PanelDockSelector                                                          */
/* -------------------------------------------------------------------------- */

export default function PanelDockSelector() {
  const panelDock = useAppSelector(selectPanelDock);
  const dispatch = useAppDispatch();

  const handleChange = (id) => {
    dispatch(setPanelDock(id));
  };

  return (
    <div className="flex items-center justify-between border-t border-border px-3 py-2">
      <span className="select-none text-[10px] font-medium uppercase tracking-wide text-slate-400">
        Panel position
      </span>

      <div className="flex items-center gap-1">
        {DOCK_OPTIONS.map(({ id, label, icon: Icon }) => {
          const active = panelDock === id;

          return (
            <button
              key={id}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => handleChange(id)}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-md transition-all',
                active
                  ? 'bg-indigo-100 text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              <Icon size={15} strokeWidth={2} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
