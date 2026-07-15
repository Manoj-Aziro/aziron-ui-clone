import { useMemo } from "react";

export function DurationBadge({ seconds, label }) {
  const text = useMemo(() => {
    if (typeof seconds !== "number" || Number.isNaN(seconds) || seconds < 0) {
      return "—";
    }
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  }, [seconds]);

  return (
    <span className="duration-badge" title={label || "Elapsed time"}>
      {text}
    </span>
  );
}
