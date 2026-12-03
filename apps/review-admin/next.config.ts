import path from 'node:path';

import type { NextConfig } from 'next';

// Standalone output = a small self-contained server for the Cloud Run image (infra/review-admin.Dockerfile).
const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../..'),
  poweredByHeader: false,
};

export default config;
