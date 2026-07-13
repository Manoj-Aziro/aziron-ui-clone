import { useMemo, useId } from 'react';
import { hierarchy, treemap } from 'd3-hierarchy';

const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];

export default function TreemapWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const nameKey = cfg.nameKey || 'name';
  const valueKey = cfg.valueKey || 'value';
  const groupKey = cfg.groupKey;
  const data = Array.isArray(rows) ? rows : widget.data || [];
  const uid = useId();

  const leaves = useMemo(() => {
    const items = (Array.isArray(data) ? data : [])
      .map((d) => {
        const value = Number(d?.[valueKey]);
        return {
          name: d?.[nameKey],
          value: Number.isFinite(value) && value > 0 ? value : 0,
          group: groupKey ? d?.[groupKey] : undefined,
        };
      })
      .filter((d) => d.value > 0);

    if (!items.length) return [];

    const groups = [];
    for (const d of items) {
      const g = d.group == null ? '' : String(d.group);
      if (!groups.includes(g)) groups.push(g);
    }
    const colorByGroup = (g) => PALETTE[groups.indexOf(g) % PALETTE.length];

    const W = 640;
    const H = 320;
    const m = { top: 4, right: 4, bottom: 4, left: 4 };
    const iw = W - m.left - m.right;
    const ih = H - m.top - m.bottom;

    const root = hierarchy({ children: items })
      .sum((d) => d.value || 0)
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    treemap().size([iw, ih]).padding(2).round(true)(root);

    const sortedForValue = [...root.leaves()].sort((a, b) => (b.value || 0) - (a.value || 0));

    return root.leaves().map((leaf, i) => {
      const fill = groupKey
        ? colorByGroup(leaf.data.group == null ? '' : String(leaf.data.group))
        : PALETTE[sortedForValue.indexOf(leaf) % PALETTE.length];
      return {
        key: i,
        x: leaf.x0 + m.left,
        y: leaf.y0 + m.top,
        w: Math.max(0, leaf.x1 - leaf.x0),
        h: Math.max(0, leaf.y1 - leaf.y0),
        name: leaf.data.name == null ? '' : String(leaf.data.name),
        value: leaf.value || 0,
        fill,
      };
    });
  }, [data, nameKey, valueKey, groupKey]);

  if (!leaves.length) {
    return (
      <div className="flex h-full min-h-[12rem] w-full items-center justify-center text-sm text-slate-400">
        No data
      </div>
    );
  }

  const W = 640;
  const H = 320;
  const fmt = (n) => (Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ height: 'auto', display: 'block' }}
      role="img"
    >
      {leaves.map((leaf) => {
        const showLabel = leaf.w > 40 && leaf.h > 24;
        const clipId = `${uid}-clip-${leaf.key}`;
        return (
          <g key={leaf.key} transform={`translate(${leaf.x},${leaf.y})`}>
            <rect
              width={leaf.w}
              height={leaf.h}
              rx={3}
              fill={leaf.fill}
              fillOpacity={0.9}
              stroke="#ffffff"
              strokeWidth={1}
            >
              <title>{`${leaf.name}: ${leaf.value}`}</title>
            </rect>
            {showLabel ? (
              <g clipPath={`url(#${clipId})`}>
                <clipPath id={clipId}>
                  <rect width={leaf.w} height={leaf.h} rx={3} />
                </clipPath>
                <text
                  x={6}
                  y={16}
                  fontSize="12"
                  fontWeight={600}
                  fill="#ffffff"
                  style={{ pointerEvents: 'none' }}
                >
                  {leaf.name}
                </text>
                <text
                  x={6}
                  y={31}
                  fontSize="10"
                  fill="#ffffff"
                  fillOpacity={0.8}
                  style={{ pointerEvents: 'none' }}
                >
                  {fmt(leaf.value)}
                </text>
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
