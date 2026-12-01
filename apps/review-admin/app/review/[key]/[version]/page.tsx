'use client';

import type { Session } from '@supabase/supabase-js';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { api, useSession } from '../../../../lib/client';
import { Btn, box, c, Shell, Status } from '../../../../lib/ui';

interface Passage {
  id: number;
  source_name: string;
  source_type: string;
  licence_status: string;
  attribution: string;
  ref: string | null;
  grading: string | null;
  text: string;
}
interface Layer {
  id: number;
  layer: string;
  status: string;
  review_comment: string | null;
  extra: Record<string, unknown>;
  sentences: { index: number; text: string; passage_ids: number[] }[];
}
interface Issue {
  code: string;
  message: string;
  sentence_id: string | null;
  severity: 'error' | 'warning';
}
interface Detail {
  verse_key: string;
  text_uthmani: string;
  translation: string | null;
  version: number;
  is_sample: boolean;
  model_id: string | null;
  auto_check: { passed: boolean; issues: Issue[] } | null;
  layers: Layer[];
  passages: Passage[];
  history: { reflection_id: number; status: string; changed_at: string }[];
}

const LAYER_NAMES: Record<string, string> = {
  meaning: 'Meaning',
  context: 'Context',
  lessons: 'Lessons',
  action: 'Live it (action)',
  teach: 'Teach a child',
};

/** Draft, its citations and the source passages side by side (§6 Admin). */
export default function ReviewPage() {
  const { session, ready } = useSession();
  const params = useParams<{ key: string; version: string }>();
  if (!ready) return null;
  if (!session) {
    return (
      <Shell>
        <p>
          Please <a href="/">sign in</a>.
        </p>
      </Shell>
    );
  }
  return (
    <Review
      session={session}
      verseKey={decodeURIComponent(params.key)}
      version={Number(params.version)}
    />
  );
}

