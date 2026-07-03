import { useCallback, useEffect, useState } from 'react';

export function useViewportGate({
  root = null,
  rootMargin = '320px 0px',
  threshold = 0,
  once = true,
} = {}) {
  const [node, setNode] = useState(null);
  const [isActive, setIsActive] = useState(
    () => typeof window !== 'undefined' && typeof window.IntersectionObserver !== 'function'
  );

  const ref = useCallback((element) => {
    setNode(element);
  }, []);

  useEffect(() => {
    if ((once && isActive) || !node) return undefined;

    if (typeof window === 'undefined' || typeof window.IntersectionObserver !== 'function') {
      return undefined;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        const visible = entries.some(
          (entry) => entry.isIntersecting || entry.intersectionRatio > 0
        );

        if (!visible) {
          if (!once) setIsActive(false);
          return;
        }

        setIsActive(true);
        if (once) observer.disconnect();
      },
      { root, rootMargin, threshold }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
    };
  }, [isActive, node, once, root, rootMargin, threshold]);

  return { ref, isActive };
}
