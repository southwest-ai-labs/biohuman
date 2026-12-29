// Minimal ambient declaration when no Wrangler binding types are generated.
// Runtime is provided by the Astro Cloudflare adapter, never a Node polyfill.
declare module 'cloudflare:workers' { export const env: Record<string, unknown>; }
