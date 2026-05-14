// @ts-check
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Reads the JWT token from the saved Playwright auth state (avoids page navigation). */
export function readAuthToken() {
  try {
    const { origins = [] } = JSON.parse(
      readFileSync(path.join(__dirname, '../.auth/user.json'), 'utf-8')
    );
    for (const { localStorage: ls = [] } of origins) {
      for (const { name, value } of ls) {
        if (name === 'aziron-auth') return JSON.parse(value).token ?? null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export const BACKEND_BASE_URL = (
  process.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080'
).replace(/\/+$/, '');
