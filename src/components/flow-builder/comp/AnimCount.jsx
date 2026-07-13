import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';

export function AnimCount({ to, className = '' }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    let start = null;
    const raf = globalThis.requestAnimationFrame(function step(ts) {
      if (!start) {
        start = ts;
      }
      const progress = Math.min((ts - start) / 700, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(ease * to));
      if (progress < 1) {
        globalThis.requestAnimationFrame(step);
      }
    });

    return () => globalThis.cancelAnimationFrame(raf);
  }, [to]);

  return <span className={className}>{val}</span>;
}

AnimCount.propTypes = {
  to: PropTypes.number.isRequired,
  className: PropTypes.string,
};
