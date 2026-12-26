'use client';

import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';

import { api, supabase, useGoogleEnabled, useSession } from '../lib/client';
import { Btn, box, c, GoogleBtn, Shell, Status } from '../lib/ui';

interface QueueItem {
  verse_key: string;
  surah_name: string;
  language: string;
  version: number;
  status: string;
  is_sample: boolean;
  issues: number;
  model_id: string | null;
  updated_at: string;
}

export default function Home() {
  const { session, ready } = useSession();
  if (!ready) return null;
  if (!session) return <SignIn />;
  return <Queue session={session} />;
}

/** What went wrong with a sign-in email, in words the person can act on. */
function sendProblem(error: { code?: string; message: string }): string {
  switch (error.code) {
    case 'over_email_send_rate_limit': {
      const wait = /after (\d+) second/.exec(error.message)?.[1];
      return wait
        ? `We just emailed you a link. Check your inbox and spam. You can ask for another in ${wait} seconds.`
        : 'Too many emails were requested. Please try again in an hour.';
    }
    case 'otp_disabled': // Supabase's answer when the address has no account
      return 'No reviewer account for this email. Check the spelling.';
    default:
      return 'We could not send the email. Please try again, or tell the Tadabbur team.';
  }
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const google = useGoogleEnabled();
  const sendLink = async () => {
    // Existing reviewer accounts only: reviewers are added by the product owner.
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      // The email holds a sign-in link back to this site (and a code once custom SMTP
      // lets us edit the template), so both paths work.
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    });
    setMsg(error ? sendProblem(error) : null);
    if (!error) setSent(true);
  };
  useEffect(() => {
    // Google or an expired email link sends people back with the reason in the address.
    if (/[#?&]error=/.test(window.location.hash + window.location.search)) {
      setMsg('That sign-in did not finish. Please try again.');
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);
  return (
    <Shell>
      <form
        style={{ ...box, maxWidth: 380, margin: '80px auto', display: 'grid', gap: 12 }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!sent) {
            await sendLink();
          } else {
            const { error } = await supabase.auth.verifyOtp({
              email: email.trim(),
              token: code.trim(),
              type: 'email',
            });
            setMsg(error ? 'That code did not work. Check it or send a new one.' : null);
          }
        }}
      >
        <h1 style={{ margin: 0, fontSize: 22 }}>Reviewer sign-in</h1>
        {google ? (
          <>
            <GoogleBtn
              onClick={async () => {
                const { error } = await supabase.auth.signInWithOAuth({
                  provider: 'google',
                  options: {
                    redirectTo: window.location.origin,
                    queryParams: { prompt: 'select_account' }, // many people have two accounts
                  },
                });
                if (error) setMsg('Google sign-in could not start. Please try again.');
              }}
            />
            <p style={{ margin: 0, textAlign: 'center', color: c.textMuted, fontSize: 13 }}>
              or use your email
            </p>
          </>
        ) : null}
        <label>
          Email
          <input
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setSent(false);
            }}
            type="email"
            autoComplete="email"
            required
            style={input}
          />
        </label>
        {sent ? (
          <>
            <p style={{ margin: 0 }}>
              We sent the email. Open the newest one (check spam too) and tap{' '}
              <strong>Sign in</strong>. If it shows a 6-digit code instead, type it here.
            </p>
            <label>
              6-digit code (if your email has one)
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                style={{ ...input, letterSpacing: 6, fontSize: 20 }}
              />
            </label>
          </>
        ) : null}
        {msg ? <p style={{ color: '#8E1B1B', margin: 0 }}>{msg}</p> : null}
        <Btn>{sent ? 'Sign in with code' : 'Email me a sign-in link'}</Btn>
        {sent ? (
          <button
            type="button"
            onClick={() => void sendLink()}
            style={{
              minHeight: 44,
              border: 0,
              background: 'none',
              color: c.text,
              textDecoration: 'underline',
              fontSize: 15,
              cursor: 'pointer',
            }}
          >
            Send a new link
          </button>
        ) : null}
        <p style={{ color: c.textMuted, fontSize: 13, margin: 0 }}>
          Only reviewers added by the Tadabbur team can sign in.
        </p>
      </form>
    </Shell>
  );
}

const input = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: 10,
  marginTop: 4,
  borderRadius: 8,
  border: `1px solid ${c.border}`,
  fontSize: 16,
} as const;

