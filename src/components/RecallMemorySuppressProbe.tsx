import { useMemo } from "react";

type RecallMemorySuppressProbeProps = {
  items?: string[];
  query?: string;
};

export function RecallMemorySuppressProbe({ items = [], query = "" }: RecallMemorySuppressProbeProps) {
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return items;
    }
    return items.filter((item) => item.toLowerCase().includes(needle));
  }, [items, query]);

  return (
    <ul className="recall-memory-suppress-probe">
      {visible.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
