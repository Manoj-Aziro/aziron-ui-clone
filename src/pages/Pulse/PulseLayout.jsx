import { Suspense, useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

const SCROLLABLE_OVERFLOW = new Set(['auto', 'scroll']);

function isScrollableElement(element) {
  if (!element || element === document.body || element === document.documentElement) {
    return false;
  }

  const overflowY = globalThis.getComputedStyle?.(element)?.overflowY;
  if (SCROLLABLE_OVERFLOW.has(overflowY)) {
    return true;
  }

  const className = typeof element.className === 'string' ? element.className : '';
  return className.includes('overflow-y-auto') || className.includes('overflow-auto');
}

function resetScrollTop(element) {
  if (!element) {
    return;
  }

  if (typeof element.scrollTo === 'function') {
    element.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    return;
  }

  element.scrollTop = 0;
}

function resetPulseScrollPosition(root) {
  let ancestor = root?.parentElement;
  while (ancestor) {
    if (isScrollableElement(ancestor)) {
      resetScrollTop(ancestor);
      break;
    }
    ancestor = ancestor.parentElement;
  }

  root?.querySelectorAll('.pulse-root, .pulse-grid').forEach((element) => resetScrollTop(element));
}

// Shared Pulse shell: keeps child pages mounted under a Suspense boundary while
// they lazy-load. Navigation between Pulse views is handled by the global
// left sidebar, so no in-page nav strip is rendered here.
export default function PulseLayout() {
  const { pathname } = useLocation();
  const rootRef = useRef(null);

  useLayoutEffect(() => {
    resetPulseScrollPosition(rootRef.current);
  }, [pathname]);

  return (
    <div ref={rootRef} className="flex min-h-full flex-col">
      <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
        <Outlet />
      </Suspense>
    </div>
  );
}
