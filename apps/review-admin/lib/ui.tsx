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
