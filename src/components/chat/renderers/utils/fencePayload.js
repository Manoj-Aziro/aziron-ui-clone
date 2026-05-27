import * as v from 'valibot';
import { jsonrepair } from 'jsonrepair';

import { getFenceRenderer } from '../registry/fenceRenderers';

const FENCE_BLOCK_START_REGEX = /^```[a-z0-9:_-]*\s*/i;
const FENCE_BLOCK_END_REGEX = /\s*```\s*$/;
const TRAILING_SEMICOLON_REGEX = /;+\s*$/;

const parseJson = (value) => {
  try {
    return { success: true, data: JSON.parse(value) };
  } catch {
    return { success: false, data: null };
  }
};

const stripFenceMarkers = (value) =>
  value.replace(FENCE_BLOCK_START_REGEX, '').replace(FENCE_BLOCK_END_REGEX, '').trim();

const stripTrailingSemicolons = (value) => value.replace(TRAILING_SEMICOLON_REGEX, '');

const repairJson = (value) => {
  try {
    return jsonrepair(value);
  } catch {
    return null;
  }
};

const generateRepairCandidates = (rawCode) => {
  // debugger;

  const normalized = rawCode.trim();
  const noFence = stripFenceMarkers(normalized);
  const noSemicolon = stripTrailingSemicolons(noFence);
  const repaired = repairJson(noSemicolon);

  return [normalized, noFence, noSemicolon, repaired].filter(
    (candidate, index, array) =>
      typeof candidate === 'string' &&
      candidate.length > 0 &&
      array.findIndex((entry) => entry === candidate) === index
  );
};

export const tryParseFencePayload = (rawCode) => {
  if (typeof rawCode !== 'string') {
    return { success: false, data: null };
  }

  if (!rawCode.trim()) {
    return { success: false, data: null };
  }

  const candidates = generateRepairCandidates(rawCode);
  for (const candidate of candidates) {
    const parsed = parseJson(candidate);
    if (parsed.success) {
      return parsed;
    }
  }

  return { success: false, data: null };
};

export const validateFencePayload = (type, payload) => {
  const renderer = getFenceRenderer(type);
  if (!renderer?.schema) {
    return { success: false, output: null };
  }

  const result = v.safeParse(renderer.schema, payload);
  if (!result.success) {
    return { success: false, output: null };
  }

  return { success: true, output: result.output };
};
