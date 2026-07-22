import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

import { SourcesPanelContent } from './SourcesPanelContent';

/**
 * Docked, ChatGPT-style sources drawer shared by the dashboard and agents chat.
 *
 * It animates its WIDTH (0 → ~25rem) rather than translating, so the adjacent
 * flex content reflows in lockstep as it opens/closes — the drawer opening is
 * what resizes its neighbour, in one smooth motion, instead of a slot snapping
 * open and the panel sliding in after. The content sits at a fixed width pinned
 * right and is revealed by the clipping wrapper, so text doesn't reflow
 * mid-animation. On desktop it is an in-flow flex item (pushes its neighbour);
 * on mobile it is a right overlay. Renders as a zero-width, invisible flex item
 * when closed, so callers can mount it unconditionally.
 *
 * `sources` is the desired open state — a non-empty array opens the drawer,
 * null/[] closes it. `onClose` is invoked from the panel's close button.
 */
export function SourcesDrawer({ sources, onClose, className, desktopWidthClass = 'md:w-[25rem]' }) {
  const isOpen = Array.isArray(sources) && sources.length > 0;

  // Keep the last opened sources mounted while the drawer animates closed, then
  // clear them on transition end so the content unmounts only after it collapses.
  const [displayed, setDisplayed] = useState(null);
  useEffect(() => {
    if (isOpen) {
      setDisplayed(sources);
    }
  }, [isOpen, sources]);

  return (
    <div
      data-testid="sources-drawer"
      onTransitionEnd={(event) => {
        if (event.propertyName === 'width' && !isOpen) {
          setDisplayed(null);
        }
      }}
      className={cn(
        'absolute inset-y-0 right-0 z-30 h-full flex-none overflow-hidden transition-[width] duration-300 ease-out md:relative md:inset-auto',
        isOpen ? cn('w-screen', desktopWidthClass) : 'w-0',
        className
      )}
    >
      <div
        className={cn(
          'absolute right-0 top-0 h-full w-screen border-l border-border bg-background shadow-xl md:shadow-none',
          desktopWidthClass
        )}
      >
        {displayed && <SourcesPanelContent sources={displayed} onClose={onClose} />}
      </div>
    </div>
  );
}

SourcesDrawer.propTypes = {
  sources: PropTypes.arrayOf(PropTypes.object),
  onClose: PropTypes.func,
  className: PropTypes.string,
  desktopWidthClass: PropTypes.string,
};

export default SourcesDrawer;