const FILTERS: [string, string][] = [
  ['To review', 'auto_checked,draft_ai,in_review'],
  ['Approved', 'approved'],
  ['Published', 'published'],
  ['Rejected', 'rejected'],
];

function Queue({ session }: { session: Session }) {
  const [filter, setFilter] = useState(FILTERS[0]![1]);
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [surah, setSurah] = useState('all');
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setItems(await api<QueueItem[]>(`/v1/admin/review-queue?status=${filter}`, session));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [filter, session]);
  useEffect(() => {
    void load();
  }, [load]);
  const shown = (items ?? []).filter((q) => surah === 'all' || q.surah_name === surah);
  // Surahs in mushaf order (the API returns items sorted by surah, then ayah).
  const surahCounts = [
    ...(items ?? []).reduce(
      (m, q) => m.set(q.surah_name, (m.get(q.surah_name) ?? 0) + 1),
      new Map<string, number>(),
    ),
  ];

  return (
    <Shell
      right={
        <span style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <a href="/reports" style={{ color: c.primary, fontWeight: 600 }}>
            User reports
          </a>
          <span style={{ color: c.textMuted }}>{session.user.email}</span>
          <Btn kind="secondary" onClick={() => void supabase.auth.signOut()}>
            Sign out
          </Btn>
        </span>
      }
    >
      <h1 style={{ marginTop: 0 }}>Review queue</h1>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }} role="tablist">
        {FILTERS.map(([label, value]) => (
          <button
            key={value}
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            style={{
              padding: '8px 14px',
              borderRadius: 999,
              border: `1px solid ${filter === value ? c.secondary : c.border}`,
              background: filter === value ? c.container : '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {filter === value ? '✓ ' : ''}
            {label}
          </button>
        ))}
      </div>
      {error === 'reviewer or editor role required' ? (
        <p style={{ ...box, borderColor: '#8E1B1B' }}>
          <strong>{session.user.email}</strong> is not a reviewer account. Sign out, then sign in
          with the email address you gave the Tadabbur team.
        </p>
      ) : error ? (
        <p style={{ color: '#8E1B1B' }}>{error}</p>
      ) : null}
      {items && items.length > 0 ? (
        <div
          style={{
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            marginBottom: 12,
            flexWrap: 'wrap',
          }}
        >
          <strong>
            {shown.length} card{shown.length === 1 ? '' : 's'}
            {surah !== 'all' ? ` in ${surah}` : ''}
          </strong>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            Surah
            <select
              value={surah}
              onChange={(e) => setSurah(e.target.value)}
              style={{ padding: 8, borderRadius: 8, border: `1px solid ${c.border}`, fontSize: 15 }}
            >
              <option value="all">All surahs ({items.length})</option>
              {surahCounts.map(([name, n]) => (
                <option key={name} value={name}>
                  {name} ({n})
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      {items && items.length === 0 ? <p style={{ color: c.textMuted }}>Nothing here.</p> : null}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
        <thead>
          <tr style={{ textAlign: 'left', color: c.textMuted }}>
            {['Ayah', 'Version', 'Status', 'Checks', 'Model', 'Updated'].map((h) => (
              <th key={h} style={{ padding: 8, borderBottom: `1px solid ${c.border}` }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((q) => (
            <tr
              key={`${q.verse_key}-${q.version}-${q.language}`}
              style={{ borderBottom: `1px solid ${c.border}` }}
            >
              <td style={{ padding: 8 }}>
                <a
                  href={`/review/${q.verse_key}/${q.version}`}
                  style={{ color: c.primary, fontWeight: 600 }}
                >
                  {q.surah_name} {q.verse_key}
                </a>{' '}
                {q.is_sample ? (
                  <span style={{ fontSize: 12, color: c.textMuted }}>⚠ SAMPLE</span>
                ) : null}
              </td>
              <td style={{ padding: 8 }}>v{q.version}</td>
              <td style={{ padding: 8 }}>
                <Status value={q.status} />
              </td>
              <td style={{ padding: 8 }}>
                {q.issues ? `⚑ ${q.issues} issue${q.issues > 1 ? 's' : ''}` : '✓ clean'}
              </td>
              <td style={{ padding: 8, color: c.textMuted, fontSize: 13 }}>{q.model_id}</td>
              <td style={{ padding: 8, color: c.textMuted, fontSize: 13 }}>
                {new Date(q.updated_at).toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Shell>
  );
}
