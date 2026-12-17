import type { NextConfig } from 'next';
import { MAX_ACTION_BODY_BYTES } from './src/config/request-limits';

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: MAX_ACTION_BODY_BYTES } },
  reactCompiler: true,
  logging: {
    fetches: {
      fullUrl: process.env.NODE_ENV === 'development' && !process.env.VERCEL && !process.env.VERCEL_ENV,
    },
  }
};

export default nextConfig;