function Review({
  session,
  verseKey,
  version,
}: {
  session: Session;
  verseKey: string;
  version: number;
}) {
  const [d, setD] = useState<Detail | null>(null);
  const [focus, setFocus] = useState<number[]>([]);
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState<Record<number, string[]>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setD(await api<Detail>(`/v1/admin/drafts/${verseKey}/${version}`, session));
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [session, verseKey, version]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (path: string, body: object = {}) => {
    try {
      const r = await api<{ status: string }>(path, session, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setMsg(`Done: ${r.status}`);
      await load();
    } catch (e) {
      setMsg(`⚠ ${(e as Error).message}`);
    }
  };

  if (!d) return <Shell>{msg ?? 'Loading…'}</Shell>;
  const byId = new Map(d.passages.map((p) => [p.id, p]));
  const statuses = new Set(d.layers.map((l) => l.status));
  const issuesFor = (layer: string, i: number) =>
    (d.auto_check?.issues ?? []).filter(
      (x) =>
        x.sentence_id &&
        sentenceLayer(x.sentence_id) === layer &&
        sentenceIndex(x.sentence_id) === i,
    );

  return (
    <Shell right={<a href="/">← Queue</a>}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 16,
          alignItems: 'baseline',
        }}
      >
        <h1 style={{ margin: 0 }}>
          {d.verse_key} · v{d.version}
        </h1>
        <span style={{ color: c.textMuted, fontSize: 13 }}>{d.model_id}</span>
      </div>
      {d.is_sample ? (
        <p style={{ ...box, background: c.container, marginTop: 12 }}>
          ⚠ SAMPLE draft made from development passages (no licensed tafsir yet). It can be
          published only in mock mode.
        </p>
      ) : null}
      <div style={{ ...box, marginTop: 12 }}>
        <p
          dir="rtl"
          lang="ar"
          style={{
            fontSize: 30,
            lineHeight: 1.9,
            margin: 0,
            fontFamily: '"Amiri Quran", "Noto Naskh Arabic", serif',
          }}
        >
          {d.text_uthmani}
        </p>
        <p style={{ margin: '8px 0 0' }}>{d.translation}</p>
      </div>

      {d.auto_check && d.auto_check.issues.length ? (
        <div
          style={{ ...box, marginTop: 12, borderColor: d.auto_check.passed ? c.border : '#C24' }}
        >
          <strong>
            {d.auto_check.passed
              ? '✓ Automatic checks passed with warnings'
              : '⚑ Automatic checks flagged this draft'}
          </strong>
          <ul style={{ margin: '8px 0 0' }}>
            {d.auto_check.issues.map((x, i) => (
              <li key={i}>
                {x.severity === 'error' ? '⚑' : '△'} <code>{x.code}</code>{' '}
                {x.sentence_id ? `(${x.sentence_id})` : ''}: {x.message}
              </li>
            ))}
          </ul>
        </div>
      ) : d.auto_check ? (
        <p style={{ color: c.textMuted }}>✓ Automatic checks passed.</p>
      ) : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)',
          gap: 20,
          marginTop: 16,
        }}
      >
        <section style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          {d.layers.map((l) => (
            <div key={l.id} style={box}>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <h2 style={{ margin: 0, fontSize: 17 }}>{LAYER_NAMES[l.layer] ?? l.layer}</h2>
                <Status value={l.status} />
              </div>
              {l.layer === 'context' ? (
                <p style={{ color: c.textMuted, fontSize: 14 }}>
                  Period: {String(l.extra.period ?? '—')} · Occasion:{' '}
                  {l.extra.occasion
                    ? `${String(l.extra.occasion)} (${String(l.extra.occasion_grading ?? 'no grading')})`
                    : 'none reported'}
                </p>
              ) : null}
              {editing[l.id] ? (
                <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                  {editing[l.id]!.map((t, i) => (
                    <textarea
                      key={i}
                      value={t}
                      rows={2}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          [l.id]: editing[l.id]!.map((x, j) => (j === i ? e.target.value : x)),
                        })
                      }
                      style={{
                        width: '100%',
                        padding: 8,
                        fontSize: 15,
                        borderRadius: 8,
                        border: `1px solid ${c.border}`,
                      }}
                    />
                  ))}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Btn
                      onClick={async () => {
                        await act(`/v1/admin/reflections/${l.id}/edit`, {
                          sentences: editing[l.id],
                          comment: comment || null,
                        });
                        const next = { ...editing };
                        delete next[l.id];
                        setEditing(next);
                      }}
                    >
                      Save edit
                    </Btn>
                    <Btn
                      kind="secondary"
                      onClick={() => {
                        const next = { ...editing };
                        delete next[l.id];
                        setEditing(next);
                      }}
                    >
                      Cancel
                    </Btn>
                  </div>
                  <p style={{ color: c.textMuted, fontSize: 13, margin: 0 }}>
                    Each sentence keeps its citations, so the number of sentences can't change.
                  </p>
                </div>
              ) : (
                <ol style={{ paddingLeft: 20, margin: '8px 0 0', display: 'grid', gap: 8 }}>
                  {l.sentences.map((s) => (
                    <li key={s.index}>
                      {s.text}{' '}
                      {s.passage_ids.map((pid) => (
                        <button
                          key={pid}
                          onClick={() => setFocus([pid])}
                          aria-label={`Show source passage ${pid}`}
                          style={{
                            border: 0,
                            background: c.container,
                            borderRadius: 6,
                            padding: '0 6px',
                            cursor: 'pointer',
                            fontSize: 13,
                          }}
                        >
                          [{pid}]
                        </button>
                      ))}
                      {s.passage_ids.length === 0 ? (
                        <span style={{ color: '#C24' }}> ⚑ no citation</span>
                      ) : null}
                      {issuesFor(l.layer, s.index).map((x, i) => (
                        <div key={i} style={{ color: '#8E1B1B', fontSize: 13 }}>
                          ⚑ {x.code}: {x.message}
                        </div>
                      ))}
                    </li>
                  ))}
                </ol>
              )}
              {!editing[l.id] &&
              ['draft_ai', 'auto_checked', 'in_review', 'approved'].includes(l.status) ? (
                <button
                  onClick={() => setEditing({ ...editing, [l.id]: l.sentences.map((s) => s.text) })}
                  style={{
                    marginTop: 8,
                    border: 0,
                    background: 'none',
                    color: c.primary,
                    cursor: 'pointer',
                    padding: 0,
                    minHeight: 32,
                  }}
                >
                  ✎ Edit wording
                </button>
              ) : null}
              {l.review_comment ? (
                <p style={{ color: c.textMuted, fontSize: 13 }}>Comment: {l.review_comment}</p>
              ) : null}
            </div>
          ))}
        </section>

        <aside
          style={{ display: 'grid', gap: 12, alignContent: 'start', position: 'sticky', top: 16 }}
        >
          <h2 style={{ margin: 0, fontSize: 17 }}>Source passages</h2>
          {d.passages.map((p) => (
            <div
              key={p.id}
              id={`p${p.id}`}
              style={{
                ...box,
                outline: focus.includes(p.id) ? `3px solid ${c.secondary}` : 'none',
              }}
            >
              <div style={{ fontSize: 13, color: c.textMuted }}>
                [{p.id}] {p.source_name} · {p.source_type} · licence: {p.licence_status}
                {p.grading ? ` · grading: ${p.grading}` : ''}
              </div>
              <p style={{ margin: '6px 0' }}>{p.text}</p>
              <div style={{ fontSize: 12, color: c.textMuted }}>{p.attribution}</div>
            </div>
          ))}
          {byId.size === 0 ? <p style={{ color: c.textMuted }}>No passages cited.</p> : null}

          <div style={{ ...box, display: 'grid', gap: 8 }}>
            <label htmlFor="comment" style={{ fontWeight: 600 }}>
              Reviewer comment
            </label>
            <textarea
              id="comment"
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Required to reject, or to approve a flagged draft"
              style={{
                width: '100%',
                padding: 8,
                borderRadius: 8,
                border: `1px solid ${c.border}`,
              }}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Btn
                disabled={
                  ![...statuses].some((s) => ['draft_ai', 'auto_checked', 'in_review'].includes(s))
                }
                onClick={() =>
                  void act(`/v1/admin/cards/${d.verse_key}/${d.version}/approve`, {
                    comment: comment || null,
                  })
                }
              >
                ✔ Approve card
              </Btn>
              <Btn
                kind="secondary"
                disabled={
                  ![...statuses].every((s) => s === 'approved' || s === 'published') ||
                  (statuses.has('published') && statuses.size === 1)
                }
                onClick={() => void act(`/v1/admin/cards/${d.verse_key}/${d.version}/publish`)}
              >
                ● Publish
              </Btn>
              <Btn
                kind="danger"
                onClick={() =>
                  void act(`/v1/admin/cards/${d.verse_key}/${d.version}/reject`, {
                    comment: comment || null,
                  })
                }
              >
                ✕ Reject
              </Btn>
            </div>
            {msg ? <p style={{ margin: 0 }}>{msg}</p> : null}
          </div>

          <details style={box}>
            <summary>History ({d.history.length})</summary>
            <ul style={{ fontSize: 13 }}>
              {d.history.map((h, i) => (
                <li key={i}>
                  #{h.reflection_id} → {h.status} · {new Date(h.changed_at).toLocaleString()}
                </li>
              ))}
            </ul>
          </details>
        </aside>
      </div>
    </Shell>
  );
}

const LAYER_OF: Record<string, string> = {
  meaning_summary: 'meaning',
  'context.scene': 'context',
  'context.occasion': 'context',
  action: 'action',
  teach_child: 'teach',
};
const sentenceLayer = (sid: string) =>
  sid.startsWith('lessons.') ? 'lessons' : (LAYER_OF[sid] ?? '');
const sentenceIndex = (sid: string) =>
  sid.startsWith('lessons.') ? Number(sid.split('.')[1]) : sid === 'context.occasion' ? 1 : 0;
