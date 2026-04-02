import {
  IconBook2,
  IconBrain,
  IconBox,
  IconCpu,
  IconScan,
  IconActivity,
  IconSettings,
  IconSatellite,
  IconAtom,
} from '@tabler/icons-react';
import { Position } from '@xyflow/react';

export const BRANCH_HANDLE_POSITION_MAP = {
  right: Position.Right,
  left: Position.Left,
  top: Position.Top,
  bottom: Position.Bottom,
};

// Random fallback icons for nodes without a defined icon
export const FALLBACK_ICONS = [
  IconBox,
  IconCpu,
  IconBrain,
  IconScan,
  IconActivity,
  IconSettings,
  IconBook2,
  IconSatellite,
  IconAtom,
];

// Accent colors for icons - provides visual variety
export const ICON_ACCENTS = [
  '#4f7cff', // Blue
  '#8b5cf6', // Purple
  '#ec4899', // Pink
  '#f59e0b', // Amber
  '#10b981', // Emerald
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#6366f1', // Indigo
  '#14b8a6', // Teal
];

// Deterministic hash function with better distribution to avoid consecutive repeats
export const getHashedIconIndex = (str) => {
  if (!str) return 0;

  let hash = 5381; // Use DJB2 hash algorithm for better distribution
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) + hash + char; // hash * 33 + char
  }

  // Add some mixing to increase entropy
  hash = hash ^ (hash >>> 16);

  return Math.abs(hash) % FALLBACK_ICONS.length;
};

// Get hashed accent color index with different algorithm to ensure variety
export const getHashedAccentIndex = (str) => {
  if (!str) return 0;

  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 3) - hash + char) * 7; // Different algorithm
    hash |= 0; // force 32-bit signed int for consistent hashing
  }

  // Additional mixing
  hash = hash ^ (hash >>> 11);

  return Math.abs(hash) % ICON_ACCENTS.length;
};
