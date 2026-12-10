// Loads the local Supabase connection settings for integration tests and
// refuses to run against anything other than the isolated local stack.
//
// Create the settings file with:
//   supabase status -o env > .env.test.local
// (.env*.local is git-ignored.)

import { readFileSync } from 'node:fs';

export type LocalEnv = { url: string; anonKey: string };

const ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost']);

function parseEnvFile(path: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/.exec(line);
    if (match) values[match[1]] = match[2];
  }
  return values;
}

export function loadLocalEnv(): LocalEnv {
  const file = process.env.QA_ENV_FILE ?? '.env.test.local';
  const values = parseEnvFile(file);
  const url = values.API_URL;
  const anonKey = values.ANON_KEY ?? values.PUBLISHABLE_KEY;
  if (!url || !anonKey) {
    throw new Error(`ABORT: ${file} must define API_URL and ANON_KEY (run: supabase status -o env > ${file})`);
  }
  const host = new URL(url).hostname;
  if (!ALLOWED_HOSTS.has(host)) {
    throw new Error(`ABORT: integration tests may only target the local stack, got host "${host}"`);
  }
  return { url, anonKey };
}

// Synthetic seed accounts from supabase/seed.sql (local stack only).
export const SEED_PASSWORD = 'hoodwell-demo';
export const ACCOUNTS = {
  resident: 'sakin@hoodwell.test',
  emirganResident: 'emirgan@hoodwell.test',
  problemManager: 'sorun@hoodwell.test',
} as const;

// Smallest valid baseline JPEG (1×1 px); synthetic, contains no metadata.
export const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);
