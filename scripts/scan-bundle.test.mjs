import { describe, expect, it } from 'vitest';
import { scanText } from './scan-bundle.mjs';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

describe('bundle scanner', () => {
  it('flags secret-shaped strings', () => {
    expect(scanText('x="nvapi-' + 'A'.repeat(40) + '"')).toContain('NVIDIA key');
    expect(scanText('sb_' + 'secret_' + 'x'.repeat(30))).toContain('Supabase secret key'); // built at runtime: no key-shaped literal in git
    expect(scanText('-----BEGIN PRIVATE KEY-----')).toContain('Private key');
  });
  it('ignores the bare prefix that supabase-js contains', () => {
    expect(scanText('if (key.startsWith("sb_secret_")) throw')).toEqual([]);
  });
  it('flags an exact local secret value', () => {
    expect(
      scanText('blah plain-value-123456789 blah', [['MY_TOKEN', 'plain-value-123456789']]),
    ).toEqual(['value of MY_TOKEN']);
  });
  it('flags a service_role JWT but not an anon JWT', () => {
    const svc = `eyJhbGciOiJIUzI1NiJ9.${b64({ role: 'service_role' })}.sig_x`;
    const anon = `eyJhbGciOiJIUzI1NiJ9.${b64({ role: 'anon' })}.sig_x`;
    expect(scanText(svc)).toContain('Supabase service_role JWT');
    expect(scanText(anon)).toEqual([]);
  });
});
