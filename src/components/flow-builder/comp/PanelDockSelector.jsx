import { cn } from '@/lib/utils';
import { PanelLeft, PanelRight, PanelTop, PanelBottom } from 'lucide-react';

import { useAppSelector, useAppDispatch } from '@/hooks/useRedux';
import { selectPanelDock, setPanelDock } from '@/redux/slices/flowBuilderSlice';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/* -------------------------------------------------------------------------- */
/* Dock Options                                                               */
/* -------------------------------------------------------------------------- */

const DOCK_OPTIONS = [
  {
    id: 'right',
    label: 'Sidebar right',
    icon: PanelRight,
  },
  {
    id: 'left',
    label: 'Sidebar left',
    icon: PanelLeft,
  },
  // {
  //   id: 'top',
  //   label: 'Sidebar top',
  //   icon: PanelTop,
  // },
  // {
  //   id: 'bottom',
  //   label: 'Sidebar bottom',
  //   icon: PanelBottom,
  // },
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
            <Tooltip key={id}>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={label}
                  onClick={() => handleChange(id)}
                  className={cn(
                    'h-7 w-7 rounded-md transition-all',
                    active
                      ? 'bg-indigo-100 text-indigo-600 shadow-sm hover:bg-indigo-100'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  <Icon size={15} strokeWidth={2} />
                </Button>
              </TooltipTrigger>

              <TooltipContent side="top">{label}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
}
