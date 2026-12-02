'use client';

import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';

import { api, supabase, useSession } from '../../lib/client';
import { Btn, box, c, Shell } from '../../lib/ui';

interface Report {
  id: string;
  reflection_id: number | null;
  verse_key: string | null;
  version: number | null;
  layer: string | null;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
}

const REASONS: Record<string, string> = {
  inaccurate: 'Inaccurate',
  source: 'Source problem',
  offensive: 'Offensive',
  other: 'Other',
};
const TABS: [string, string][] = [
  ['Open', 'open,reviewing'],
  ['Closed', 'closed'],
];

export default function ReportsPage() {
  const { session, ready } = useSession();
  if (!ready) return null;
  if (!session)
    return (
      <Shell>
        <p>
          Please <a href="/">sign in</a> first.
        </p>
      </Shell>
    );
  return <Reports session={session} />;
}

/** What users flagged with "Report an issue" on a card (§12.5.4). Reporter identity is never shown. */
function Reports({ session }: { session: Session }) {
  const [tab, setTab] = useState(TABS[0]![1]);
  const [items, setItems] = useState<Report[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setItems(await api<Report[]>(`/v1/admin/reports?status=${tab}`, session));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [tab, session]);
  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: string) => {
    try {
      await api(`/v1/admin/reports/${id}/status`, session, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Shell
      right={
        <span style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <a href="/" style={{ color: c.primary, fontWeight: 600 }}>
            Review queue
          </a>
          <Btn kind="secondary" onClick={() => void supabase.auth.signOut()}>
            Sign out
          </Btn>
        </span>
      }
    >
      <h1 style={{ marginTop: 0 }}>User reports</h1>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }} role="tablist">
        {TABS.map(([label, value]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            style={{
              padding: '8px 14px',
              borderRadius: 999,
              border: `1px solid ${tab === value ? c.secondary : c.border}`,
              background: tab === value ? c.container : '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {tab === value ? '✓ ' : ''}
            {label}
          </button>
        ))}
      </div>
      {error ? <p style={{ color: '#8E1B1B' }}>{error}</p> : null}
      {items && items.length === 0 ? (
        <p style={{ color: c.textMuted }}>
          No reports here. When a user taps "Report an issue" on a card, it shows up on this page.
        </p>
      ) : null}
      <div style={{ display: 'grid', gap: 12 }}>
        {items?.map((r) => (
          <article key={r.id} style={{ ...box, display: 'grid', gap: 8 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <strong>
                ⚑ {REASONS[r.reason] ?? r.reason}
                {r.verse_key ? ` · ${r.verse_key}` : ''}
                {r.layer ? ` · ${r.layer} layer` : ''}
              </strong>
              <span style={{ color: c.textMuted, fontSize: 13 }}>
                {r.status} · {new Date(r.created_at).toLocaleString()}
              </span>
            </div>
            {r.details ? <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{r.details}</p> : null}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {r.verse_key && r.version ? (
                <a
                  href={`/review/${r.verse_key}/${r.version}`}
                  style={{ color: c.primary, fontWeight: 600, alignSelf: 'center' }}
                >
                  Open this card →
                </a>
              ) : null}
              {r.status === 'open' ? (
                <Btn kind="secondary" onClick={() => void setStatus(r.id, 'reviewing')}>
                  I'm looking at it
                </Btn>
              ) : null}
              {r.status !== 'closed' ? (
                <Btn onClick={() => void setStatus(r.id, 'closed')}>Close report</Btn>
              ) : (
                <Btn kind="secondary" onClick={() => void setStatus(r.id, 'open')}>
                  Reopen
                </Btn>
              )}
            </div>
          </article>
        ))}
      </div>
    </Shell>
  );
}
