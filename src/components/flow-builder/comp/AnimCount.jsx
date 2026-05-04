import { useEffect, useState } from 'react';

export function AnimCount({ to, className = '' }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    let start = null;
    const raf = window.requestAnimationFrame(function step(ts) {
      if (!start) {
        start = ts;
      }
      const progress = Math.min((ts - start) / 700, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(ease * to));
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    });

    return () => window.cancelAnimationFrame(raf);
  }, [to]);

  return <span className={className}>{val}</span>;
}
