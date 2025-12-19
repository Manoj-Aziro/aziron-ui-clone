import { useRef, useCallback, useEffect, useState } from 'react';

/**
 * Custom hook for pan and zoom functionality
 * Handles mouse/touch dragging with proper cursor states and edge cases
 */
export const usePanZoom = ({ zoom, enabled = true }) => {
  const containerRef = useRef(null);
  const contentRef = useRef(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panModeActive, setPanModeActive] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [scrollPos, setScrollPos] = useState({ x: 0, y: 0 });

  // Check if content is larger than container (needs panning)
  const needsPanning = useCallback(() => {
    if (!containerRef.current || !contentRef.current) return false;

    const container = containerRef.current;
    const content = contentRef.current;

    const containerRect = container.getBoundingClientRect();
    const contentRect = content.getBoundingClientRect();

    // Content needs panning if it's larger than container or zoomed
    return (
      contentRect.width > containerRect.width ||
      contentRect.height > containerRect.height ||
      zoom > 100
    );
  }, [zoom]);

  // Handle double-click to toggle pan mode
  const handleDoubleClick = useCallback(
    (e) => {
      if (!enabled || !needsPanning()) return;

      e.preventDefault();
      setPanModeActive((prev) => !prev);

      const container = containerRef.current;
      if (container) {
        container.style.cursor = !panModeActive ? 'grab' : 'default';
      }
    },
    [enabled, needsPanning, panModeActive]
  );

  // Handle mouse down - start panning (only if pan mode is active)
  const handleMouseDown = useCallback(
    (e) => {
      if (!enabled || !needsPanning() || !panModeActive) return;

      // Only pan with left mouse button
      if (e.button !== 0) return;

      // Prevent text selection during pan
      e.preventDefault();

      const container = containerRef.current;
      if (!container) return;

      setIsPanning(true);
      setStartPos({
        x: e.clientX,
        y: e.clientY,
      });
      setScrollPos({
        x: container.scrollLeft,
        y: container.scrollTop,
      });

      // Change cursor immediately
      container.style.cursor = 'grabbing';
    },
    [enabled, needsPanning, panModeActive]
  );

  // Handle mouse move - perform panning
  const handleMouseMove = useCallback(
    (e) => {
      if (!isPanning || !containerRef.current) return;

      const container = containerRef.current;
      const dx = e.clientX - startPos.x;
      const dy = e.clientY - startPos.y;

      // Update scroll position
      container.scrollLeft = scrollPos.x - dx;
      container.scrollTop = scrollPos.y - dy;
    },
    [isPanning, startPos, scrollPos]
  );

  // Handle mouse up - stop panning
  const handleMouseUp = useCallback(() => {
    if (!isPanning) return;

    setIsPanning(false);

    const container = containerRef.current;
    if (container && needsPanning()) {
      // Restore cursor based on pan mode state
      container.style.cursor = panModeActive ? 'grab' : 'default';
    }
  }, [isPanning, needsPanning, panModeActive]);

  // Handle mouse leave - stop panning if dragging outside
  const handleMouseLeave = useCallback(() => {
    if (isPanning) {
      setIsPanning(false);
      const container = containerRef.current;
      if (container && needsPanning()) {
        container.style.cursor = panModeActive ? 'grab' : 'default';
      }
    }
  }, [isPanning, needsPanning, panModeActive]);

  // Touch support for mobile devices
  const handleTouchStart = useCallback(
    (e) => {
      if (!enabled || !needsPanning()) return;
      if (e.touches.length !== 1) return; // Only single touch for pan

      const touch = e.touches[0];
      const container = containerRef.current;
      if (!container) return;

      setIsPanning(true);
      setStartPos({
        x: touch.clientX,
        y: touch.clientY,
      });
      setScrollPos({
        x: container.scrollLeft,
        y: container.scrollTop,
      });
    },
    [enabled, needsPanning]
  );

  const handleTouchMove = useCallback(
    (e) => {
      if (!isPanning || !containerRef.current || e.touches.length !== 1) return;

      const touch = e.touches[0];
      const container = containerRef.current;
      const dx = touch.clientX - startPos.x;
      const dy = touch.clientY - startPos.y;

      container.scrollLeft = scrollPos.x - dx;
      container.scrollTop = scrollPos.y - dy;
    },
    [isPanning, startPos, scrollPos]
  );

  const handleTouchEnd = useCallback(() => {
    setIsPanning(false);
  }, []);

  // Keyboard navigation for scrolling (arrow keys)
  const handleKeyDown = useCallback(
    (e) => {
      if (!enabled || !containerRef.current) return;

      const container = containerRef.current;
      const scrollAmount = 50; // pixels to scroll per key press

      // Only handle arrow keys when document viewer is focused
      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        // Don't interfere if user is in an input field
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
          return;
        }

        e.preventDefault();

        switch (e.key) {
          case 'ArrowUp':
            container.scrollTop -= scrollAmount;
            break;
          case 'ArrowDown':
            container.scrollTop += scrollAmount;
            break;
          case 'ArrowLeft':
            container.scrollLeft -= scrollAmount;
            break;
          case 'ArrowRight':
            container.scrollLeft += scrollAmount;
            break;
        }
      }
    },
    [enabled]
  );

  // Update cursor based on zoom level, panning availability, and pan mode
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !enabled) return;

    if (needsPanning() && panModeActive) {
      container.style.cursor = isPanning ? 'grabbing' : 'grab';
    } else {
      container.style.cursor = 'default';
    }
  }, [zoom, enabled, isPanning, needsPanning, panModeActive]);

  // Add/remove global mouse event listeners
  useEffect(() => {
    if (!enabled) return;

    if (isPanning) {
      // Add global listeners when panning starts
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);

      // Prevent text selection during pan
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = '';
    };
  }, [enabled, isPanning, handleMouseMove, handleMouseUp]);

  return {
    containerRef,
    contentRef,
    isPanning,
    panModeActive,
    handlers: {
      onDoubleClick: handleDoubleClick,
      onMouseDown: handleMouseDown,
      onMouseLeave: handleMouseLeave,
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: handleTouchEnd,
      onKeyDown: handleKeyDown,
    },
  };
};
