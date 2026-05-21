#!/usr/bin/env node
/**
 * Fixes corrupted branchMap entries in .nyc_output files produced by
 * vite-plugin-istanbul. Some versions emit `locathons` or `loc\`tions`
 * instead of `locations`, causing `istanbul-lib-coverage` to crash during
 * the merge phase with "Cannot read properties of undefined (reading '0')".
 *
 * This script renames any array-valued key in a branchMap entry that is not
 * named `locations` to `locations`.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const NYC_OUTPUT_DIR = '.nyc_output';

if (!existsSync(NYC_OUTPUT_DIR)) {
  console.log('[coverage-normalize] .nyc_output not found — skipping.');
  process.exit(0);
}

let filesFixed = 0;
let entriesFixed = 0;

const files = readdirSync(NYC_OUTPUT_DIR).filter(f => f.endsWith('.json'));

for (const file of files) {
  const filePath = join(NYC_OUTPUT_DIR, file);
  let data;
  try {
    data = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    continue;
  }

  let fileModified = false;

  for (const cov of Object.values(data)) {
    if (!cov || typeof cov !== 'object' || !cov.branchMap) continue;

    for (const branch of Object.values(cov.branchMap)) {
      if (!branch || typeof branch !== 'object') continue;
      if (branch.locations !== undefined) continue;

      // Find the misnamed key whose value is an array (should be `locations`)
      const badKey = Object.keys(branch).find(
        k => k !== 'loc' && k !== 'type' && k !== 'line' && Array.isArray(branch[k])
      );
      if (!badKey) continue;

      branch.locations = branch[badKey];
      delete branch[badKey];
      fileModified = true;
      entriesFixed++;
    }
  }

  if (fileModified) {
    writeFileSync(filePath, JSON.stringify(data), 'utf8');
    filesFixed++;
  }
}

if (filesFixed > 0) {
  console.log(`[coverage-normalize] Fixed ${entriesFixed} branchMap entries in ${filesFixed} file(s).`);
} else {
  console.log('[coverage-normalize] No corrupted branchMap entries found.');
}
