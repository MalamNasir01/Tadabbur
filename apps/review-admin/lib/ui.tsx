import { colors } from '@tadabbur/design-tokens';
import type { CSSProperties, ReactNode } from 'react';

export const c = colors.light;

export const box: CSSProperties = {
  background: c.surface,
  border: `1px solid ${c.border}`,
  borderRadius: 12,
  padding: 16,
};

export function Shell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', background: c.background, color: c.text }}>
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '12px 24px',
          borderBottom: `1px solid ${c.border}`,
        }}
      >
        <a
          href="/"
          style={{
            color: c.primary,
            fontWeight: 700,
            textDecoration: 'none',
            fontSize: 18,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <img src="/logo.svg" alt="" width={36} height={36} style={{ borderRadius: 8 }} />
          Tadabbur · Scholar Review
        </a>
        {right}
      </header>
      <main style={{ padding: 24, maxWidth: 1280, margin: '0 auto' }}>{children}</main>
    </div>
  );
}

const STATUS: Record<string, { icon: string; bg: string }> = {
  auto_checked: { icon: '✓', bg: '#E8EDDC' },
  draft_ai: { icon: '⚑', bg: '#FCE4E4' },
  in_review: { icon: '✎', bg: '#E5ECF8' },
  approved: { icon: '✔', bg: '#DDEFE3' },
  published: { icon: '●', bg: '#D3E8D9' },
  rejected: { icon: '✕', bg: '#EEE' },
};

/** Status shown with an icon and words, never colour alone. */
export function Status({ value }: { value: string }) {
  const s = STATUS[value] ?? { icon: '•', bg: '#EEE' };
  const label = value === 'draft_ai' ? 'flagged by checks' : value.replace('_', ' ');
  return (
    <span
      style={{
        background: s.bg,
        borderRadius: 999,
        padding: '2px 10px',
        fontSize: 13,
        whiteSpace: 'nowrap',
      }}
    >
      {s.icon} {label}
    </span>
  );
}

export function Btn({
  children,
  onClick,
  kind = 'primary',
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}) {
  const bg = kind === 'primary' ? c.primary : kind === 'danger' ? '#8E1B1B' : c.container;
  const fg = kind === 'secondary' ? c.onContainer : '#fff';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        background: bg,
        color: fg,
        border: 0,
        borderRadius: 8,
        padding: '10px 16px',
        fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        minHeight: 44,
      }}
    >
      {children}
    </button>
  );
}

/** Google's own button style: white, its four-colour mark, "Continue with Google". */
export function GoogleBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        minHeight: 44,
        background: '#FFFFFF',
        color: '#1F1F1F',
        border: '1px solid #747775',
        borderRadius: 8,
        fontSize: 15,
        fontWeight: 600,
        cursor: 'pointer',
      }}
    >
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      Continue with Google
    </button>
  );
}
