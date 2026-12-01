import { colors } from '@tadabbur/design-tokens';

// Scholar review app. Sign-in (Supabase Auth, reviewer/editor role) and the review queue arrive in M2.
export default function Home() {
  const c = colors.light;
  return (
    <main style={{ padding: 32, color: c.text, background: c.background, minHeight: '100vh' }}>
      <h1 style={{ color: c.primary }}>Tadabbur — Scholar Review</h1>
      <p>Sign-in and the review queue arrive in M2.</p>
    </main>
  );
}
