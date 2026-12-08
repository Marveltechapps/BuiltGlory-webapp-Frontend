import type { NextConfig } from 'next';
// NEXT_DIST_DIR lets the E2E build (.next-e2e) run beside a developer's `next dev` without sharing .next.
const nextConfig: NextConfig = { output: 'standalone', distDir: process.env.NEXT_DIST_DIR || '.next' };
export default nextConfig;
