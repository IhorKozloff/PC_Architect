// Keep both the endpoint and its UI local until rate limiting is available.
export function isBuildAnalysisEnabled() {
  return process.env.NODE_ENV === 'development' && !process.env.VERCEL_ENV;
}
