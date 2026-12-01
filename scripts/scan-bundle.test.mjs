import { describe, expect, it } from 'vitest';
import { scanText } from './scan-bundle.mjs';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

describe('bundle scanner', () => {
  it('flags secret-shaped strings', () => {
    expect(scanText('x="nvapi-' + 'A'.repeat(40) + '"')).toContain('NVIDIA key');
    expect(scanText('sb_secret_abc')).toContain('Supabase secret key');
    expect(scanText('-----BEGIN PRIVATE KEY-----')).toContain('Private key');
  });
  it('flags a service_role JWT but not an anon JWT', () => {
    const svc = `eyJhbGciOiJIUzI1NiJ9.${b64({ role: 'service_role' })}.sig_x`;
    const anon = `eyJhbGciOiJIUzI1NiJ9.${b64({ role: 'anon' })}.sig_x`;
    expect(scanText(svc)).toContain('Supabase service_role JWT');
    expect(scanText(anon)).toEqual([]);
  });
});
