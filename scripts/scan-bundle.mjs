#!/usr/bin/env node
// CI bundle scan (CLAUDE.md §5.1): fail if the exported app bundle contains anything secret-shaped.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'apps/mobile/dist';
// Google OAuth client IDs (public) may be allow-listed here explicitly.
const ALLOWED_AIZA = new Set([]);

const RULES = [
  ['NVIDIA key', /nvapi-[A-Za-z0-9_-]{10,}/g],
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/g],
  // A real key has ~30 characters after the prefix. supabase-js itself contains the bare prefix
  // (it refuses secret keys), so the prefix alone is not a finding.
  ['Supabase secret key', /sb_secret_[A-Za-z0-9_-]{20,}/g],
  ['Hugging Face token', /\bhf_[A-Za-z0-9]{20,}/g],
  ['OpenAI-style key', /\bsk-[A-Za-z0-9_-]{20,}/g],
  ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
];
const JWT = /eyJ[A-Za-z0-9_-]+\.(eyJ[A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

/**
 * Actual secret values from local, git-ignored .env files (developer machines only; CI has none).
 * Catches a real key even if it doesn't match any pattern above.
 */
export function localSecrets(files) {
  const out = [];
  for (const f of files) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD)[A-Z0-9_]*)\s*=\s*([^\s#]+)/);
      if (m && m[3].length >= 16 && !m[1].includes('ANON') && !m[1].includes('PUBLISHABLE'))
        out.push([m[1], m[3]]);
    }
  }
  return out;
}

export function scanText(text, secrets = []) {
  const hits = [];
  for (const [name, value] of secrets) if (text.includes(value)) hits.push(`value of ${name}`);
  for (const [label, re] of RULES) {
    for (const m of text.matchAll(re)) {
      if (label === 'Google API key' && ALLOWED_AIZA.has(m[0])) continue;
      hits.push(label);
    }
  }
  for (const m of text.matchAll(JWT)) {
    try {
      const payload = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
      if (payload.role === 'service_role') hits.push('Supabase service_role JWT');
    } catch {
      /* not a JWT */
    }
  }
  return hits;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let failures = 0;
  const secrets = localSecrets(
    ['api', 'reflection', 'speech', 'jobs'].map((s) => `services/${s}/.env`).concat(['.env']),
  );
  for (const file of walk(root)) {
    const hits = scanText(readFileSync(file, 'latin1'), secrets);
    for (const h of hits) {
      console.error(`✗ ${h} found in ${file}`);
      failures++;
    }
  }
  if (failures) process.exit(1);
  console.log(`✓ bundle scan clean (${root}; ${secrets.length} local secret values checked)`);
}
