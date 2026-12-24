# Scholar review web app (Next.js) for Cloud Run. Build context: repo root.
# Only public values are baked in (API URL, Supabase URL, publishable key); reviewers sign in
# with their own accounts, and every admin action is checked by the API (reviewer role).
FROM node:22-slim AS build
WORKDIR /repo
RUN corepack enable
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL} \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY}
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/design-tokens packages/design-tokens
COPY apps/review-admin apps/review-admin
RUN pnpm install --frozen-lockfile --filter @tadabbur/review-admin... \
 && pnpm --filter @tadabbur/review-admin build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 HOSTNAME=0.0.0.0
COPY --from=build /repo/apps/review-admin/.next/standalone ./
COPY --from=build /repo/apps/review-admin/.next/static ./apps/review-admin/.next/static
COPY --from=build /repo/apps/review-admin/public ./apps/review-admin/public
USER node
EXPOSE 8080
CMD ["node", "apps/review-admin/server.js"]
