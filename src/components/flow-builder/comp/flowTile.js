/**
 * Deterministic identity tile gradient for a flow.
 *
 * Each flow gets a stable gradient derived from its name so the grid reads as a
 * set of distinct objects rather than a wall of identical white rectangles.
 * Hues are constrained to the brand's indigo/violet/blue family so tiles stay
 * on-brand regardless of the flow name.
 */

// Curated brand-adjacent stops: indigo, violet, blue, cyan, teal, slate-blue.
const FLOW_TILE_GRADIENTS = [
  { from: 'oklch(0.62 0.19 269)', to: 'oklch(0.50 0.24 274)' },
  { from: 'oklch(0.62 0.20 292)', to: 'oklch(0.50 0.24 300)' },
  { from: 'oklch(0.64 0.16 240)', to: 'oklch(0.52 0.20 252)' },
  { from: 'oklch(0.68 0.13 215)', to: 'oklch(0.55 0.15 230)' },
  { from: 'oklch(0.68 0.14 175)', to: 'oklch(0.55 0.13 190)' },
  { from: 'oklch(0.60 0.12 260)', to: 'oklch(0.47 0.15 265)' },
];

// FNV-1a + final avalanche mix — stable across renders/sessions, well-distributed.
function hashString(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value[index].codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822519);
  hash ^= hash >>> 13;
  return hash >>> 0;
}

/**
 * @param {string} name - the flow name (falls back to a neutral tile when empty)
 * @returns {{ from: string, to: string }} gradient stops as oklch() strings
 */
export function flowTileGradient(name) {
  const key = String(name || '');
  if (!key) {
    return FLOW_TILE_GRADIENTS[0];
  }
  return FLOW_TILE_GRADIENTS[hashString(key) % FLOW_TILE_GRADIENTS.length];
}
