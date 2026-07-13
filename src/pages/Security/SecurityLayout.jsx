import { Suspense, useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

function resetScroll(root) {
  let node = root?.parentElement;
  while (node) {
    const overflowY = globalThis.getComputedStyle?.(node)?.overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll') {
      node.scrollTo?.({ top: 0, left: 0, behavior: 'auto' });
      break;
    }
    node = node.parentElement;
  }
}

export default function SecurityLayout() {
  const rootRef = useRef(null);
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    resetScroll(rootRef.current);
  }, [pathname]);

  return (
    <div ref={rootRef} className="flex min-h-full flex-col">
      <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
        <Outlet />
      </Suspense>
    </div>
  );
}
