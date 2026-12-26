'use client';

import { useState } from 'react';

import { API, supabase, useSession } from '../../lib/client';
import { Btn, box, c, Shell } from '../../lib/ui';

/**
 * Public account-deletion page (App Store and Google Play require one outside the app, §5.4).
 * Sign in with a one-time email link, type DELETE, and everything is removed: the sign-in
 * account, all your data, and your private files. Guests delete from Settings in the app.
 */
export default function DeleteAccount() {
  const { session, ready } = useSession();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [state, setState] = useState<'idle' | 'working' | 'done' | 'error'>('idle');

  if (!ready) return null;
  return (
    <Shell>
      <div style={{ maxWidth: 560, margin: '40px auto', display: 'grid', gap: 16 }}>
        <h1 style={{ margin: 0 }}>Delete your Tadabbur account</h1>
        <p>
          This permanently deletes your account, your reflections, journal, recitation history,
          circle posts and any voice notes. It cannot be undone. You can download a copy of your
          data first.
        </p>
        <p style={{ color: c.textMuted }}>
          Using Tadabbur as a guest? Delete from the app: Settings → Delete account.
        </p>

        {state === 'done' ? (
          <div style={{ ...box, borderColor: c.primary }}>
            ✓ Your account and data have been deleted.
          </div>
        ) : !session ? (
          <form
            style={{ ...box, display: 'grid', gap: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              const { error } = await supabase.auth.signInWithOtp({
                email,
                options: {
                  shouldCreateUser: false,
                  emailRedirectTo: `${window.location.origin}/delete-account`,
                },
              });
              setSent(!error);
              if (error) setState('error');
            }}
          >
            <label>
              Email on your account
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{
                  display: 'block',
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: 10,
                  marginTop: 4,
                  borderRadius: 8,
                  border: `1px solid ${c.border}`,
                  fontSize: 16,
                }}
              />
            </label>
            <Btn>Send me a sign-in link</Btn>
            {sent ? (
              <p style={{ margin: 0 }}>Check your email and open the link on this device.</p>
            ) : null}
            {state === 'error' ? (
              <p style={{ margin: 0, color: '#8E1B1B' }}>Something went wrong. Please try again.</p>
            ) : null}
          </form>
        ) : (
          <div style={{ ...box, display: 'grid', gap: 12 }}>
            <p style={{ margin: 0 }}>Signed in as {session.user.email}.</p>
            <Btn
              kind="secondary"
              onClick={async () => {
                const r = await fetch(`${API}/v1/me/export`, {
                  headers: { Authorization: `Bearer ${session.access_token}` },
                });
                const url = URL.createObjectURL(await r.blob());
                const a = document.createElement('a');
                a.href = url;
                a.download = 'tadabbur-export.json';
                a.click();
              }}
            >
              Download my data (JSON)
            </Btn>
            <label>
              Type <strong>DELETE</strong> to confirm
              <input
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                style={{
                  display: 'block',
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: 10,
                  marginTop: 4,
                  borderRadius: 8,
                  border: `1px solid ${c.border}`,
                  fontSize: 16,
                }}
              />
            </label>
            <Btn
              kind="danger"
              disabled={confirm !== 'DELETE' || state === 'working'}
              onClick={async () => {
                setState('working');
                const r = await fetch(`${API}/v1/me`, {
                  method: 'DELETE',
                  headers: { Authorization: `Bearer ${session.access_token}` },
                });
                if (r.status === 204) {
                  await supabase.auth.signOut({ scope: 'local' });
                  setState('done');
                } else setState('error');
              }}
            >
              Permanently delete my account
            </Btn>
            {state === 'error' ? (
              <p style={{ margin: 0, color: '#8E1B1B' }}>
                Deletion failed. Nothing was removed; please try again.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </Shell>
  );
}
